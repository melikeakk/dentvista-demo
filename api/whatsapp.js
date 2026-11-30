// GERÇEK SİSTEM — Kliniğin WhatsApp numarasına gelen mesajları yapay zekâ yanıtlar,
// boş saatleri Google Takvim'den okur, randevuyu takvime yazar ve kliniğe bildirim gönderir.
//
// Ortam değişkenleri: README.md → "Gerçek sistem kurulumu"
const crypto = require("crypto");
const { CLINIC } = require("../lib/config");
const { runAgent, makeCalendarTools } = require("../lib/agent");
const google = require("../lib/google");
const store = require("../lib/store");
const wa = require("../lib/wa");

async function notifyStaff(kind, data) {
  const to = process.env.STAFF_NUMBER;
  if (!to) return;
  if (kind === "booking") {
    const when = `${data.b.gun} ${data.b.saat}`;
    if (process.env.STAFF_TEMPLATE) return wa.template(to, process.env.STAFF_TEMPLATE, [data.b.hasta_adi, data.b.tedavi_adi, when, data.waId]);
    return wa.text(to, `🔔 *Yeni randevu (WhatsApp asistanı)*\n👤 ${data.b.hasta_adi}\n🦷 ${data.b.tedavi_adi}\n📅 ${when}\n📞 +${data.waId}${data.b.not ? `\n📝 ${data.b.not}` : ""}\nTakvime eklendi ✅`);
  }
  if (kind === "handoff") {
    if (process.env.STAFF_HANDOFF_TEMPLATE) return wa.template(to, process.env.STAFF_HANDOFF_TEMPLATE, [data.name || "Hasta", data.waId, data.sebep]);
    return wa.text(to, `💬 *Yetkili isteniyor*\n👤 ${data.name || "-"} (+${data.waId})\n📝 ${data.sebep}\nYanıtla: https://wa.me/${data.waId}`);
  }
}

async function handleMessage(msg, profileName) {
  const waId = msg.from;
  if (!(await store.firstTime(msg.id))) return; // tekrar gelen mesaj
  wa.typing(msg.id).catch(() => {});

  if (msg.type !== "text") {
    const body = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || msg.button?.text;
    if (!body) {
      return wa.text(waId, "Şu an sadece yazılı mesajları anlayabiliyorum 🙏 Randevu için ne zaman gelmek istediğinizi yazabilirsiniz.");
    }
    msg = { ...msg, type: "text", text: { body } };
  }

  const history = await store.getHistory(waId);
  history.push({ role: "user", content: msg.text.body.slice(0, 1000) });

  const impl = makeCalendarTools({
    busyFor: (d) => google.busyFor(d),
    save: async (b) => {
      await google.createEvent(b, waId);
      await notifyStaff("booking", { b, waId });
    },
    handoff: (sebep) => notifyStaff("handoff", { sebep, waId, name: profileName }),
  });

  let reply;
  try {
    ({ text: reply } = await runAgent({ history, impl, patientName: profileName }));
  } catch (e) {
    console.error(e);
    reply = `Şu an sistemimizde kısa süreli bir yoğunluk var 🙏 Lütfen birazdan tekrar yazın ya da ${CLINIC.phoneDisplay} numarasını arayın.`;
    await notifyStaff("handoff", { sebep: "Asistan hata verdi, hastaya dönüş yapın.", waId, name: profileName });
  }

  history.push({ role: "assistant", content: reply });
  await store.saveHistory(waId, history);
  await wa.text(waId, reply);
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => resolve(d));
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const q = req.query || {};
    if (q["hub.mode"] === "subscribe" && q["hub.verify_token"] === process.env.VERIFY_TOKEN) return res.status(200).send(q["hub.challenge"]);
    return res.status(403).send("Doğrulama başarısız");
  }
  if (req.method !== "POST") return res.status(405).end();

  const raw = await readRaw(req);
  if (process.env.APP_SECRET) {
    const sig = req.headers["x-hub-signature-256"] || "";
    const exp = "sha256=" + crypto.createHmac("sha256", process.env.APP_SECRET).update(raw).digest("hex");
    if (sig.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return res.status(401).send("Geçersiz imza");
  }

  let body;
  try { body = JSON.parse(raw); } catch { return res.status(400).end(); }

  try {
    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const v = change.value || {};
        const name = v.contacts?.[0]?.profile?.name;
        for (const msg of v.messages || []) await handleMessage(msg, name);
      }
    }
  } catch (e) {
    console.error(e);
  }
  return res.status(200).send("OK");
};
