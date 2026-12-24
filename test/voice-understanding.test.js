const test = require("node:test");
const assert = require("node:assert/strict");
const { local, LocalCommands, declinedAction } = require("../app/commands");
const { planRequest } = require("../app/task-plan");
const { desktopRequest } = require("../app/desktop-voice");
const { destinationURL, liveBrowserSpeech } = require("../app/browser-voice");
const { calculation } = require("../app/voice-math");

const direct = (s, platform = "win32") =>
  planRequest(s, platform) || desktopRequest(s, platform);
const parse = (s, platform = "win32") =>
  direct(s, platform) || local(s, "auto", platform);

test("fresh, another and ambiguous spoken tab commands remain distinct", () => {
  for (const platform of ["win32", "darwin"]) {
    for (const phrase of [
      "open a fresh tab",
      "go to a new tab",
      "open another tab",
      "could you please open one more tab",
      "nueva pestaña",
      "innoru tab open pannu",
    ])
      assert.equal(direct(phrase, platform)?.kind, "new_tab", phrase);
    assert.equal(
      direct("please open a fresh tab in Edge", platform).browser,
      "edge",
    );
    for (const phrase of [
      "rendavadhu tab open pannu",
      "rendavadhu tab thora",
      "open the second tab",
    ]) {
      const task = direct(phrase, platform);
      assert.equal(task.kind, "clarify", phrase);
      assert.match(task.message, /\?$/);
    }
  }
  assert.equal(direct("click on the second tab").ordinal, 1);
  assert.equal(parse("close the second tab").text, "index:2");
  assert.deepEqual(direct("open a fresh tab and search for tea").destination, {
    site: "google",
    query: "tea",
  });
});
test("direction and strength survive alternate word order and bilingual page units", () => {
  for (const phrase of [
    "scroll this page down a little",
    "konjam page ah keela scroll pannu",
    "scroll down slightly",
    "scroll the page a bit",
  ])
    assert.equal(parse(phrase)?.dy, 200, phrase);
  for (const [pages, phrase] of [
    [0.5, "scroll down half a page"],
    [-0.5, "ara pakkam mela scroll pannu"],
    [-2, "scroll up two pages"],
    [2, "rendu page keela scroll pannu"],
    [-3, "scroll 3 pages up"],
    [1, "go down a full page"],
  ]) {
    assert.deepEqual(
      direct(phrase),
      { kind: "scroll", pages, dy: pages * 600 },
      phrase,
    );
  }
  assert.equal(parse("scroll up 200").dy, -200);
  assert.equal(
    direct("open a new tab and scroll down half a page").steps.at(-1).pages,
    0.5,
  );
  for (const phrase of [
    "up",
    "scroll down a few pages",
    "scroll down 200 pages",
    "scroll two pages",
    "scroll up down",
    "half the text",
    "scroll down one page and delete file",
  ])
    assert.notEqual(parse(phrase)?.kind, "scroll", phrase);
});
test("follow-ups reuse a recent scroll amount without replaying other inputs", () => {
  let now = 0;
  const history = new LocalCommands(() => now);
  history.completed({ action: "click" });
  assert.equal(history.peek("scroll again"), undefined);
  history.completed({ action: "scroll", dy: -900 });
  assert.equal(history.peek("again"), undefined);
  assert.equal(history.peek("scroll again").dy, -900);
  assert.equal(history.peek("innoru thadava scroll pannu").dy, -900);
  assert.equal(history.peek("konjam innum").dy, -200);
  now = 15000;
  assert.equal(history.peek("scroll again"), undefined);
});
test("browser media and reload requests need an explicit, complete intent", () => {
  for (const [op, phrases] of [
    [
      "reload",
      [
        "reload",
        "refresh this page",
        "intha page ah refresh pannu",
      ],
    ],
    [
      "pause",
      [
        "pause the video",
        "video niruthu",
        "intha video va pause pannu",
      ],
    ],
    [
      "play",
      [
        "play the video",
        "resume this video",
        "intha video podu",
      ],
    ],
    ["mute", ["mute the video", "video mute pannu"]],
    [
      "unmute",
      ["unmute this video", "video va unmute pannu"],
    ],
  ])
    for (const phrase of phrases)
      assert.deepEqual(direct(phrase), { kind: "browser_control", op }, phrase);
  for (const phrase of [
    "pause",
    "resume",
    "mute",
    "stop",
    "mute ULTRON",
    "video moodu",
    "don't play the video",
    "open a video",
    "pause it",
    "refresh my bank account",
    "when I say reload",
    "pause video and send mail",
  ])
    assert.notEqual(direct(phrase)?.kind, "browser_control", phrase);
  assert.equal(direct("play the first video").ordinal, 0);
  assert.equal(direct(liveBrowserSpeech("Paws the video.")).op, "pause");
  assert.equal(liveBrowserSpeech("pose it"), "pose it");
  assert.equal(
    liveBrowserSpeech("write pose the video"),
    "write pose the video",
  );
  assert.equal(
    direct("refresh the page then scroll down").steps[0].op,
    "reload",
  );
  if (["win32", "darwin"].includes(process.platform)) {
    const localCommands = new LocalCommands();
    assert.equal(localCommands.complete("pudhu tab open pannu"), true);
    assert.equal(localCommands.complete("pause the video"), true);
    assert.equal(localCommands.complete("pause"), false);
  }
});
test("named hover preserves the visible control, gesture and optional position", () => {
  for (const [phrase, label, position] of [
    ["hover over the Save button", "save"],
    ["Save button mela mouse vai", "save"],
    ["Search button la mouse kondu po", "search"],
    ["mouse ah Save button mela kondu po", "save"],
    ["hover over the Save button on the right", "save", "right"],
    ["valadhu Save button la mouse vai", "save", "right"],
    ["bottom Connect button la cursor vai", "connect", "bottom"],
    ["Move the pointer to the left Save button", "save", "left"],
    ["idathu Save button mela mouse kondu po", "save", "left"],
  ]) {
    const task = direct(phrase);
    assert.equal(task?.kind, "target", phrase);
    assert.equal(task.label, label, phrase);
    assert.equal(task.gesture, "move", phrase);
    assert.equal(task.position, position, phrase);
    assert.equal(task.goal, undefined);
  }
  const upper = direct("top Connect button la click pannu");
  assert.deepEqual(upper, {
    kind: "target",
    gesture: "click",
    label: "connect",
    role: "button",
    position: "top",
    goal: true,
  });
  assert.equal(
    direct("Test Connect ulla button la click pannu").label,
    "test connect",
  );
  assert.equal(direct("konekt la click pannu").label, "konekt");
  assert.equal(direct("Search button mela click pannu").gesture, "click");
  assert.equal(direct("Click the button labeled Submit").label, "submit");
  assert.equal(direct("Connect la right click pannu").gesture, "right_click");
  assert.equal(direct("double click on Save").gesture, "double_click");
  for (const phrase of [
    "click on the left",
    "click on the top button",
    "click Save or Send",
    "hover over the button",
    "save button mela mouse vai vendam",
    "hover over it",
    "click top left Connect button",
    "click Save instead of Send",
    "search for button la click pannu",
    "hover over Save\nclick Send",
  ])
    assert.equal(direct(phrase), undefined, phrase);
});
test("a Maps lookup has exactly one escaped query and no extra actions", () => {
  for (const text of [
    "search coffee & chai on Maps",
    "find coffee & chai in google maps",
    "maps la coffee & chai search pannu",
    "pudhu tab la maps la coffee & chai search pannu",
  ]) {
    const task = direct(text);
    assert.equal(task.kind, "new_tab", text);
    assert.equal(
      destinationURL(task.destination),
      "https://www.google.com/maps/search/?api=1&query=coffee%20%26%20chai",
    );
  }
  assert.equal(direct("google maps la tea thedu").destination.query, "tea");
  for (const t of [
    "search for on maps",
    "search coffee on maps and click send",
    "search phone on Maps then download",
    "type search coffee on Maps",
    "don't search coffee on Maps",
    "search coffee on Maps\nclick Connect",
  ])
    assert.equal(direct(t)?.destination, undefined, t);
});
test("only explicit, bounded arithmetic can produce a calculator action", () => {
  for (const [text, expression, result, show] of [
    ["open calculator and multiply 23 by 7", "23*7", "161", true],
    ["open the calculator and search 30 plus 44", "30+44", "74", true],
    ["calculator open panni 23 ooda 7 multiply pannu", "23*7", "161", true],
    ["calculator la anju kooda onbadhu koottu", "5+9", "14", true],
    ["divide one hundred by four", "100/4", "25", false],
    ["subtract eighteen from fifty six", "56-18", "38", false],
    ["add two hundred and fifty and seventy five", "250+75", "325", false],
    ["calculate 2 × 9", "2*9", "18", false],
    ["open calculator and multiply -23 by 7", "-23*7", "-161", false],
    ["what is negative five minus negative three", "-5-(-3)", "-2", false],
  ])
    assert.deepEqual(
      direct(text),
      { kind: "calculation", expression, result, show },
      text,
    );
  assert.equal(direct("open calculator and divide 7 by zero").kind, "clarify");
  for (const phrase of [
    "click 8 plus 7",
    "type 2+2",
    "123-456",
    "12/07",
    "1-2-3",
    "calculate 10000 * 8",
    "multiply 2 by 4 and open Chrome",
    "phone 4 plus 3",
    "call +44 512",
    "what is 1/0 +2",
    "calculate 2+2; press enter",
    "send 5 minus 2 to my friend",
    "3**9",
    "open calculator and multiply two by two on my phone",
    "open calculator and search for email",
    "what is this.constructor()",
  ])
    assert.equal(calculation(phrase), undefined, phrase);
});
test("negated speech never triggers the recognized request or an early action", () => {
  for (const t of [
    "do not hover over Save",
    "don't reload",
    "please don't mute the video",
    "never pause the video",
    "scroll pannadha",
    "video play pannadha",
    "pudhu tab open pannadha",
    "don't scroll down and open a tab",
  ]) {
    assert.equal(declinedAction(t), true, t);
    assert.equal(direct(t), undefined, t);
  }
  for (const phrase of [
    "type refresh the page",
    "type mute the video",
    "type hover over Save button",
    "type open a fresh tab",
    "type 3 plus 8",
  ])
    assert.equal(parse(phrase).action, "type", phrase);
});
