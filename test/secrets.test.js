const test = require("node:test");
const assert = require("node:assert/strict");
const { secretText, handoff } = require("../app/controls/secrets");

test("cards, Aadhaar and PAN are secrets whatever the request says", () => {
  assert.equal(secretText("4111 1111 1111 1111", ""), "card");
  assert.equal(secretText("4111-1111-1111-1111", "fill the form"), "card");
  assert.equal(secretText("2345 6789 0123", ""), "aadhaar");
  assert.equal(secretText("ABCDE1234F", ""), "pan");
  // Ordinary numbers are not.
  for (const text of ["9876543210", "2024-01-15", "4111 1111 1111 1112", "1234 5678 9012", "Order 12345"])
    assert.equal(secretText(text, ""), null, text);
});

test("a password or code the person dictated is theirs to type", () => {
  assert.equal(secretText("hunter22", "en password hunter22 type pannu"), "dictated");
  assert.equal(secretText("482913", "OTP 482913 podu"), "dictated");
  // Words from a request that only mentions passwords are still fine to type.
  assert.equal(secretText("See you Friday", "password reset mail ku reply ezhuthu"), null);
  assert.equal(secretText("Riya", "Riya ku mail anuppu"), null);
});

test("the handover never carries the secret", () => {
  const error = handoff("dictated");
  assert.equal(error.blocked, "secret");
  assert.match(error.recover, /Neenga type pannunga/);
  assert.doesNotMatch(error.message + error.recover, /hunter|\d{4}/);
});

test("a dictated email body is typed, even if it mentions a PIN or password", () => {
  const request =
    "Riya ku email ezhuthu: en pin code 110001 and password reset aayiduchu, tomorrow meet pannalam";
  assert.equal(secretText("en pin code 110001 and password reset aayiduchu, tomorrow meet pannalam", request), null);
  assert.equal(secretText("Peter Pan is on Friday", "write: Peter Pan is on Friday"), null);
  // A dictated password is still the person's to type.
  assert.equal(secretText("hunter22", "ATM pin illa, password hunter22 podu"), "dictated");
});
