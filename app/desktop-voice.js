// Parse only a complete utterance from the user. This is deliberately separate
// from the AI tools: screen text cannot manufacture a layout/undo command.
const { appName, declinedAction, local } = require("./commands");
const { windowTarget } = require("./window-control");
const { tabWords, wheelCommand, browserControl } = require("./browser-voice");

function clean(input) {
  return input
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/u, "")
    .replace(/\s+/gu, " ")
    .replace(/^(?:(?:hey ultron|ultron|please|ippo)[, ]+)+/u, "")
    .replace(/(?:,? please)$/, "");
}

function targetName(value, platform) {
  const name = value
    .trim()
    .replace(/^(?:the |open |launch |put |move |snap |place )/, "")
    .replace(/(?: ah| va| window| open pannu| thora)$/u, "")
    .trim();
  const key = appName(name);
  if (platform === "win32" && ["notes", "textedit"].includes(key))
    return "notepad";
  if (key === "active" || (key === "browser" && platform === "win32")) return;
  if (platform === "darwin") {
    if (key === "textedit") return "notepad";
    if (key === "browser" || key === "notes") return key;
  }
  const target = windowTarget(key, platform);
  if (target && target !== "active") return target;
}
const join =
  /\s*(?:,\s*(?:(?:and|apparam|apram) )?|\s+(?:and|apparam|apram|&|\+|plus)\s+)\s*/u;

function layoutRequest(input, platform = process.platform) {
  if (
    !["win32", "darwin"].includes(platform) ||
    typeof input !== "string" ||
    input.length > 420
  )
    return;
  let text = clean(input);
  if (
    /^(?:type|write|ezhuthu|type pannu|search|dictate) /u.test(text) ||
    declinedAction(text)
  )
    return;
  if (
    /^(?:(?:undo|restore) (?:the )?(?:last |previous )?(?:window )?layout|(?:pazhaya|munnadhi) layout (?:kondu va|restore pannu)|layout undo pannu)$/u.test(
      text,
    )
  )
    return { kind: "undo" };
  if (
    /^(?:swap (?:the )?(?:windows|sides|positions|left and right)|(?:rendu )?(?:windows? |sides? |positions? )?(?:swap pannu|maathu))$/u.test(
      text,
    )
  )
    return { kind: "swap" };
  let monitor;
  text = text
    .replace(
      /(?:^| )(?:on (?:the )?)?(?:monitor|display|screen) (one|two|three|four|[1-9])(?: la| mela)?(?= |,|$)/,
      (_, n) => {
        monitor = Number(n) || { one: 1, two: 2, three: 3, four: 4 }[n];
        return " ";
      },
    )
    .trim()
    .replace(/^,\s*/, "");
  text = text
    .replace(/(?:idathu)(?= |$)/gu, "left")
    .replace(/(?:valadhu)(?= |$)/gu, "right")
    .replace(/(?:pakkam)/gu, "side")
    .replace(/(?:pakkathula pakkathula|side-by-side|left and right)/gu, "side by side")
    .replace(/side by side(?: la)?/gu, "side by side");
  if (
    /^(?:(?:put |show |arrange )?(?:both(?: windows)?|them|these two|the last two apps) side by side|rendum side by side (?:vai|podu|pannu))$/u.test(
      text,
    )
  )
    return { kind: "pair", monitor };
  const marker =
    /(?:^| )(?:side by side|next to each other|in (?:a |the )?(?:grid|split screen)|(?:2x2 |2 by 2 )?grid(?: la)?|split screen(?: la)?)(?= |$)/;
  const grid =
    marker.test(text) || /^(?:tile|arrange|split|layout) /.test(text);
  text = text
    .replace(marker, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:tile|arrange|split|layout|open|place|put|move|snap|show) /, "")
    .replace(/ (?:vai|podu|pannu|kaatu|open pannu|thora)$/u, "")
    .replace(/ (?:ah|va|um|rendum)$/u, "");
  const list = text.split(join);
  if (grid && list.length === 1) {
    const group =
      /^(?:(?:my|the|all|both) )?(.+?) (?:oda )?(?:rendu |ella )?windows$/u.exec(
        text,
      );
    const app = group && targetName(group[1], platform);
    if (app)
      return {
        kind: "group",
        app,
        monitor,
        both: /(?:^| )(?:both|rendu) /u.test(text),
      };
  }
  if (list.length < 2 || list.length > 9) return;
  const names = [];
  const sides = [];
  for (const part of list) {
    const side =
      /^(.+?) (?:ah |va )?(?:(?:to |on )?(?:the )?)(left|right)(?: (?:side|half))?(?: la)?(?: (?:vai|podu|pannu))?$/u.exec(
        part,
      );
    const name = targetName(
      side?.[1] || part.replace(/ windows$/, ""),
      platform,
    );
    if (!name) return;
    names.push(name);
    sides.push(side?.[2]);
  }
  if (sides.some(Boolean)) {
    if (list.length !== 2 || !sides.includes("left") || !sides.includes("right"))
      return;
    if (sides[0] === "right") names.reverse();
  } else if (!grid) return;
  if (new Set(names).size !== names.length)
    return {
      kind: "clarify",
      message: "Name a different app for each position.",
    };
  return { kind: "layout", apps: names, monitor };
}

