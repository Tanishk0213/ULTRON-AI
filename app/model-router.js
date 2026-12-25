// Smart Multi-Model Router for FreeLLMAPI / OpenAI-compatible gateways.
// Picks the healthiest compatible model per task (vision+tools vs fast text)
// and cools down models that return 400 (no vision/tools) or 429/502/503/504.

const VISION_RE =
  /gemini.*flash|gemini.*pro|vl|vision|llava|gemma-?3|pixtral|mini-?cpm|gpt-4o|gpt-4\.1|claude|llama-?4|qwen.*vl|omni/i;
const FAST_TEXT_RE =
  /groq|llama-?3\.3|llama-?3\.1.*8b|mixtral|gemini.*flash-lite|flash-8b|qwen/i;
const UNSUPPORTED_RE =
  /embed|whisper|tts|rerank|moderation|dall-e|speech|guard/i;

class ModelRouter {
  constructor(models = [], { now = () => Date.now() } = {}) {
    this.now = now;
    this.models = [...new Set(models)].filter(
      (id) => typeof id === "string" && id.trim() && !UNSUPPORTED_RE.test(id),
    );
    // modelId -> { until: epochMs, reason: string }
    this.health = new Map();
  }

  setModels(models = []) {
    this.models = [...new Set(models)].filter(
      (id) => typeof id === "string" && id.trim() && !UNSUPPORTED_RE.test(id),
    );
  }

  markFailure(model, status) {
    if (!model) return;
    const t = this.now();
    // 400 usually means no vision or native tool-calling support: long cooldown.
    if (status === 400 || status === 404 || status === 422) {
      this.health.set(model, { until: t + 10 * 60 * 1000, reason: "incompatible" });
      return;
    }
    // 429 rate limit: 60s cooldown.
    if (status === 429) {
      this.health.set(model, { until: t + 60 * 1000, reason: "rate_limit" });
      return;
    }
    // 502/503/504 transient upstream error: 25s cooldown.
    if (status === 502 || status === 503 || status === 504) {
      this.health.set(model, { until: t + 25 * 1000, reason: "upstream" });
      return;
    }
  }

  markSuccess(model) {
    if (model) this.health.delete(model);
  }

  isHealthy(model) {
    const entry = this.health.get(model);
    if (!entry) return true;
    if (this.now() >= entry.until) {
      this.health.delete(model);
      return true;
    }
    return false;
  }

  score(id, { vision = true, fast = false } = {}) {
    let s = 0;
    if (vision) {
      if (/^gemini-2\.5-flash/i.test(id) || /gemini-2\.0-flash/i.test(id)) s += 100;
      else if (/gemini/i.test(id)) s += 80;
      else if (VISION_RE.test(id)) s += 60;
      else if (/^auto$/i.test(id)) s += 40;
      else s -= 20;
    } else if (fast) {
      if (FAST_TEXT_RE.test(id)) s += 90;
      else if (/flash/i.test(id)) s += 70;
      else if (/^auto$/i.test(id)) s += 50;
    }
    return s;
  }

  pick({ preferred, vision = true, fast = false, exclude = [] } = {}) {
    const blocked = new Set(exclude);
    const candidates = this.models.filter(
      (id) => !blocked.has(id) && this.isHealthy(id),
    );
    if (preferred && !blocked.has(preferred) && this.isHealthy(preferred)) {
      return preferred;
    }
    if (!candidates.length) return preferred || this.models[0] || null;
    candidates.sort(
      (a, b) =>
        this.score(b, { vision, fast }) - this.score(a, { vision, fast }) ||
        a.localeCompare(b),
    );
    return candidates[0];
  }
}

module.exports = { ModelRouter, VISION_RE, FAST_TEXT_RE };
