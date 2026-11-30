// DEMO — Klinik sahibinin linkten açtığı sayfadaki sohbeti gerçek yapay zekâ ile yanıtlar.
// Sahte takvim kullanır; gerçek randevu oluşturmaz, kimseye mesaj göndermez.
// ANTHROPIC_API_KEY yoksa sayfa otomatik olarak "senaryo modu"na geçer.
const { runAgent, makeCalendarTools } = require("../lib/agent");
const { demoBusy } = require("../lib/demo-calendar");

const MAX_TURNS = 40;
const MAX_LEN = 600;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ ai: Boolean(process.env.ANTHROPIC_API_KEY) });
  if (req.method !== "POST") return res.status(405).end();
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "ai_kapali" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  const bookings = Array.isArray(body.bookings) ? body.bookings.slice(0, 20) : [];

  // Basit doğrulama: sırayla user/assistant, uzunluk sınırı
  const valid =
    msgs.length > 0 &&
    msgs.length <= MAX_TURNS &&
    msgs.every((m, i) => m && m.role === (i % 2 === 0 ? "user" : "assistant") && typeof m.content === "string" && m.content.length <= 2000) &&
    msgs[msgs.length - 1].role === "user" &&
    msgs[msgs.length - 1].content.length <= MAX_LEN;
  if (!valid) return res.status(400).json({ error: "gecersiz_istek" });

  let booking = null, handoff = null;
  const impl = makeCalendarTools({
    busyFor: async (d) => demoBusy(d, bookings),
    save: async (b) => { booking = b; },
    handoff: async (sebep) => { handoff = sebep; },
  });

  try {
    const { text } = await runAgent({ history: msgs, impl, patientName: null });
    return res.status(200).json({ reply: text, booking, handoff });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "ai_hata" });
  }
};
