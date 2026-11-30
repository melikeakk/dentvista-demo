// Demo için sahte ama tutarlı takvim: her gün için aynı saatler "dolu" görünür.
// (index.html içindeki seedBusyHours ile birebir aynı algoritma)
const { CLINIC } = require("./config");
const S = require("./slots");

function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

function seedBusyHours(dateStr) {
  const h = CLINIC.hours[S.dow(dateStr)];
  if (!h) return [];
  const out = [];
  for (let x = h[0]; x < h[1]; x++) if (fnv(dateStr + "-" + x) % 100 < 45) out.push(x);
  return out;
}

// bookings: [{tarih, saat, sure_dk}] — demoda bu oturumda alınan randevular
function demoBusy(dateStr, bookings = []) {
  const busy = seedBusyHours(dateStr).map((x) => ({ start: S.istToUtc(dateStr, x * 60), end: S.istToUtc(dateStr, x * 60 + 60) }));
  for (const b of bookings) {
    if (b.tarih !== dateStr) continue;
    const m = S.toMin(b.saat);
    busy.push({ start: S.istToUtc(dateStr, m), end: S.istToUtc(dateStr, m + (b.sure_dk || 30)) });
  }
  return busy;
}

module.exports = { demoBusy, seedBusyHours, fnv };
