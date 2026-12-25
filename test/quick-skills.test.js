const test = require("node:test");
const assert = require("node:assert/strict");
const { parseQuickSkill } = require("../app/quick-skills");

test("parseQuickSkill handles English and Tanglish YouTube requests", () => {
  const a = parseQuickSkill("open youtube and play love songs");
  assert.equal(a.kind, "youtube_search");
  assert.equal(a.query, "love songs");
  assert.match(a.url, /^https:\/\/www\.youtube\.com\/results\?search_query=love%20songs$/);

  const b = parseQuickSkill("youtube la tamil hits play pannu");
  assert.equal(b.kind, "youtube_search");
  assert.equal(b.query, "tamil hits");

  const c = parseQuickSkill("play lofi beats on youtube");
  assert.equal(c.kind, "youtube_search");
  assert.equal(c.query, "lofi beats");
});

test("parseQuickSkill handles English and Tanglish Google search requests", () => {
  const a = parseQuickSkill("search google for python tutorial");
  assert.equal(a.kind, "google_search");
  assert.equal(a.query, "python tutorial");
  assert.match(a.url, /^https:\/\/www\.google\.com\/search\?q=python%20tutorial$/);

  const b = parseQuickSkill("google la chennai weather search pannu");
  assert.equal(b.kind, "google_search");
  assert.equal(b.query, "chennai weather");
});

test("parseQuickSkill ignores non-search commands", () => {
  assert.equal(parseQuickSkill("open paint and draw cycle"), null);
  assert.equal(parseQuickSkill("send whatsapp to john hi"), null);
});
