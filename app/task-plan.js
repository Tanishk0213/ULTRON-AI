const { declinedAction, local } = require("./commands");
const { desktopRequest, clean, join } = require("./desktop-voice");
const { workspace } = require("./workspace");
const { semantic } = require("./evidence");
const { tabContext, destination, mapSearch } = require("./browser-voice");
const { calculation } = require("./voice-math");

const ordinalWords = [
  "first|1st|modhal",
  "second|2nd|rendavadhu",
  "third|3rd|moonavadhu",
  "fourth|4th|naalavadhu",
  "fifth|5th|anjavadhu",
  "last|kadaisi",
];
function ordinalTarget(text) {
  const m =
    /^(?:click (?:on )?(?:the )?(\S+) (?:([\p{L}\p{M}0-9 -]{1,40}) )?(button|tab|link|checkbox|field)|(\S+) (?:([\p{L}\p{M}0-9 -]{1,40}) )?(button|tab|link|checkbox|field) (?:la|mela) click(?: pannu)?)$/u.exec(
      text,
    );
  if (!m) return;
  const index = ordinalWords.findIndex((group) =>
    group.split("|").includes(m[1] || m[4]),
  );
  if (index < 0) return;
  const filter = m[2] || m[5];
  if (
    filter &&
    /(?:^| )(?:and|or|illana|vendam|venam|illa|not|except|instead)(?: |$)/u.test(
      filter,
    )
  )
    return;
  const role = m[3] || m[6];
  return {
    kind: "target",
    gesture: "click",
    label: [m[1] || m[4], filter, role].filter(Boolean).join(" "),
    filter,
    ordinal: index === 5 ? -1 : index,
    role,
  };
}
const allowed = new Set([
  "open",
  "snap_left",
  "snap_right",
  "maximize_window",
  "minimize_window",
  "restore_window",
  "scroll",
  "save_screenshot",
]);
function specific(text, platform) {
  const video =
    /^(?:play (?:the )?(\S+) video|(\S+) video (?:podu|play pannu))$/u.exec(
      text,
    );
  if (video) {
    const word = video[1] || video[2],
      idx = ordinalWords.findIndex((group) => group.split("|").includes(word));
    if (idx >= 0)
      return {
        kind: "target",
        gesture: "click",
        label: word + " video",
        role: "link",
        video: true,
        ordinal: idx === 5 ? -1 : idx,
      };
  }
  const toggle =
    /^(?:(turn on|turn off|enable|disable) (?:the )?(.+?)|(.+?) (?:ah |va )?(on|off) pannu)$/u.exec(
      text,
    );
  if (toggle && !join.test(text)) {
    const label = (toggle[2] || toggle[3]).replace(/ (?:switch|checkbox)$/, "");
    if (label.length <= 64)
      return {
        kind: "target",
        gesture: "click",
        label,
        desired: ["turn on", "enable", "on"].includes(toggle[1] || toggle[4]),
      };
  }
  const basic = desktopRequest(text, platform);
  if (basic?.kind === "target") {
    const aliases = {
      "gear icon": "settings",
      "settings icon": "settings",
      "magnifying glass": "search",
      "search icon": "search",
      "three dots": "more options",
    };
    if (Object.hasOwn(aliases, basic.label))
      return { ...basic, label: aliases[basic.label], alias: true };
    if (basic.gesture !== "move" && semantic(basic.label))
      return { ...basic, goal: true };
  }
}
function part(text, platform) {
  const direct =
    tabTask(text, platform) ||
    workspace(text, platform) ||
    ordinalTarget(text) ||
    specific(text, platform) ||
    desktopRequest(text, platform);
  if (direct) return direct;
  const step = local(text, "auto", platform);
  if (allowed.has(step?.action)) return { kind: "local", step };
}
function tabTask(text, platform, scoped = tabContext(text)) {
  if (!scoped || (scoped.browser === "safari" && platform !== "darwin")) return;
  const dest = destination(scoped.body);
  const browser = scoped.browser === "browser" ? undefined : scoped.browser;
  if (dest) return { kind: "new_tab", browser, destination: dest };
  if (
    /^(?:(?:idhu|intha|adhu) (?:pannu|podu)|do (?:it|this|that)|search(?: pannu)?)$/u.test(
      scoped.body,
    )
  )
    return {
      kind: "clarify",
      message: "Pudhu tab la endha website open pannanum illa enna search pannanum?",
    };
}
function planRequest(input, platform = process.platform) {
  if (
    !["win32", "darwin"].includes(platform) ||
    typeof input !== "string" ||
    input.length > 640 ||
    /[\r\n]/u.test(input.trim())
  )
    return;
  const text = clean(input);
  if (
    !text ||
    declinedAction(text) ||
    /^(?:type|write|dictate|ezhuthu|type pannu) |["“”\n]/u.test(text)
  )
    return;
  const scope = tabContext(text);
  const tab = scope && tabTask(text, platform, scope);
  if (tab) return tab;
  const maps = mapSearch(text);
  if (maps) return { kind: "new_tab", destination: maps };
  const math = calculation(text);
  if (math) return math;
  if (text.startsWith("search ")) return desktopRequest(text, platform);
  if (scope && !(scope.browser === "safari" && platform !== "darwin")) {
    const tail = scope.body.split(
      /(?:,?\s+(?:and then|then|apparam|apram|aduthu|adhuku apparam|and)\s+|[,;]\s*)/u,
    );
    const dest = destination(tail[0]);
    if (dest) tail.shift();
    const steps = tail.map((p) => local(p, "auto", platform));
    if (steps.length && steps.every((step) => step?.action === "scroll")) {
      const first = {
        kind: "new_tab",
        browser: scope.browser === "browser" ? undefined : scope.browser,
      };
      if (dest) first.destination = dest;
      return build([
        first,
        ...steps.map((step) =>
          step.pages
            ? { kind: "scroll", dy: step.dy, pages: step.pages }
            : { kind: "local", step },
        ),
      ]);
    }
  }
  if (
    /^(?:what did i (?:ask|say)(?: last| before)?|last request|munnadhi command|naan enna sonnen)$/u.test(
      text,
    )
  )
    return { kind: "recall" };
  if (
    /^(?:last (?:answer|reply)|what was your last (?:answer|reply)|munnadhi badhil|last reply enna)$/u.test(
      text,
    )
  )
    return { kind: "answer" };
  if (
    /^(?:repeat (?:the )?(?:last |previous )?layout|pazhaya layout (?:vai|podu))$/u.test(
      text,
    )
  )
    return { kind: "repeat_layout" };
  if (
    /^(?:open (?:the )?(?:previous|last|same) app|pazhaya app (?:open pannu|thora))$/u.test(
      text,
    )
  )
    return { kind: "previous_app" };
  if (
    /^(?:resume (?:the )?(?:last )?(?:plan|task)|meedhi (?:velai |task )?(?:pannu|mudichu vidu))$/u.test(
      text,
    )
  )
    return { kind: "resume" };
  const divider =
    /(?:,?\s+(?:and then|then|apparam|apram|aduthu|adhuku apparam)\s+|;\s*)/u;
  if (!divider.test(text)) {
    const direct =
      workspace(text, platform) ||
      ordinalTarget(text) ||
      specific(text, platform);
    if (direct) return direct;
    if (!join.test(text) || desktopRequest(text, platform)) return;
  }
  let parts = text.split(divider);
  if (parts.length === 1) {
    parts = text.split(join);
    const list =
      /^(?:open|launch) /.test(text) || / (?:open pannu|thora)$/u.test(text);
    if (list) {
      const apps = parts.map((p) =>
        part(
          "open " +
            p
              .replace(/^(?:open|launch) /, "")
              .replace(/ (?:open pannu|thora)$/u, ""),
          platform,
        ),
      );
      if (apps.every((t) => t?.step?.action === "open")) return build(apps);
    }
  }
  if (parts.length < 2 || parts.some((p) => !p.trim())) return;
  const steps = parts.map((p) => part(p.trim(), platform));
  if (steps.every((t) => t && t.kind !== "clarify")) return build(steps);
}
function build(steps) {
  if (steps.length > 8)
    return {
      kind: "clarify",
      message: "Which eight steps should I do first?",
    };
  return { kind: "plan", steps };
}
function heading(task) {
  if (task.kind === "local")
    return (
      task.step.action.replaceAll("_", " ") +
      " " +
      (task.step.text || "")
    ).trim();
  if (task.kind === "target")
    return task.gesture.replace("_", " ") + " · " + task.label;
  if (task.kind === "browser_control")
    return task.op === "reload" ? "Reload page" : task.op + " video";
  if (task.kind === "calculation") return "Calculate " + task.expression;
  if (task.kind === "workspace")
    return "Arrange " + task.slots.map((s) => s.site || s.app).join(", ");
  return task.kind.replaceAll("_", " ");
}
function uncertain(message) {
  return (
    !message ||
    /[?]|couldn't|could not|no visible|^paused|^cancelled|^stopped at|^incomplete|^name a different|^the target moved|instead of|not confirmed|unverified/i.test(
      message,
    )
  );
}
function resumable(task) {
  return (
    task.kind === "layout" ||
    (task.kind === "local" &&
      [
        "snap_left",
        "snap_right",
        "maximize_window",
        "restore_window",
        "minimize_window",
      ].includes(task.step.action) &&
      task.step.text !== "active")
  );
}
module.exports = { planRequest, heading, uncertain, resumable };
