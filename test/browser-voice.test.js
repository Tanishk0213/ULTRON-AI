const test = require("node:test");
const assert = require("node:assert/strict");
const { local } = require("../app/commands");
const { planRequest } = require("../app/task-plan");
const { desktopRequest } = require("../app/desktop-voice");
const { destinationURL, liveBrowserSpeech } = require("../app/browser-voice");
const { navigateTab } = require("../app/browser-tabs");
function parse(text, platform = "win32") {
  return (
    planRequest(text, platform) ||
    desktopRequest(text, platform) ||
    local(text, "auto", platform)
  );
}
test("a whole spoken scroll defaults down and honors explicit direction and amount", () => {
  for (const [dy, phrases] of [
    [
      600,
      [
        "keela scroll pannu",
        "keezha scroll pannu",
        "scroll down pannu",
        "scroll",
        "page ah keela scroll pannu",
        "please scroll down",
      ],
    ],
    [
      -600,
      [
        "mela scroll pannu",
        "scroll up",
        "page ah mela scroll pannu",
      ],
    ],
    [200, ["konjam scroll pannu", "konjam keela scroll pannu", "scroll a bit"]],
    [-1200, ["neraya mela scroll pannu", "scroll up a lot"]],
  ])
    for (const phrase of phrases) assert.equal(parse(phrase)?.dy, dy, phrase);
  for (const phrase of [
    "please don't scroll",
    "scroll pannadha",
    "scroll up down",
    "type scroll",
    "scroll scroll",
    "click scroll",
    "scroll pannu apparam delete pannu",
  ])
    assert.notEqual(parse(phrase)?.action, "scroll", phrase);
});
test("new tabs accept English and Tanglish without swallowing a follow-up", () => {
  for (const platform of ["win32", "darwin"]) {
    for (const text of [
      "pudhu tab open pannu",
      "new tab open pannu",
      "oru pudhu tab thora",
    ]) {
      assert.equal(parse(text, platform)?.kind, "new_tab", text);
    }
    for (const [text, url] of [
      ["pudhu tab open panni YouTube thora", "https://www.youtube.com/"],
      [
        "pudhu tab open panni YouTube la lofi music search pannu",
        "https://www.youtube.com/results?search_query=lofi%20music",
      ],
      [
        "Open a new tab and search for coffee",
        "https://www.google.com/search?q=coffee",
      ],
      [
        "pudhu tab open panni Google la ultron search pannu",
        "https://www.google.com/search?q=ultron",
      ],
      ["open github in a new tab", "https://github.com/"],
      ["pudhu tab la example.com open pannu", "https://example.com/"],
      [
        "search for coffee in a new tab",
        "https://www.google.com/search?q=coffee",
      ],
      [
        "Open a new tab, and search YouTube for coffee",
        "https://www.youtube.com/results?search_query=coffee",
      ],
    ])
      assert.equal(
        destinationURL(parse(text, platform)?.destination),
        url,
        text,
      );
  }
  assert.equal(parse("Edge la pudhu tab la Gmail open pannu").browser, "edge");
  assert.equal(parse("pudhu tab open panni idhu pannu").kind, "clarify");
  assert.deepEqual(
    parse("new tab open panni scroll pannu").steps.map((s) => s.kind),
    ["new_tab", "local"],
  );
  for (const phrase of [
    "pudhu tab open pannu apparam YouTube thora apparam scroll pannu",
    "pudhu tab open panni YouTube thora apparam scroll pannu",
    "open a new tab and search for coffee and scroll down",
  ]) {
    const plan = parse(phrase);
    assert.equal(plan.kind, "plan", phrase);
    assert.equal(plan.steps.length, 2);
    assert.equal(
      plan.steps[0].destination.site,
      phrase.includes("coffee") ? "google" : "youtube",
    );
    assert.equal(plan.steps[1].step.dy, 600);
  }
  assert.equal(
    parse("open a new tab and search for coffee and click send")?.destination,
    undefined,
  );
});
test("dictation, negation, fragments and arbitrary protocols cannot trigger automatic navigation", () => {
  for (const text of [
    "type pudhu tab la YouTube open pannu",
    "don't open YouTube in a new tab",
    "pudhu tab open panni mail open pannadha",
    "pudhu tab open panni",
    "pudhu tab la javascript:alert(1) open pannu",
    "open file:///test in a new tab",
    "pudhu tab la Google open pannu apparam delete pannu",
    "pudhu tab la https://user@example.com open pannu",
  ]) {
    assert.ok(!parse(text)?.destination, text);
  }
  assert.equal(liveBrowserSpeech("new tab open panu."), "new tab");
  assert.equal(
    liveBrowserSpeech("type new tab open panu."),
    "type new tab open panu.",
  );
  assert.equal(liveBrowserSpeech("Scroll panu."), "scroll down");
  assert.equal(liveBrowserSpeech("Scroll pannu."), "scroll down");
  assert.equal(
    liveBrowserSpeech("type scroll pannu"),
    "type scroll pannu",
  );
  assert.equal(liveBrowserSpeech("NetApp thora"), "NetApp thora");
});
test("navigation needs the same window, selected tab and focused address field before Enter", async () => {
  const view = {
    window: "w",
    tabs: [{ id: "one", selected: true, name: "New Tab" }],
  };
  for (const mode of [
    "ok",
    "other tab",
    "no address",
    "new window",
    "changed field",
    "no navigation",
    "loading",
  ]) {
    const events = [];
    let reads = 0;
    const context = {
      reader: {
        read: async () => {
          const i = ++reads;
          const page = i > 2 && mode === "ok";
          return {
            window: mode === "new window" ? "other" : "w",
            address:
              mode === "no address"
                ? null
                : mode === "changed field" && i > 1
                  ? "second"
                  : "first",
            tabs: [
              {
                id: i > 1 && mode === "other tab" ? "two" : "one",
                selected: true,
                name: page
                  ? "YouTube"
                  : mode === "loading"
                    ? "Loading..."
                    : "New Tab",
              },
            ],
          };
        },
      },
      check: () => {},
      delay: () => {},
      type: (text) => events.push(text),
      enter: () => events.push("enter"),
    };
    const result = navigateTab(view, { site: "youtube" }, context);
    if (mode === "ok") assert.match(await result, /opened in a new tab/);
    else await assert.rejects(result);
    assert.deepEqual(
      events,
      ["no address", "new window"].includes(mode)
        ? []
        : ["other tab", "changed field"].includes(mode)
          ? ["https://www.youtube.com/"]
          : ["https://www.youtube.com/", "enter"],
      mode,
    );
  }
});
