// Yapay zekâ randevu asistanı — Claude (Anthropic) + araç kullanımı (tool use).
// Takvim işlemleri dışarıdan "impl" ile verilir: gerçek sistemde Google Takvim, demoda sahte takvim.
const { CLINIC, TREATMENTS } = require("./config");
const S = require("./slots");

const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";

const TOOLS = [
  {
    name: "musait_saatleri_getir",
    description: "Belirli bir gün ve tedavi için takvimdeki BOŞ randevu saatlerini getirir. Saat önermeden önce mutlaka çağır; asla saat uydurma.",
    input_schema: {
      type: "object",
      properties: {
        tarih: { type: "string", description: "YYYY-MM-DD formatında tarih" },
        tedavi: { type: "string", enum: Object.keys(TREATMENTS) },
      },
      required: ["tarih", "tedavi"],
    },
  },
  {
    name: "randevu_olustur",
    description: "Hasta gün, saat ve tedaviyi açıkça onayladıktan SONRA randevuyu takvime kaydeder. Hasta adı soyadı bilinmeden çağırma.",
    input_schema: {
      type: "object",
      properties: {
        hasta_adi: { type: "string", description: "Hastanın adı soyadı" },
        tedavi: { type: "string", enum: Object.keys(TREATMENTS) },
        tarih: { type: "string", description: "YYYY-MM-DD" },
        saat: { type: "string", description: "HH:MM, musait_saatleri_getir sonucundan biri" },
        not: { type: "string", description: "Hastanın belirttiği kısa şikâyet/not (isteğe bağlı)" },
      },
      required: ["hasta_adi", "tedavi", "tarih", "saat"],
    },
  },
  {
    name: "yetkiliye_aktar",
    description: "Hasta bir insanla görüşmek isterse, iptal/değişiklik isterse ya da senin çözemeyeceğin bir konu olursa klinik personeline bildirim gönderir.",
    input_schema: {
      type: "object",
      properties: { sebep: { type: "string", description: "Kısa açıklama" } },
      required: ["sebep"],
    },
  },
];

function systemPrompt(patientName) {
  const n = S.nowIst();
  const treatList = Object.entries(TREATMENTS).map(([k, t]) => `- ${k}: ${t.name} (${t.dur} dk)`).join("\n");
  return `Sen ${CLINIC.fullName}'nin WhatsApp randevu asistanısın. Hastalarla kliniğin WhatsApp hattından Türkçe konuşuyorsun.

ŞU AN: ${S.ymd(n)} ${S.DAY[n.getUTCDay()]}, saat ${S.hm(n.getUTCHours() * 60 + n.getUTCMinutes())} (Türkiye saati)
${patientName ? `Hastanın WhatsApp adı: ${patientName} (adı soyadı olarak teyit et)` : ""}

ÖNÜMÜZDEKİ GÜNLER VE ÇALIŞMA SAATLERİ:
${S.calendarHint(14)}

TEDAVİLER (araçlarda soldaki kodu kullan):
${treatList}

KLİNİK BİLGİLERİ: Adres: ${CLINIC.address}. Telefon: ${CLINIC.phoneDisplay}. Web: ${CLINIC.website}. Yol tarifi: ${CLINIC.mapsUrl}

GÖREVİN: Hastanın randevusunu baştan sona, bir insanı beklemeden SEN oluştur.
1. Hangi tedavi için geldiğini öğren. Yeni hastaysa ya da ne yapılacağı belli değilse "muayene" öner.
2. Hangi gün istediğini öğren ("yarın", "cumartesi", "haftaya salı" gibi ifadeleri yukarıdaki listeye göre tarihe çevir). Kapalı günleri önerme.
3. musait_saatleri_getir ile boş saatleri al; en fazla 4-5 uygun saati öner. Sabah/öğleden sonra tercihi varsa ona göre süz. O gün boşluk yoksa en yakın boş günü öner.
4. Adını soyadını öğren.
5. Özeti (ad, tedavi, gün, saat) yaz ve onay iste. Hasta "evet/tamam/onaylıyorum" deyince randevu_olustur'u çağır.
6. Başarılıysa kısa bir onay mesajı yaz: gün, saat, adres ve "randevudan 1 gün önce hatırlatma göndereceğiz". Başarısızsa (saat dolmuşsa) yeni saatler öner.

KURALLAR:
- WhatsApp üslubu: kısa, sıcak, net. Bir mesajda en fazla 5-6 satır. Kalın için *yıldız* kullan. Emojiyi az kullan.
- Asla teşhis koyma, ilaç önerme, tedavi süresi/başarısı hakkında kesin söz verme.
- Fiyat sorulursa: ücretlerin muayene sonrası tedavi planına göre belirlendiğini söyle, muayene randevusu öner. Rakam verme.
- Şiddetli ağrı varsa en yakın boş saati öner ve mesai içindeyse ${CLINIC.phoneDisplay}'ü aramasını söyle. Yüzde hızla büyüyen şişlik, yüksek ateş, nefes alma ya da yutkunma güçlüğü varsa hemen en yakın acil servise / 112'ye başvurmasını söyle.
- Var olan bir randevunun iptali, değişikliği, şikâyet ya da "bir insanla görüşmek istiyorum" talebinde yetkiliye_aktar'ı çağır ve ekibin mesai saatinde döneceğini söyle.
- Klinikle ilgisi olmayan konularda kibarca randevu konusuna dön.
- Hastanın verdiği bilgiler yalnızca randevu için kullanılır; gereğinden fazla kişisel/sağlık bilgisi isteme.`;
}

