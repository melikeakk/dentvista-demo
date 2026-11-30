// Her sabah çalışır (vercel.json → crons): yarınki randevular için hastalara WhatsApp hatırlatması gönderir.
// Meta'da onaylı bir şablon gerekir: REMINDER_TEMPLATE (parametreler: {{1}} ad, {{2}} saat, {{3}} tedavi)
const google = require("../lib/google");
const wa = require("../lib/wa");
const S = require("../lib/slots");

module.exports = async (req, res) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).send("Yetkisiz");
  }
  if (!process.env.REMINDER_TEMPLATE) return res.status(200).json({ atlandi: "REMINDER_TEMPLATE tanımlı değil" });

  const tomorrow = S.ymd(new Date(S.nowIst().getTime() + 864e5));
  const events = await google.botEventsOn(tomorrow);
  let sent = 0;
  for (const e of events) {
    const p = e.extendedProperties?.private || {};
    if (!p.wa_id) continue;
    const time = (e.start?.dateTime || "").slice(11, 16);
    const ok = await wa.template(p.wa_id, process.env.REMINDER_TEMPLATE, [(p.hasta_adi || "").split(" ")[0] || "Merhaba", time, p.tedavi_adi || "diş"]);
    if (ok) sent++;
  }
  return res.status(200).json({ tarih: tomorrow, randevu: events.length, gonderilen: sent });
};
