// What the person's own request lets ULTRON do that can't be taken back.
// It is read on this computer, from the words typed or heard, never from the
// model or the screen. Anything not clearly asked for is not allowed: a
// misreading blocks an action and never lets one through.

// Each kind: words that ask for it. English and Tanglish (Latin letters).
const asks = {
  send: [
    "(?:re)?send(?:s|ing)?",
    "sent",
    "repl(?:y|ies|ied|ying)",
    "respond(?:s|ing)?",
    "forward(?:s|ed|ing)?",
    "post(?:s|ed|ing)?",
    "tweet",
    "submit(?:s|ted|ting)?",
    "shar(?:e|es|ed|ing)",
    "publish(?:es|ed|ing)?",
    "anupp\\w*",
    "(?:e-?mail|mail|message|msg|text|sms|whatsapp|dm|reply|forward|post|send)\\s+(?:pann\\w*|panni\\w*|anupp\\w*)",
  ],
  pay: [
    "pay(?:s|ing)?",
    "paid",
    "payment",
    "buy(?:s|ing)?",
    "bought",
    "purchas(?:e|es|ed|ing)",
    "order",
    "check ?out",
    "subscribe",
    "donate",
    "transfer",
    "recharge",
    "book",
    "vaang\\w*",
    "vang\\w*",
    "katt\\w*",
    "(?:pay|order|book|transfer)\\s+pann\\w*",
    "kaasu\\s+(?:anupp\\w*|katt\\w*|transfer\\w*)",
  ],
  delete: [
    "delet(?:e|es|ed|ing)",
    "remov(?:e|es|ed|ing)",
    "trash(?:es|ed|ing)?",
    "eras(?:e|es|ed|ing)",
    "discard(?:s|ed|ing)?",
    "empty",
    "uninstall",
    "azhi\\w*",
    "thook\\w*",
    "thookk\\w*",
    "(?:delete|remove|clear)\\s+pann\\w*",
  ],
  upload: [
    "upload(?:s|ed|ing)?",
    "attach(?:es|ed|ing)?",
    "attachment",
    "(?:upload|attach)\\s+pann\\w*",
  ],
  grant: [
    "allow",
    "permit",
    "grant",
    "approve",
    "authori[sz]e",
    "install",
    "accept",
    "agree",
    "enable",
    "anumathi",
    "(?:allow|approve|install|accept|enable)\\s+pann\\w*",
  ],
  run: [
    "run",
    "execute",
    "run\\s+pann\\w*",
    "command",
  ],
};
const kinds = Object.keys(asks);

// “anuppadha”, “send pannadha”, “don't send”, “send vendaam”, “anuppama”.
const no = "(?:don['’]?t|do not|never|not|without|illa|vendam|venam|venda)";
const notAfter = "(?:vendam|venam|venda|koodadhu|koodathu|pannadha|pannadhe|illa)";
const boundary = (s) => "(?<![\\p{L}\\p{N}\\p{M}])(?:" + s + ")(?![\\p{L}\\p{N}\\p{M}])";
const wanted = {},
  refused = {};
for (const kind of kinds) {
  const verb = "(?:" + asks[kind].join("|") + ")";
  wanted[kind] = new RegExp(boundary(verb), "giu");
  const gap = "\\s+(?:[^\\s,.;:!?]+\\s+)?";
  refused[kind] = new RegExp(
    boundary(no + gap + verb) + "|" + boundary(verb + gap + notAfter) + "|" + boundary("(?:send|anupp|pay|buy|vaang|delet|remov|azhi|thook|upload|attach|allow|install|run)\\w*(?:adhe|adha|ama)"),
    "giu",
  );
}
// Uploading is part of sending a file: “intha PDF Priya ku send pannu”.
const fileWords = boundary(
  "file|files|pdf|photo|photos|image|images|picture|screenshot|document|doc|attachment",
);

function readings(text) {
  return [String(text || "").normalize("NFC").toLowerCase()];
}

function latest(said, kind) {
  let refusedAt = -1;
  const spans = [];
  for (const m of said.matchAll(refused[kind])) {
    spans.push([m.index, m.index + m[0].length]);
    refusedAt = Math.max(refusedAt, m.index);
  }
  let wantedAt = -1;
  for (const m of said.matchAll(wanted[kind]))
    if (!spans.some(([a, b]) => m.index >= a && m.index < b))
      wantedAt = Math.max(wantedAt, m.index);
  if (refusedAt < 0 && wantedAt < 0) return null;
  return wantedAt > refusedAt ? "yes" : "refused";
}

function scope(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  const said = readings(text);
  const allowed = new Set(),
    forbidden = new Set();
  for (const kind of kinds) {
    const answers = said.map((reading) => latest(reading, kind));
    if (answers.includes("refused")) forbidden.add(kind);
    else if (answers.includes("yes")) allowed.add(kind);
  }
  if (
    allowed.has("send") &&
    !forbidden.has("upload") &&
    said.some((reading) => new RegExp(fileWords, "iu").test(reading))
  )
    allowed.add("upload");
  return {
    text,
    allows(kind) {
      if (forbidden.has(kind)) return "refused";
      return allowed.has(kind) ? "yes" : "no";
    },
  };
}

module.exports = { scope, kinds };
