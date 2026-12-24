// Build a WhatsApp send plan.
// When a phone number is known we use the whatsapp:// URI scheme so the
// message is pre-filled and the user presses send in the app.
// Contact-name searches are not automated here; the caller should resolve
// names to numbers first (address book, favourites, etc.).

function encode(text) {
  return encodeURIComponent(text).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

function plan(intent, platform = "win32") {
  const { phone, message } = intent;
  if (!phone) {
    return {
      directUrl: null,
      steps: [],
      needsPhone: true,
    };
  }
  return {
    directUrl: `whatsapp://send?phone=${phone.replace(/^\+/, "")}&text=${encode(message)}`,
    steps: [],
    needsPhone: false,
  };
}

module.exports = { plan, encode };
