const test = require("node:test");
const assert = require("node:assert/strict");
const { scope } = require("../app/intent");

const reads = (text, kind) => scope(text).allows(kind);

test("no request means nothing to go by, not permission", () => {
  for (const text of ["", "   ", null, undefined, 5]) assert.equal(scope(text), null);
});

test("editing a draft never allows sending", () => {
  for (const text of [
    "intha draft la intha line maathu",
    "draft ah edit pannu",
    "Change the subject line",
    "draft la Riya name sari pannu",
    "intha mail tone konjam polite pannu",
    "spelling check pannu",
  ])
    assert.equal(reads(text, "send"), "no", text);
});

test("asking to send allows sending, in English and Tanglish", () => {
  for (const text of [
    "send it",
    "Riya ku mail anuppu",
    "anuppu da",
    "send pannu",
    "reply pannu",
    "mail anuppu Rahul ku",
    "forward this to the team",
    "WhatsApp send pannu",
  ])
    assert.equal(reads(text, "send"), "yes", text);
});

test("saying not to send refuses it, before or after the verb", () => {
  for (const text of [
    "anuppadha",
    "send pannadha",
    "ippo send vendam",
    "send vendam",
    "don't send it yet",
    "do not send",
    "write it without sending",
    "anuppama iru",
  ])
    assert.equal(reads(text, "send"), "refused", text);
});

test("each kind of lasting action needs its own words", () => {
  assert.equal(reads("Amazon la idha vaangu", "pay"), "yes");
  assert.equal(reads("payment pannu", "pay"), "yes");
  assert.equal(reads("kaasu kattu", "pay"), "yes");
  assert.equal(reads("price check pannu", "pay"), "no");
  assert.equal(reads("pazhaya mails azhi", "delete"), "yes");
  assert.equal(reads("idha thookidu", "delete"), "yes");
  assert.equal(reads("mails kaatu", "delete"), "no");
  assert.equal(reads("idha delete pannadha", "delete"), "refused");
  assert.equal(reads("anumathi kodu", "grant"), "yes");
  assert.equal(reads("allow camera", "grant"), "yes");
  assert.equal(reads("rm -rf build run pannu", "run"), "yes");
  // Sending is not deleting, paying or uploading.
  for (const kind of ["pay", "delete", "upload", "grant"])
    assert.equal(reads("Riya ku mail anuppu", kind), "no", kind);
});

test("sending a file allows the upload it needs", () => {
  assert.equal(reads("intha PDF Riya ku anuppu", "upload"), "yes");
  assert.equal(reads("screenshot mail anuppu", "upload"), "yes");
  assert.equal(reads("file attach pannu", "upload"), "yes");
  assert.equal(reads("Riya ku mail anuppu", "upload"), "no");
  assert.equal(reads("PDF anuppu aana upload pannadha", "upload"), "refused");
});

test("the last thing said wins, and a comma ends a “no”", () => {
  assert.equal(reads("draft ezhuthu, send pannadha. illa illa, send pannu", "send"), "yes");
  assert.equal(reads("anuppadha, seri anuppu", "send"), "yes");
  assert.equal(reads("anuppu... illa nillu, send pannadha", "send"), "refused");
  assert.equal(reads("send it. actually, don't send it", "send"), "refused");
  assert.equal(reads("don't send it yet. ok now send it", "send"), "yes");
});