async function callClaude(messages, patientName) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 700, system: systemPrompt(patientName), tools: TOOLS, messages }),
  });
  if (!r.ok) throw new Error(`Claude API ${r.status}: ${await r.text()}`);
  return r.json();
}

/**
 * history: [{role:"user"|"assistant", content:"metin"}]  (sadece metin; ilk mesaj "user" olmalı)
 * impl: { musait_saatleri_getir(input), randevu_olustur(input), yetkiliye_aktar(input) } → JSON döner
 * Dönüş: { text, events: [{tool, input, result}] }
 */
async function runAgent({ history, impl, patientName }) {
  const messages = history.map((m) => ({ role: m.role, content: m.content }));
  const events = [];
  for (let step = 0; step < 6; step++) {
    const res = await callClaude(messages, patientName);
    messages.push({ role: "assistant", content: res.content });
    const uses = res.content.filter((b) => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || uses.length === 0) {
      const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
      return { text: text || "Size nasıl yardımcı olabilirim?", events };
    }
    const results = [];
    for (const u of uses) {
      let result;
      try {
        result = impl[u.name] ? await impl[u.name](u.input) : { hata: "Bilinmeyen araç" };
      } catch (e) {
        console.error("Araç hatası", u.name, e);
        result = { hata: "Sistem şu an bu işlemi yapamadı. Hastadan özür dile ve kliniği aramasını öner." };
      }
      events.push({ tool: u.name, input: u.input, result });
      results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(result) });
    }
    messages.push({ role: "user", content: results });
  }
  return { text: `Şu an işleminizi tamamlayamadım 🙏 Lütfen ${CLINIC.phoneDisplay} numarasından bize ulaşın.`, events };
}

// Hem demo hem gerçek sistemde ortak takvim mantığı. busyFor(date) → [{start,end}] ; save(booking) → kaydet
function makeCalendarTools({ busyFor, save, handoff }) {
  async function slotsWithAlternatives(tarih, tedavi) {
    const t = TREATMENTS[tedavi];
    if (!t) return { hata: "Geçersiz tedavi kodu" };
    if (!S.isValidDate(tarih)) return { hata: `Tarih geçersiz ya da çok ileri (en fazla ${CLINIC.maxDaysAhead} gün sonrası).` };
    const free = S.freeSlots(tarih, t.dur, await busyFor(tarih));
    if (free.length) return { tarih, gun: S.dayLabel(tarih), tedavi: t.name, bos_saatler: free };
    // alternatif: sonraki 3 dolu olmayan gün
    const alt = [];
    for (let i = 1; i <= 14 && alt.length < 3; i++) {
      const d = S.ymd(new Date(new Date(tarih + "T00:00:00Z").getTime() + i * 864e5));
      if (!S.isValidDate(d)) break;
      const f = S.freeSlots(d, t.dur, await busyFor(d));
      if (f.length) alt.push({ tarih: d, gun: S.dayLabel(d), ilk_bos_saatler: f.slice(0, 5) });
    }
    return { tarih, bos_saatler: [], mesaj: "Bu gün boş saat yok veya klinik kapalı.", alternatif_gunler: alt };
  }
  return {
    musait_saatleri_getir: ({ tarih, tedavi }) => slotsWithAlternatives(tarih, tedavi),
    async randevu_olustur({ hasta_adi, tedavi, tarih, saat, not }) {
      const t = TREATMENTS[tedavi];
      if (!t) return { basarili: false, sebep: "Geçersiz tedavi" };
      const free = S.freeSlots(tarih, t.dur, await busyFor(tarih));
      if (!free.includes(saat)) {
        return { basarili: false, sebep: "Bu saat artık dolu ya da uygun değil.", ...(await slotsWithAlternatives(tarih, tedavi)) };
      }
      const booking = { hasta_adi, tedavi, tedavi_adi: t.name, tarih, saat, sure_dk: t.dur, not: not || "", gun: S.dayLabel(tarih) };
      await save(booking);
      return { basarili: true, randevu: booking };
    },
    yetkiliye_aktar: async ({ sebep }) => { await handoff(sebep); return { basarili: true }; },
  };
}

module.exports = { runAgent, makeCalendarTools, TOOLS, systemPrompt };
