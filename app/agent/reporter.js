function blocked(reason) {
  return { ok: false, reason: `Blocked: ${reason}` };
}

function notFound(reason) {
  return { ok: false, reason: `Contact not found: ${reason}` };
}

function cancelled() {
  return { ok: false, reason: "Send cancelled." };
}

function error(reason) {
  return { ok: false, reason: `Failed: ${reason}` };
}

function success(message) {
  return { ok: true, message };
}

module.exports = { blocked, notFound, cancelled, error, success };
