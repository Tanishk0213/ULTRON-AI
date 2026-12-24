const { test } = require("node:test");
const assert = require("node:assert");
const { WhatsAppStrategy } = require("../app/agent/whatsapp-strategy");
const planner = require("../app/agent/planner");
const safety = require("../app/agent/safety");
const executor = require("../app/agent/executor");

test("planner extracts phone and message", () => {
  const intent = planner.parse("Send a WhatsApp to +1 234 567 8900 saying hello");
  assert.equal(intent.phone, "+12345678900");
  assert.equal(intent.message, "hello");
});

test("planner extracts contact name and message", () => {
  const intent = planner.parse("WhatsApp John: running late");
  assert.equal(intent.contact, "John");
  assert.equal(intent.message, "running late");
});

test("planner ignores non-WhatsApp requests", () => {
  assert.equal(planner.parse("Send an email to John saying hello"), null);
});

test("safety blocks messages with credit card numbers", () => {
  const check = safety.check({
    phone: "+12345678900",
    message: "My card is 1234 5678 9012 3456",
  });
  assert.equal(check.ok, false);
});

test("executor creates whatsapp:// URL for phone numbers", () => {
  const plan = executor.plan({ phone: "+12345678900", message: "hi" });
  assert.ok(plan.directUrl.includes("whatsapp://send"));
  assert.ok(plan.directUrl.includes("phone=12345678900"));
  assert.ok(plan.directUrl.includes("text=hi"));
});

test("executor asks for a phone when only a name is given", () => {
  const plan = executor.plan({ search: "John", message: "hi" }, "win32");
  assert.equal(plan.directUrl, null);
  assert.equal(plan.needsPhone, true);
});

test("WhatsAppStrategy cancels when user declines", async () => {
  const strategy = new WhatsAppStrategy({
    confirm: async () => false,
    openExternal: async () => {},
    contacts: new Map(),
  });
  const result = await strategy.run("WhatsApp +1 234 567 8900 saying hi");
  assert.equal(result.ok, false);
  assert.ok(result.reason.includes("cancelled"));
});

test("WhatsAppStrategy asks for a phone when contact is unknown", async () => {
  const strategy = new WhatsAppStrategy({
    confirm: async () => true,
    openExternal: async () => {},
    contacts: new Map(),
  });
  const result = await strategy.run("WhatsApp Mom saying hi");
  assert.equal(result.ok, false);
  assert.ok(result.reason.includes("phone number"));
});

test("WhatsAppStrategy opens direct URL for known phone", async () => {
  let opened = null;
  const strategy = new WhatsAppStrategy({
    confirm: async () => true,
    openExternal: async (url) => {
      opened = url;
    },
    contacts: new Map(),
  });
  const result = await strategy.run("Send WhatsApp to +91 98765 43210 saying ready");
  assert.equal(result.ok, true);
  assert.ok(opened.includes("whatsapp://send"));
});