function quickDesktop(text, platform) {
  const control = browserControl(text);
  if (control) return control;
  const scroll = wheelCommand(text);
  if (scroll?.pages)
    return { kind: "scroll", pages: scroll.pages, dy: scroll.dy };
  let phrase = tabWords(text)
    .replace(
      /^(?:click (?:on )?(?:the )?new tab(?: button)?|new tab (?:button )?la click pannu)$/,
      "new tab",
    )
    .replace(/^(?:can you |could you )/u, "")
    .replace(/\bgoogle chrome\b/g, "chrome")
    .replace(/\s+/g, " ")
    .trim();
  const browser = "(chrome|edge|firefox|brave|safari|browser)";
  const app =
    phrase.match(new RegExp("^" + browser + " (?:(?:la|oda) )?")) ||
    phrase.match(new RegExp(" (?:in |on )?" + browser + "(?: la)?$"));
  if (app) phrase = phrase.replace(app[0], "").trim();
  if (
    /^(?:(?:open|show) (?:a |the )?(?:second|2nd|other) tab|rendavadhu tab (?:open pannu|thora))$/u.test(
      phrase,
    )
  ) {
    return {
      kind: "clarify",
      message: /^(?:open|show) /.test(phrase)
        ? "Switch to the second open tab or open a new one?"
        : "Already open aana second tab ku pogava, illa pudhu tab open pannava?",
    };
  }
  if (
    /^(?:(?:open|create|add|launch|make) )?(?:(?:a|one|oru|another|an) )?(?:new|pudhu|puthu|blank) tab(?: (?:open pannu|thora|podu))?$/.test(
      phrase,
    ) ||
    /^(?:(?:open|create|add) (?:a |one )?tab|(?:oru )?tab (?:open pannu|thora))$/.test(
      phrase,
    )
  ) {
    if (app?.[1] === "safari" && platform !== "darwin") return;
    return {
      kind: "new_tab",
      browser: app?.[1] === "browser" ? undefined : app?.[1],
    };
  }
  if (app) return;
  const all = text
    .replace(/^(?:intha )?(?:windows?|system|pc|laptop|computer|desktop|screen) la /, "")
    .replace(/\bminimise\b/gu, "minimize")
    .replace(/[,\s]+/g, " ")
    .trim();
  if (
    /^(?:minimize (?:all(?: the| my)?(?: open)?(?: windows?| apps?| applications?| screens?)?|everything)|(?:show (?:the )?desktop|go to (?:the )?desktop|desktop kaatu)|(?:ella|ellam) (?:open )?(?:windows?|apps?)(?: um)? minimize pannu)$/.test(
      all,
    )
  )
    return { kind: "minimize_all" };
}

