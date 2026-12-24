// A whole-utterance grammar keeps instructions embedded in dictation or
// searches out of the fast path. Directions and units may be code-switched.
const pageSizes = new Map(
  [
    [0.5, "half ara arai"],
    [1, "a one 1 oru"],
    [2, "two 2 rendu"],
    [3, "three 3 moonu"],
    [4, "four 4 naalu"],
    [5, "five 5 anju"],
  ].flatMap(([n, words]) => words.split(" ").map((w) => [w, n])),
);
function pageScroll(phrase) {
  const words = phrase
    .replace(/\bhalf (?:of )?(?:a |the )?/, "half ")
    .replace(/\b(full|whole) (?=pages?\b)/, "")
    .replace(/\bby (?=\S)/, "")
    .split(" ");
  if (words.length < 3 || words.length > 4) return;
  const verb = words.findIndex((w) => ["scroll", "go", "move", "po"].includes(w));
  if (verb !== -1) words.splice(verb, 1);
  const dir = words.findIndex((w) => w === "up" || w === "down");
  if ((dir !== 0 && dir !== 2) || words.length !== 3) return;
  const sign = words.splice(dir, 1)[0] === "up" ? -1 : 1;
  if (!pageSizes.has(words[0]) || !/^(?:pages?|screens?|pakkam)$/u.test(words[1]))
    return;
  const pages = sign * pageSizes.get(words[0]);
  return { action: "scroll", pages, dy: pages * 600 };
}
function wheelCommand(text) {
  if (typeof text !== "string" || text.length > 200) return;
  const phrase = text
    .replace(/[.!?]+$/u, "")
    .replace(/^(?:(?:please|ippo)[, ]+)+/u, "")
    .replace(/ (?:please|pannu|panu|panni vidu|po)$/u, "")
    .replace(/(^| )(?:keela|keezha|keela pakkam)(?= |$)/gu, "$1down")
    .replace(/(^| )(?:mela|mela pakkam)(?= |$)/gu, "$1up")
    .replace(
      /\bscroll (?:it|this|the|this page|the page|this screen|the screen) (?=up|down)/,
      "scroll ",
    )
    .replace(
      /(?:^| )(?:konjam|a little bit|a little|a bit|a touch|slightly)(?= |$)/u,
      " small",
    )
    .replace(/(?:^| )(?:neraya|romba|a lot)(?= |$)/u, " large")
    .trim();
  const page = pageScroll(phrase);
  if (page) return page;
  const subject =
    /(?:^| )(?:(?:intha|andha|the|this) )?(?:page|screen)(?: ah| va)?(?= |$)/u;
  const scoped = phrase.replace(subject, "").trim();
  const parts = scoped.split(" ");
  if (
    !parts.includes("scroll") &&
    scoped !== phrase &&
    / (?:pannu|panu|panni vidu|po)[.!?]*$/u.test(text) &&
    parts.some((w) => w === "down" || w === "up")
  )
    parts.push("scroll");
  if (!parts.includes("scroll") || parts.length > 3) return;
  let direction, amount;
  for (const token of parts) {
    if (token === "scroll") continue;
    if ((token === "up" || token === "down") && !direction)
      direction = token === "up" ? -1 : 1;
    else if (["small", "large"].includes(token) && !amount)
      amount = token === "small" ? 200 : 1200;
    else return;
  }
  if (parts.indexOf("scroll") !== parts.lastIndexOf("scroll")) return;
  return { action: "scroll", dy: (direction || 1) * (amount || 600) };
}

// Require an explicit video target for media playback. Bare "pause", "mute"
// or "stop" belong to ULTRON's own microphone and session controls.
function browserControl(text) {
  const phrase = text
    .replace(/^(?:can you |could you |would you |please )/, "")
    .replace(/ (?:pannu|panu|panni vidu)$/u, "")
    .replace(/^(?:intha|andha) /u, "this ")
    .replace(/ (?:ah|va) /gu, " ");
  if (
    /^(?:(?:reload|refresh)(?: (?:this |the |current )?(?:page|tab|website))?|(?:this |the |current )?(?:page|tab|website) (?:reload|refresh))$/.test(
      phrase,
    )
  )
    return { kind: "browser_control", op: "reload" };
  const m =
    /^(?:(pause|play|resume|mute|unmute) (?:the |this |current )?video|(?:the |this |current )?video (pause|play|resume|mute|unmute|niruthu|nillu|podu))$/.exec(
      phrase,
    );
  if (!m) return;
  const word = m[1] || m[2];
  const op = /^(?:niruthu|nillu)$/.test(word)
    ? "pause"
    : /^(?:resume|podu)$/.test(word)
      ? "play"
      : word;
  return { kind: "browser_control", op };
}

