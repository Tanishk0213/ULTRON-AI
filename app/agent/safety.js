// Safety guard for the WhatsApp agent.
// Blocks obviously unsafe requests and normalizes phone numbers.

function normalizePhone(input) {
  const digits = String(input).replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return "+" + digits;
}

function check(intent) {
  if (!intent || typeof intent.message !== "string") {
    return { ok: false, reason: "Missing message." };
  }
  const msg = intent.message.trim();
  if (!msg) return { ok: false, reason: "Message is empty." };
  if (msg.length > 1000) return { ok: false, reason: "Message is too long." };

  // Refuse messages that look like credentials, payment instructions, or secrets.
  const risky = [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // credit card
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN
    /\bpassword\s*[:=]\s*\S+/i,
    /\bOTP\s*[:=]\s*\d{4,8}/i,
    /\b[A-Za-z0-9]{32,}\b/, // long tokens
  ];
  if (risky.some((r) => r.test(msg))) {
    return { ok: false, reason: "Message may contain sensitive information." };
  }

  if (intent.phone && !normalizePhone(intent.phone)) {
    return { ok: false, reason: "Phone number looks invalid." };
  }

  return { ok: true };
}

module.exports = { check, normalizePhone };