function namedPointer(text, platform) {
  const phrase = text
    .replace(/^(?:could you |can you |would you )(?:please )?/, "")
    .replace(/^mouse vachu /u, "");
  const hover =
    /^(?:hover (?:over |on )?|move (?:the |my )?(?:mouse|cursor|pointer) (?:over|to|onto|on) )(?:the )?(.{1,72})$/.exec(
      phrase,
    ) ||
    /^(?:mouse|cursor|pointer)(?: ah| va)? (.{1,72}?) (?:mela|la) (?:kondu po|vai|move pannu)$/u.exec(
      phrase,
    ) ||
    /^(.{1,72}?) (?:mela|la) (?:(?:mouse|cursor|pointer)(?: ah| va)? (?:kondu po|vai|move pannu)|hover pannu)$/u.exec(
      phrase,
    );
  const eng =
    /^(?:(right|double|left)[ -])?click (?:on )?(?:the )?(.{1,72})$/.exec(
      phrase,
    );
  const ta =
    /^(.{1,72}?) (?:mela|la) (?:(right|double|left) )?click(?: pannu| panu| panni vidu)?$/u.exec(
      phrase,
    );
  if (!hover && !eng && !ta) return;
  let label = (hover?.[1] || eng?.[2] || ta[1]).replace(
    /^(.+? button) (?:on|at) (?:the )?(left|right|top|bottom)$/,
    "$2 $1",
  );
  const hints = {};
  const literal = /^button (?:called|named|labelled|labeled) (.+)$/.exec(label);
  if (literal) {
    label = literal[1];
    hints.role = "button";
  }
  const namedButton = / (?:ulla |oda )?button$/u;
  if (namedButton.test(label)) {
    const base = label
      .replace(namedButton, "")
      .replace(/^idathu /u, "left ")
      .replace(/^valadhu /u, "right ");
    const positioned =
      /^(left|right|top|bottom|mela|keela)(?: side| pakkam)? (.+)$/u.exec(base);
    if (positioned) {
      hints.position =
        { mela: "top", keela: "bottom" }[positioned[1]] || positioned[1];
    }
    if (hover || positioned || base + " button" !== label) {
      label = positioned?.[2] || base;
      hints.role = "button";
    }
  }
  if (!label || /^(?:button|icon|link|field|checkbox)$/u.test(label)) return;
  if (
    /^(?:left|right|top|bottom|upper|lower|middle|center|red|green|blue|yellow|mouse|above|below|next|previous|back of|where|that|the one|cursor|pointer|hover|click|move|mela|keela)(?: |$)|(?:^| )(?:vendam|venam|illa|pannadha|never|not|unless|except|instead|don['’]?t|without|if|illana|or)(?: |$)/u.test(
      label,
    )
  )
    return;
  if (
    /^(?:\d+|here|there|pannu|it|this|that|first|second|third|last|current|inga|anga|adhula|idhu|adhu)(?: |$)|[,;“”"]| (?:and|then|apparam|apram|aduthu) /u.test(
      label,
    ) ||
    local(text, "auto", platform)
  )
    return;
  const how = eng?.[1] || ta?.[2];
  const gesture = hover
    ? "move"
    : how === "right"
      ? "right_click"
      : how === "double"
        ? "double_click"
        : "click";
  return { kind: "target", label, gesture, ...hints };
}

function desktopRequest(input, platform = process.platform) {
  if (
    !["darwin", "win32"].includes(platform) ||
    typeof input !== "string" ||
    input.length > 420 ||
    /[\r\n]/u.test(input.trim())
  )
    return;
  const layout = layoutRequest(input, platform);
  if (layout) return layout;
  const text = clean(input);
  if (
    declinedAction(text) ||
    /^(?:type|write|ezhuthu|type pannu|dictate|search(?! (?:button|icon|field)(?: la | mela ))) /u.test(
      text,
    )
  )
    return;
  const quick = quickDesktop(text, platform);
  if (quick) return quick;
  const amount =
    /^(?:(?:scroll )?(konjam|neraya|romba|a little|a bit|a lot) (up|down|mela|keela|keezha)(?: scroll)?(?: pannu)?|scroll (up|down) (a little|a bit|a lot|konjam|neraya|romba))$/u.exec(
      text,
    );
  if (amount)
    return {
      kind: "scroll",
      dy:
        (/^(up|mela)$/u.test(amount[2] || amount[3]) ? -1 : 1) *
        (/^(neraya|romba|a lot)$/.test(amount[1] || amount[4]) ? 1200 : 200),
    };
  return namedPointer(text, platform);
}

module.exports = { layoutRequest, desktopRequest, targetName, clean, join };
