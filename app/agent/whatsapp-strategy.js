const planner = require("./planner");
const safety = require("./safety");
const executor = require("./executor");
const reporter = require("./reporter");

// Agentic WhatsApp sender.
// 1. Parse the user's request into a structured intent.
// 2. Resolve the recipient (phone number or contact name search).
// 3. Build a desktop-automation plan (open WhatsApp, search/scroll, type, confirm, send).
// 4. Require explicit user confirmation before the final send.
// 5. Execute the plan and report the result.
class WhatsAppStrategy {
  constructor({ runDesktop, confirm, openExternal, platform = process.platform, contacts = new Map() }) {
    this.runDesktop = runDesktop;
    this.confirm = confirm;
    this.openExternal = openExternal;
    this.platform = platform;
    this.contacts = contacts;
  }

  static parse(text) {
    return planner.parse(text);
  }

  async run(text) {
    const intent = planner.parse(text);
    if (!intent) return null;

    const check = safety.check(intent);
    if (!check.ok) return reporter.blocked(check.reason);

    const resolved = await this.resolveContact(intent);
    if (!resolved.ok) return reporter.notFound(resolved.reason);

    const plan = executor.plan({ ...intent, ...resolved }, this.platform);
    if (!plan.directUrl && !plan.steps.length) return reporter.blocked("Could not build a safe send plan.");

    const approved = await this.confirm({
      title: "Send WhatsApp message",
      text: `To: ${resolved.display}\nMessage: ${intent.message}`,
      action: "send",
    });
    if (!approved) return reporter.cancelled();

    try {
      const result = await this.execute(plan);
      return reporter.success(result);
    } catch (e) {
      return reporter.error(e.message);
    }
  }

  async resolveContact(intent) {
    if (intent.phone) {
      return { ok: true, phone: safety.normalizePhone(intent.phone), display: intent.phone };
    }
    if (this.contacts.has(intent.contact.toLowerCase())) {
      const phone = this.contacts.get(intent.contact.toLowerCase());
      return { ok: true, phone, display: `${intent.contact} (${phone})` };
    }
    return {
      ok: false,
      reason: `I don't have a phone number for ${intent.contact}. Say the number or add it to contacts.`,
    };
  }

  async execute(plan) {
    if (plan.directUrl) {
      await this.openExternal(plan.directUrl);
      return "Opened WhatsApp with the message ready to send.";
    }
    if (this.runDesktop) {
      const result = await this.runDesktop(plan.steps);
      return result || "WhatsApp action executed.";
    }
    throw Error("Desktop automation is not available.");
  }
}

module.exports = { WhatsAppStrategy };
