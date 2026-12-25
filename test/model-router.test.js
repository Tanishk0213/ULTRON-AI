const test = require("node:test");
const assert = require("node:assert/strict");
const { ModelRouter } = require("../app/model-router");

test("ModelRouter prefers gemini flash for vision tasks and groq for fast text", () => {
  const router = new ModelRouter([
    "groq/llama-3.3-70b-versatile",
    "gemini-2.5-flash",
    "openrouter/qwen2.5-vl:free",
    "text-embedding-3-small",
  ]);
  assert.equal(router.pick({ vision: true }), "gemini-2.5-flash");
  assert.equal(router.pick({ vision: false, fast: true }), "groq/llama-3.3-70b-versatile");
});

test("ModelRouter cools down failing models and falls back to next healthy model", () => {
  let t = 1000;
  const router = new ModelRouter(
    ["gemini-2.5-flash", "openrouter/qwen2.5-vl:free", "auto"],
    { now: () => t },
  );
  router.markFailure("gemini-2.5-flash", 502);
  assert.equal(
    router.pick({ preferred: "gemini-2.5-flash", vision: true }),
    "openrouter/qwen2.5-vl:free",
  );
  // After cooldown expires, gemini becomes healthy again.
  t += 30_000;
  assert.equal(
    router.pick({ preferred: "gemini-2.5-flash", vision: true }),
    "gemini-2.5-flash",
  );
});

test("ModelRouter gives incompatible (400) models a longer cooldown", () => {
  let t = 1000;
  const router = new ModelRouter(
    ["groq/llama-3.3-70b-versatile", "gemini-2.5-flash"],
    { now: () => t },
  );
  router.markFailure("groq/llama-3.3-70b-versatile", 400);
  t += 60_000;
  assert.equal(router.isHealthy("groq/llama-3.3-70b-versatile"), false);
  t += 10 * 60 * 1000;
  assert.equal(router.isHealthy("groq/llama-3.3-70b-versatile"), true);
});
