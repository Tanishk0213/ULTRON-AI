const test = require("node:test");
const assert = require("node:assert/strict");
const { romanize } = require("../app/hinglish");
const {
  languageCatalog,
  languageCode,
  languageInstructions,
  whisperLanguage,
  quickCommand,
} = require("../app/languages");

test("text is left in Latin letters as provided", () => {
  for (const text of ["Done", "Paused · You took control", "", "café 日本"])
    assert.equal(romanize(text), text);
  assert.equal(romanize(undefined), undefined);
});

test("Tanglish is a language choice that understands Tamil and English", () => {
  assert.equal(languageCode("ta-Latn"), "ta-Latn");
  assert.equal(whisperLanguage("ta-Latn"), "ta");
  const entry = languageCatalog().find((l) => l.id === "ta-Latn");
  assert.equal(entry.label, "Tanglish");
  assert.equal(entry.native, "Tanglish");
  const rule = languageInstructions("ta-Latn");
  assert.match(rule, /Tamil, English or Tanglish/);
  assert.match(rule, /Latin/);
  assert.match(rule, /never in Tamil script/);
  assert.deepEqual(quickCommand("கீழே ஸ்க்ரோல் செய்", "ta-Latn"), {
    action: "scroll",
    dy: 600,
  });
  assert.deepEqual(quickCommand("scroll down", "ta-Latn"), {
    action: "scroll",
    dy: 600,
  });
});
