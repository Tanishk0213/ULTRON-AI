const { test } = require("node:test");
const assert = require("node:assert/strict");
const { search, translateCommand } = require("../app/ultron-commands");
const { local } = require("../app/commands");
test("Google Chrome commands avoid web search", () => {
  for (const command of ["Google Chrome moodu", "Google Chrome open pannu"])
    assert.equal(search(command, "google"), undefined);
  assert.equal(translateCommand("Google Chrome open pannu"), "open chrome");
  assert.equal(
    search("Google la chrome downloads"),
    "https://www.google.com/search?q=chrome%20downloads",
  );
});
test("YouTube launch, follow-up search and Calculator", () => {
  for (const phrase of ["open YouTube", "YouTube open pannu", "YouTube thora"])
    assert.equal(search(phrase), "https://www.youtube.com/");
  for (const phrase of [
    "search for jazz",
    "adhula jazz search pannu",
    "YouTube la jazz search pannu",
    "search jazz on youtube",
  ])
    assert.equal(
      search(phrase, "youtube"),
      "https://www.youtube.com/results?search_query=jazz",
    );
  assert.equal(search("search for jazz"), undefined);
  assert.equal(search("youtube search pannu"), "query");
  assert.equal(local("calculator open pannu").text, "calculator");
});
test("Tanglish and English shortcuts", () => {
  for (const [phrase, action, text] of [
    ["Notepad open pannu", "open", "notepad"],
    ["Chrome thora", "open", "chrome"],
    ["ULTRON, type pannu Hello", "type", "Hello"],
    ["ezhuthu Vanakkam", "type", "Vanakkam"],
    ["adutha tab", "press", "ctrl+tab"],
  ]) {
    const v = local(phrase);
    assert.equal(v.action, action);
    assert.equal(v.text, text);
  }
  assert.equal(local("mela po").dy, -600);
  assert.equal(translateCommand("numbers kaatu"), "show numbers");
  assert.equal(translateCommand("4 la click pannu"), "click 4");
});
test("ambiguous launch, chained or negated actions stay unmatched", () => {
  for (const s of [
    "Notepad open pannadha",
    "Chrome open pannu apparam delete pannu",
    "chrome.exe /x",
    "run cmd.exe",
  ])
    assert.equal(local(s), undefined);
});
test("encoded queries stay on allowlisted hosts", () => {
  for (const s of [
    "YouTube la AI tutorials search pannu",
    "Google la &x=1# search pannu",
    "YouTube https://example.org/hello",
  ]) {
    const u = new URL(search(s));
    assert.ok(["www.youtube.com", "www.google.com"].includes(u.host));
    assert.equal(u.searchParams.size, 1);
  }
  assert.equal(
    search("youtube la AI tutorials search pannu"),
    "https://www.youtube.com/results?search_query=AI%20tutorials",
  );
  assert.equal(search("https://example.org/"), undefined);
});

test("opening the site is not part of the search", () => {
  for (const phrase of [
    "YouTube open pannu apparam lofi music search pannu",
    "youtube open panni lofi music search pannu",
    "YouTube open pannu and lofi music",
  ])
    assert.equal(
      search(phrase),
      "https://www.youtube.com/results?search_query=lofi%20music",
      phrase,
    );
  assert.equal(
    search("Google open pannu apparam weather search pannu"),
    "https://www.google.com/search?q=weather",
  );
});

test("a channel opens a search for channels, and adhula is not searched", () => {
  const channels = (name) =>
    "https://www.youtube.com/results?search_query=" +
    name +
    "&sp=EgIQAg%253D%253D";
  for (const phrase of [
    "YouTube open pannu apparam adhula yashudeveloper channel thora",
    "YouTube thora apparam yashudeveloper oda channel kaatu",
    "YouTube la yashudeveloper channel",
  ])
    assert.equal(search(phrase), channels("yashudeveloper"), phrase);
  const u = new URL(search("YouTube open pannu apparam adhula a&b=1 channel thora"));
  assert.equal(u.host, "www.youtube.com");
  assert.equal(u.searchParams.get("search_query"), "a&b=1");
  assert.equal(
    search("Google la yashudeveloper channel"),
    "https://www.google.com/search?q=yashudeveloper%20channel",
  );
  for (const phrase of [
    "YouTube thora apparam adhula lofi music podu",
    "youtube la lofi music play pannu",
  ])
    assert.equal(
      search(phrase),
      "https://www.youtube.com/results?search_query=lofi%20music",
      phrase,
    );
});

test("a chained command splits once, after a command of its own", () => {
  const { splitCommand, followUp } = require("../app/ultron-commands");
  assert.deepEqual(splitCommand("Notepad open pannu apparam adhula hello type pannu"), [
    "Notepad open pannu",
    "adhula hello type pannu",
  ]);
  assert.deepEqual(splitCommand("Hey ULTRON, Chrome open pannu aduthu YouTube thora"), [
    "Chrome open pannu",
    "YouTube thora",
  ]);
  assert.deepEqual(splitCommand("calculator open pannu, then type 5"), [
    "calculator open pannu",
    "type 5",
  ]);
  assert.deepEqual(splitCommand("ezhuthu hello and bye"), [
    "ezhuthu hello and bye",
  ]);
  assert.deepEqual(splitCommand("apparam enna"), ["apparam enna"]);
  const [head] = splitCommand("hello and bye type pannu");
  assert.equal(local(head), undefined);
  assert.equal(
    local(splitCommand("Notepad open pannu apparam adhula hello type pannu")[0]).text,
    "notepad",
  );
  assert.equal(followUp.exec("apparam save pannu")[1], "save pannu");
  assert.equal(followUp.exec("adhuku apparam YouTube thora")[1], "YouTube thora");
  assert.equal(followUp.exec("apparamum"), null);
});

test("Windows dictation runs only on Windows, and Mac voice goes to the bar", () => {
  const { dictationFor } = require("../app/ultron-commands");
  assert.equal(dictationFor("dictate", false, "win32"), "windows");
  assert.equal(dictationFor("voice", false, "win32"), "windows");
  assert.equal(dictationFor("voice", true, "win32"), "");
  assert.equal(dictationFor("voice", false, "darwin"), "");
  assert.equal(dictationFor("voice", true, "darwin"), "");
  assert.equal(dictationFor("dictate", false, "darwin"), "unavailable");
  assert.equal(dictationFor("send", false, "win32"), "");
});
