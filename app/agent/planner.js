// Parse natural-language WhatsApp send requests.
// Supported patterns:
//   "Send a WhatsApp to +1 234 567 8900 saying hello"
//   "WhatsApp John: running late"
//   "Message Mom on WhatsApp that I'll call later"
//   "WA +91-98765-43210 please send the report"

const phonePattern = /(?:\+|00)?[\d\s()-]{7,20}/;
const e164 = /^\+(?:[\d\s()-])+$/;

function stripPrefix(text) {
  return text
    .replace(/^\s*(?:hey\s+)?(?:ultron|opensky|jiwa)[,\s]+/i, "")
    .replace(/^please\s+/i, "");
}

function extractPhone(text) {
  const m = text.match(phonePattern);
  if (!m) return null;
  const digits = m[0].replace(/\D/g, "");
  if (digits.length < 7) return null;
  return "+" + digits;
}

function extractContact(text) {
  // Match "to <Name>" or "<Name> on WhatsApp" or "WhatsApp <Name>".
  const to = /\b(?:to|for)\s+([A-Z][A-Za-z0-9\s]{1,30})(?:\s+(?:saying|that|on\s+WhatsApp|with|\())/i.exec(text);
  if (to) return to[1].trim();
  const onWa = /\b([A-Z][A-Za-z0-9\s]{1,30})\s+on\s+WhatsApp\b/i.exec(text);
  if (onWa) return onWa[1].trim();
  const wa = /\bWhatsApp\s+([A-Z][A-Za-z0-9\s]{1,30})(?:\s*[:\-]|\s+saying|\s+that\b|\s+please\b|$)/i.exec(text);
  if (wa) return wa[1].trim();
  return null;
}

function extractMessage(text) {
  const patterns = [
    /\bsaying\s+["']?([^"']{1,500})["']?/i,
    /\bthat\s+["']?([^"']{1,500})["']?/i,
    /\bmessage\s+(?:is\s+)?["']?([^"']{1,500})["']?/i,
    /[:\-]\s*["']?([^"']{1,500})["']?/i,
  ];
  for (const p of patterns) {
    const m = p.exec(text);
    if (m) {
      const msg = m[1].replace(/(?:please|thanks|thank you)[.!?]?$/i, "").trim();
      if (msg) return msg;
    }
  }
  return null;
}

function parse(text) {
  if (typeof text !== "string" || text.length > 1000) return null;
  const input = stripPrefix(text);
  const lower = input.toLowerCase();
  const hasWhatsApp = /\b(?:whatsapp|wa)\b/i.test(input);
  const hasSend = /\b(?:send|message|msg|text|chat)\b/i.test(input);
  if (!hasWhatsApp && !hasSend) return null;
  if (!hasWhatsApp && !/\b(?:whatsapp|wa)\b/i.test(input)) return null;

  const phone = extractPhone(input);
  const contact = !phone ? extractContact(input) : null;
  const message = extractMessage(input);

  if (!phone && !contact) return null;
  if (!message) return null;

  return {
    phone,
    contact: contact || phone,
    message: message.slice(0, 1000),
    hasPhone: !!phone,
  };
}

module.exports = { parse, extractPhone, extractContact, extractMessage };
