const test = require("node:test");
const assert = require("node:assert/strict");
const { research, synthesize } = require("../app/research");
const { grade } = require("../scripts/skydive-env/grader");
const { create } = require("../scripts/skydive-env/mock-server");
const corpus = require("../scripts/skydive-env/corpus.json");

function rewrite(base, target) {
  const rewritten = new URL(target);
  const baseUrl = new URL(base);
  rewritten.hostname = baseUrl.hostname;
  rewritten.port = baseUrl.port;
  rewritten.protocol = baseUrl.protocol;
  return rewritten;
}

test("synthesize produces inline citations", () => {
  const items = [
    { source: "Wikipedia", title: "Mars", body: "Mars is red. It is dusty." },
    { source: "Wikidata", title: "Mars", body: "Mars is a planet." },
  ];
  const { answer, citations } = synthesize(items);
  assert.match(answer, /\[1\]/);
  assert.match(answer, /\[2\]/);
  assert.ok(answer.startsWith("Mars is red"));
  assert.equal(citations.length, 2);
});

test("synthesize deduplicates repeated sentences", () => {
  const items = [
    { source: "Wikipedia", title: "A", body: "Same sentence. Same sentence." },
    { source: "Wikidata", title: "B", body: "Same sentence." },
  ];
  const { answer, citations } = synthesize(items);
  assert.equal(citations.length, 1);
  assert.match(answer, /Same sentence\.?\s*\[1\]/);
});

test("research returns SkyDive shape", async () => {
  const { server, url } = await create();
  try {
    const request = (target, init) => fetch(rewrite(url, target), init);
    const result = await research(
      "Mars planet",
      new AbortController().signal,
      request,
    );
    assert.equal(result.status, "ready");
    assert.ok(Array.isArray(result.items));
    assert.ok(result.items.length >= 2);
    assert.ok(typeof result.answer === "string" && result.answer.length > 0);
    assert.equal(result.meta.sources, result.items.length);
    assert.ok(result.meta.cited > 0);
    const scored = grade(result, corpus[0]);
    assert.ok(scored.ok, scored.details.join("; "));
  } finally {
    server.close();
  }
});

test("SkyDive corpus passes the rubric in mock mode", async () => {
  const { server, url } = await create();
  try {
    const request = (target, init) => fetch(rewrite(url, target), init);
    for (const entry of corpus) {
      const result = await research(
        entry.query,
        new AbortController().signal,
        request,
      );
      const scored = grade(result, entry);
      assert.ok(
        scored.ok,
        `${entry.id}: ${scored.details.join("; ")} (answer: ${result.answer})`,
      );
    }
  } finally {
    server.close();
  }
});

test("empty corpus entry is handled gracefully", async () => {
  const { server, url } = await create();
  try {
    const request = (target, init) => fetch(rewrite(url, target), init);
    const result = await research(
      "xyzabcnomatch12345",
      new AbortController().signal,
      request,
    );
    assert.equal(result.status, "unavailable");
    assert.equal(result.items.length, 0);
    assert.ok(typeof result.answer === "string");
    const scored = grade(result, corpus.find((e) => e.id === "empty"));
    assert.ok(scored.ok, scored.details.join("; "));
  } finally {
    server.close();
  }
});
