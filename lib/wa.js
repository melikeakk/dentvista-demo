// WhatsApp Cloud API yardımcıları
const GRAPH = "https://graph.facebook.com/v21.0";

async function send(payload) {
  const r = await fetch(`${GRAPH}/${process.env.PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  if (!r.ok) console.error("WhatsApp API hatası:", r.status, await r.text());
  return r.ok;
}

const text = (to, body) => send({ recipient_type: "individual", to, type: "text", text: { body, preview_url: true } });

// Onaylı şablon mesaj (24 saat penceresi dışındaki mesajlar için zorunlu)
const template = (to, name, params, lang = "tr") =>
  send({
    to,
    type: "template",
    template: { name, language: { code: lang }, components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p) })) }] },
  });

// Mesajı "okundu" yap + "yazıyor…" göster
const typing = (messageId) => send({ status: "read", message_id: messageId, typing_indicator: { type: "text" } });

module.exports = { send, text, template, typing };
