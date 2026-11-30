// Google Takvim (servis hesabı ile, ek paket gerektirmez)
// Gerekli: GOOGLE_SERVICE_ACCOUNT_JSON (servis hesabı JSON'unun tamamı), GOOGLE_CALENDAR_ID
const crypto = require("crypto");
const S = require("./slots");

let cached = { token: null, exp: 0 };
const b64url = (b) => Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

function serviceAccount() {
  const sa = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  sa.private_key = sa.private_key.replace(/\\n/g, "\n");
  return sa;
}

function signJwt(sa, now = Math.floor(Date.now() / 1000)) {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/calendar",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const sig = crypto.createSign("RSA-SHA256").update(`${header}.${claim}`).sign(sa.private_key);
  return `${header}.${claim}.${b64url(sig)}`;
}

async function token() {
  if (cached.token && Date.now() < cached.exp - 60000) return cached.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: signJwt(serviceAccount()) }),
  });
  if (!r.ok) throw new Error("Google token hatası: " + (await r.text()));
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

const CAL = () => encodeURIComponent(process.env.GOOGLE_CALENDAR_ID);

async function gfetch(path, opts = {}) {
  const r = await fetch("https://www.googleapis.com/calendar/v3" + path, {
    ...opts,
    headers: { Authorization: `Bearer ${await token()}`, "content-type": "application/json", ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`Google Calendar ${r.status}: ${await r.text()}`);
  return r.json();
}

// Gün içindeki dolu aralıklar (takvimdeki TÜM etkinlikler: telefonla alınan randevular, izinler vb.)
async function busyFor(dateStr) {
  const j = await gfetch("/freeBusy", {
    method: "POST",
    body: JSON.stringify({
      timeMin: S.isoIst(dateStr, 0),
      timeMax: S.isoIst(dateStr, 24 * 60 - 1),
      timeZone: "Europe/Istanbul",
      items: [{ id: process.env.GOOGLE_CALENDAR_ID }],
    }),
  });
  const cal = Object.values(j.calendars || {})[0] || {};
  if (cal.errors) throw new Error("Takvime erişilemedi: " + JSON.stringify(cal.errors));
  return (cal.busy || []).map((b) => ({ start: new Date(b.start), end: new Date(b.end) }));
}

async function createEvent(b, waId) {
  const start = S.toMin(b.saat);
  return gfetch(`/calendars/${CAL()}/events`, {
    method: "POST",
    body: JSON.stringify({
      summary: `🦷 ${b.tedavi_adi} – ${b.hasta_adi}`,
      description: `WhatsApp yapay zekâ asistanı ile oluşturuldu.\nHasta: ${b.hasta_adi}\nTelefon: +${waId}\nWhatsApp: https://wa.me/${waId}${b.not ? `\nNot: ${b.not}` : ""}`,
      start: { dateTime: S.isoIst(b.tarih, start), timeZone: "Europe/Istanbul" },
      end: { dateTime: S.isoIst(b.tarih, start + b.sure_dk), timeZone: "Europe/Istanbul" },
      colorId: "10",
      extendedProperties: { private: { source: "whatsapp-ai", wa_id: waId, hasta_adi: b.hasta_adi, tedavi_adi: b.tedavi_adi } },
    }),
  });
}

// Botun oluşturduğu, belirli bir güne ait randevular (hatırlatma için)
async function botEventsOn(dateStr) {
  const q = new URLSearchParams({
    timeMin: S.isoIst(dateStr, 0),
    timeMax: S.isoIst(dateStr, 24 * 60 - 1),
    singleEvents: "true",
    privateExtendedProperty: "source=whatsapp-ai",
  });
  const j = await gfetch(`/calendars/${CAL()}/events?${q}`);
  return (j.items || []).filter((e) => e.status !== "cancelled");
}

module.exports = { busyFor, createEvent, botEventsOn, signJwt };