function tabWords(text) {
  return text
    .replace(/^(?:would|can|could) you (?:please )?/, "")
    .replace(
      /^(open|create|add|launch|make) (?:one more|another|an additional) tab\b/,
      "$1 a new tab",
    )
    .replace(/^go to (?:a )?new tab\b/, "new tab")
    .replace(
      /^(?:(open|create|add|launch|make) (?:a )?|a )?fresh tab\b/,
      "new tab",
    )
    .replace(/(?:^| )innoru tab(?= |$|,)/gu, " new tab")
    .replace(/(?:^| )pudhu browser tab(?= |$|,)/gu, " new tab")
    .replace(/^(?:abre (?:una )?|abrir (?:una )?)?nueva pestaña$/u, "new tab")
    .replace(/\bgoogle chrome\b/g, "chrome")
    .replace(/(?:^| )(?:new|pudhu|puthu)\s+tab(?= |$|,)/gu, " new tab")
    .replace(/new tab, +/g, "new tab ")
    .replace(/(?:^| )oru (?=new tab)/gu, " oru ")
    .replace(/(^chrome|^edge|^firefox|^brave|^safari|new tab) (?:la|mela)(?= |$)/gu, "$1 la")
    .replace(
      /(?:^| )(?:open panu|open pannu|open panni|thora|thiranthu)(?= |$|,)/gu,
      " open pannu",
    )
    .replace(/\s+/g, " ")
    .trim();
}
function tabContext(text) {
  if (!/\btab\b/u.test(text)) return;
  const phrase = tabWords(text);
  const prefix =
    /^(?:(?:can you |could you ))?(?:(chrome|edge|brave|firefox|safari|browser) (?:la )?)?(?:open |create |launch )?(?:a |one |oru )?new tab (.+)$/u.exec(
      phrase,
    );
  if (prefix) {
    const rest = prefix[2]
      .replace(/^(?:la|open pannu|open panni(?:ttu)?|thora)[, ]+/u, "")
      .replace(/^(?:poyi|poitu)[, ]+/u, "")
      .replace(/^(?:apparam|apram|aduthu|and then|and|then) /u, "")
      .replace(/^(?:adhula|ithula|anga) /u, "")
      .replace(/^go to /, "open ");
    if (rest !== prefix[2]) return { body: rest, browser: prefix[1] };
  }
  const suffix =
    /^(.+?) (?:in|on) (?:a |the )?new tab(?: in (chrome|edge|brave|firefox|safari))?$/u.exec(
      phrase,
    );
  if (suffix) return { body: suffix[1], browser: suffix[2] };
}

const engines = {
  google: "https://www.google.com/search?q=",
  youtube: "https://www.youtube.com/results?search_query=",
  maps: "https://www.google.com/maps/search/?api=1&query=",
};
function mapSearch(body) {
  if (
    typeof body !== "string" ||
    body.length > 320 ||
    /["“”\n;,]|(?:^| )(?:and|then|apparam|apram|aduthu|adhuku apparam|vendam|venam|illa|pannadha)(?: |$)/u.test(
      body,
    )
  )
    return;
  const m =
    /^(?:(?:search(?: for)?|find|look up) (.+?) (?:on|in) (?:google )?maps|(?:search|find) (?:on |in )?(?:google )?maps for (.+)|(?:google )?maps la (.+?) (?:search pannu|thedu))$/u.exec(
      body,
    );
  if (!m) return;
  const query = (m[1] || m[2] || m[3]).trim();
  if (!query || /^(?:for|something|it|this|that|idhu|adhu)$/u.test(query))
    return;
  return { site: "maps", query };
}
function destination(body) {
  if (
    !body ||
    body.length > 320 ||
    /["“”\n;,]|(?:^| )(?:and (?:then|scroll|click|open|close|type|send|press|delete|search|go|select|download|save|wait|move|hover|play|pause|mute|unmute|reload|refresh)|then|apparam|apram|aduthu|adhuku apparam|vendam|venam|illa|pannadha)(?: |$)/u.test(
      body,
    )
  )
    return;
  const maps = mapSearch(body);
  if (maps) return maps;
  const text = body
    .replace(/\byou tube\b/gu, "youtube")
    .replace(/^(?:on |in )?(google|youtube) (?:la|for) /u, "$1 ")
    .replace(/^search (?:on |in )?(google|youtube) for /, "$1 search for ");
  const siteName = text
    .replace(/^(?:open|go to|visit|launch) /, "")
    .replace(/ (?:ah |va )?(?:open pannu|thora|podu)$/u, "")
    .trim();
  const site = require("./workspace").knownSite(siteName);
  if (site) return { site };
  const domain = siteName.replace(/^https:\/\//, "").replace(/\/$/, "");
  if (
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain) &&
    domain.length <= 253
  )
    return { domain };
  const engine = /^(google|youtube) /.exec(text);
  const query = engine ? text.slice(engine[0].length) : text;
  const reverse = /^search (?:for )?(.+) on (google|youtube)$/.exec(query);
  if (reverse && !engine) return { site: reverse[2], query: reverse[1] };
  const search =
    /^(?:search for |search |find )(.+)$/.exec(query) ||
    /^(.+?) (?:search pannu|thedu)$/u.exec(query);
  if (!search || /^(?:pannu|panu|for)$/u.test(search[1])) return;
  return { site: engine?.[1] || "google", query: search[1] };
}
function destinationURL(dest) {
  if (!dest) return;
  if (dest.query) {
    if (
      !Object.hasOwn(engines, dest.site) ||
      typeof dest.query !== "string" ||
      dest.query.length > 320
    )
      return;
    return engines[dest.site] + encodeURIComponent(dest.query.toWellFormed());
  }
  if (
    dest.domain &&
    typeof dest.domain === "string" &&
    destination(dest.domain)?.domain === dest.domain
  )
    return "https://" + dest.domain + "/";
  return require("./workspace").siteURL(dest.site);
}
function liveBrowserSpeech(raw) {
  const s = raw
    .toLowerCase()
    .trim()
    .replace(/[.?!]+$/u, "")
    .replace(/\s+/g, " ");
  if (/^(?:n(?:ew|e) tab|new tap) (?:open pannu|open panu|thora)$/u.test(s))
    return "new tab";
  if (/^scroll (?:panu|pannu)$/u.test(s)) return "scroll down";
  if (/^(?:(?:pose|paws) (?:the |this )?video|video (?:pose|paws) pannu)$/.test(s))
    return "pause the video";
  return raw;
}
module.exports = {
  wheelCommand,
  browserControl,
  mapSearch,
  tabWords,
  tabContext,
  destination,
  destinationURL,
  liveBrowserSpeech,
};
