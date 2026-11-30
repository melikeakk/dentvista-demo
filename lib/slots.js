// Türkiye saati (UTC+3, yaz saati yok) ile boş randevu saatlerini hesaplar.
const { CLINIC } = require("./config");

const OFFSET_MIN = 180;
const DAY = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const MON = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

// Dönen Date'in UTC alanları İstanbul'daki saati gösterir.
const nowIst = () => new Date(Date.now() + OFFSET_MIN * 60000);
const ymd = (d) => d.toISOString().slice(0, 10);
const dow = (dateStr) => new Date(dateStr + "T00:00:00Z").getUTCDay();
const hm = (min) => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

// İstanbul tarih + dakika → gerçek (UTC) Date
function istToUtc(dateStr, minutes) {
  const [y, mo, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, 0, minutes) - OFFSET_MIN * 60000);
}
const isoIst = (dateStr, minutes) => `${dateStr}T${hm(minutes)}:00+03:00`;

function isValidDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) return false;
  const diff = (new Date(dateStr + "T00:00:00Z") - new Date(ymd(nowIst()) + "T00:00:00Z")) / 864e5;
  return diff >= 0 && diff <= CLINIC.maxDaysAhead;
}

// busy: [{start: Date, end: Date}] (gerçek zaman)
function freeSlots(dateStr, durationMin, busy = []) {
  if (!isValidDate(dateStr)) return [];
  const h = CLINIC.hours[dow(dateStr)];
  if (!h) return [];
  const now = nowIst();
  const isToday = dateStr === ymd(now);
  const earliest = now.getUTCHours() * 60 + now.getUTCMinutes() + CLINIC.minLeadMinutes;
  const breaks = CLINIC.breaks.map((b) => [toMin(b.from), toMin(b.to)]);
  const out = [];
  for (let m = h[0] * 60; m + durationMin <= h[1] * 60; m += CLINIC.slotStep) {
    if (isToday && m < earliest) continue;
    if (breaks.some(([a, b]) => m < b && m + durationMin > a)) continue;
    const s = istToUtc(dateStr, m), e = istToUtc(dateStr, m + durationMin);
    if (busy.some((x) => s < x.end && e > x.start)) continue;
    out.push(hm(m));
  }
  return out;
}

function dayLabel(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  const diff = Math.round((d - new Date(ymd(nowIst()) + "T00:00:00Z")) / 864e5);
  const pre = diff === 0 ? "Bugün" : diff === 1 ? "Yarın" : DAY[d.getUTCDay()];
  return `${pre}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${diff > 1 ? "" : DAY[d.getUTCDay()]}`.trim();
}

// Yapay zekânın tarih hatası yapmaması için önümüzdeki günlerin listesi
function calendarHint(days = 14) {
  const n = nowIst();
  const lines = [];
  for (let i = 0; i < days; i++) {
    const d = ymd(new Date(n.getTime() + i * 864e5));
    const h = CLINIC.hours[dow(d)];
    const tag = i === 0 ? " (bugün)" : i === 1 ? " (yarın)" : "";
    lines.push(`- ${d} ${DAY[dow(d)]}${tag}: ${h ? hm(h[0] * 60) + "–" + hm(h[1] * 60) : "KAPALI"}`);
  }
  return lines.join("\n");
}

function hoursText() {
  return [1, 2, 3, 4, 5, 6, 0]
    .map((i) => `${DAY[i]}: ${CLINIC.hours[i] ? hm(CLINIC.hours[i][0] * 60) + "–" + hm(CLINIC.hours[i][1] * 60) : "Kapalı"}`)
    .join("\n");
}

module.exports = { nowIst, ymd, dow, hm, toMin, istToUtc, isoIst, isValidDate, freeSlots, dayLabel, calendarHint, hoursText, DAY, MON };
