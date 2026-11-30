// Konuşma hafızası — Upstash Redis (Vercel Marketplace'ten ücretsiz eklenir).
// Ortam değişkenleri: KV_REST_API_URL + KV_REST_API_TOKEN  (ya da UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
// Ayarlı değilse geçici bellek kullanılır (sadece test için; Vercel'de kalıcı değildir).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = new Map();

async function cmd(...args) {
  if (!URL_) {
    const [c, k, v] = args;
    if (c === "GET") return mem.get(k) ?? null;
    if (c === "SET") {
      if (args.includes("NX") && mem.has(k)) return null;
      mem.set(k, v);
      return "OK";
    }
    return null;
  }
  const r = await fetch(URL_, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(args) });
  const j = await r.json();
  if (j.error) throw new Error("Redis: " + j.error);
  return j.result;
}

const HIST_TTL = 60 * 60 * 24; // 24 saat sessiz kalan konuşma sıfırlanır

async function getHistory(waId) {
  const v = await cmd("GET", `hist:${waId}`);
  return v ? JSON.parse(v) : [];
}

async function saveHistory(waId, history) {
  let h = history.slice(-20);
  while (h.length && h[0].role !== "user") h = h.slice(1); // Claude ilk mesajın "user" olmasını ister
  await cmd("SET", `hist:${waId}`, JSON.stringify(h), "EX", HIST_TTL);
}

// Meta aynı mesajı tekrar gönderebilir → bir kez işle
async function firstTime(messageId) {
  return (await cmd("SET", `seen:${messageId}`, "1", "NX", "EX", 60 * 60 * 24 * 3)) === "OK";
}

module.exports = { getHistory, saveHistory, firstTime };
