// "Hey ULTRON, …" typed or heard: drop the wake words before matching.
const { wake } = require("./wake.json");
const names = [...new Set(wake.map((w) => w.split(" ").slice(1).join(" ")))];
const prefix = new RegExp(
  "^(?:(?:hey|hi|hello|okay|ok) )?(?:" + names.join("|") + ")[ ,]+",
  "i",
);

function translateCommand(s, platform = process.platform) {
  const command = s.trimStart().replace(prefix, "");
  if (/^type (?!pann?u\b)/i.test(command)) return command;
  const raw = command.trimEnd();
  const exact = {
    "keela po": "scroll down",
    "keezha po": "scroll down",
    "keela scroll pannu": "scroll down",
    "keezha scroll pannu": "scroll down",
    "scroll down pannu": "scroll down",
    "mela po": "scroll up",
    "mela scroll pannu": "scroll up",
    "scroll up pannu": "scroll up",
    "adutha tab": "next tab",
    "munnadhi tab": "previous tab",
    "pazhaya tab": "previous tab",
    "numbers kaatu": "show numbers",
    "pudhu tab": "new tab",
    "left click": "click",
    "left click pannu": "click",
    "click pannu": "click",
    "right click pannu": "right click",
    "double click pannu": "double click",
  };
  const clean = raw.toLowerCase().replace(/[.!?]+$/u, "");
  if (Object.hasOwn(exact, clean)) return exact[clean];
  // Win+D shows the desktop. Windows only: on a Mac, Cmd+D duplicates files.
  if (
    platform === "win32" &&
    /^(?:(?:windows|window|win)(?: ?\+ ?| )d(?: key| button)? (?:azhuthu|press pannu|press panni vidu)|desktop (?:kaatu|kaami|po)|(?:ella|ellam) (?:windows?(?: um)? )?minimi[sz]e (?:pannu|panni vidu)|show (?:the )?desktop|go to (?:the )?desktop|minimi[sz]e (?:all|everything)(?: windows)?)$/u.test(
      clean,
    )
  )
    return "press meta+d";
  return raw
    .replace(
      /^(?:ippo |apparam |apram )?(notepad|(?:google )?chrome|calculator|settings) (?:ah |va )?(?:thora|thiranthu vidu|open pannu|open panu|open panni vidu)[.!?]?$/i,
      "open $1",
    )
    .replace(/^open google chrome$/i, "open chrome")
    .replace(/^(?:ezhuthu|type pannu|type panu) +/i, "type ")
    .replace(/^(\d+) (?:la |mela )?click pannu$/i, "click $1");
}

function search(s, previous) {
  let text = s
    .trim()
    .replace(prefix, "")
    .replace(/^you tube\b/i, "youtube");
  text = text.replace(/^(?:adhula|ithula|ippo) (youtube|google) /i, "$1 ");
  if (/^google chrome\b/i.test(text)) return;
  if (/^search (youtube|google)$/i.test(text)) return "query";
  const home =
    /^(?:open |launch )?(youtube|google)(?: (?:ah |va )?(?:thora|open pannu|open panu))?[.!?]?$/i.exec(
      text,
    );
  if (home) return "https://www." + home[1].toLowerCase() + ".com/";
  const reversed = /^search (?:for )?(.+?) on (youtube|google)$/i.exec(text);
  if (reversed) text = reversed[2] + " " + reversed[1];
  if (previous && !/^(?:search )?(youtube|google)\b/i.test(text)) {
    const follow =
      /^(?:ippo )?(?:adhula |ithula |anga )?(?:search (?:for )?(.+)|(.+?) search pannu)$/i.exec(
        text,
      );
    if (follow) text = previous + " " + (follow[1] || follow[2]);
  }
  const match =
    /^(?:search )?(youtube|google)(?: la| mela| for)? (.+)$/i.exec(text);
  if (!match) return;
  if (/^(?:search|search pannu)$/i.test(match[2])) return "query";
  const query = match[2]
    // "YouTube open pannu apparam lofi music search pannu": opening the site is not part of search.
    .replace(
      /^(?:ah |va )?(?:thora|thiranthu|open pannu|open panni|open panu)(?: (?:apparam|apram|aduthu|and|then))? /i,
      "",
    )
    .replace(/^search (?:for )?/i, "")
    .replace(/ search pannu$/i, "")
    .trim();
  const yt = match[1].toLowerCase() === "youtube";
  const what = query
    .replace(/^(?:adhula|ithula|adhuku|anga) /i, "")
    .replace(
      / (?:thora|open pannu|play pannu|podu|kaatu|thedu|search pannu)$/i,
      "",
    )
    .trim();
  if (!what || what.length > 300) return "query";
  const channel = yt
    ? /^(?:open )?(.+?) (?:oda )?channel$/i.exec(what)
    : null;
  if (channel)
    return (
      "https://www.youtube.com/results?search_query=" +
      encodeURIComponent(channel[1].toWellFormed()) +
      "&sp=EgIQAg%253D%253D"
    );
  return (
    (yt
      ? "https://www.youtube.com/results?search_query="
      : "https://www.google.com/search?q=") +
    encodeURIComponent(what.toWellFormed())
  );
}

// "Notepad open pannu apparam adhula hello type pannu" → ["Notepad open pannu", "adhula hello type pannu"].
const joiner =
  /,?\s+(?:and then|adhuku apparam|adhuku apram|apparam|apram|aduthu|and|then)\s+/i;

function splitCommand(s) {
  const command = s.trim().replace(prefix, "");
  if (/^(?:type|ezhuthu|type pannu|type panu) /i.test(command)) return [command];
  // A spoken "open panni" joins the launch to the work inside the app.
  const linked =
    /^(.{1,85}?)\s+(?:open panni(?:ttu)?|thiranthu)[, ]+(?:apparam |apram |aduthu )?(.+)$/isu.exec(
      command,
    );
  if (linked && !joiner.test(linked[1]))
    return [linked[1] + " open pannu", linked[2]];
  const separated =
    /^((?:(?:open|launch|start) [^,\n]{1,75}?|[^,\n]{1,75}? (?:thora|open pannu|open panu)))(?:,\s*|\.\s+|\s+(?=adhula |ithula ))(?!(?:and |then |apparam |apram |aduthu ))(.+)$/isu.exec(
      command,
    );
  if (separated && !joiner.test(separated[1]) && !/^\s/.test(separated[2]))
    return [separated[1], separated[2]];
  const at = joiner.exec(command);
  if (!at || !at.index) return [command];
  const rest = command.slice(at.index + at[0].length).trim();
  return rest ? [command.slice(0, at.index), rest] : [command];
}

// A later command that only makes sense after the current one.
const followUp =
  /^(?:then|and then|apparam|apram|aduthu|adhuku apparam|adhuku apram) +(.+)$/i;

// Dictation uses Windows speech through PowerShell. On a Mac, voice goes to the
// bar, which turns speech into text with local Whisper or a live model.
function dictationFor(op, direct, platform = process.platform) {
  if (op !== "dictate" && (op !== "voice" || direct)) return "";
  if (platform === "win32") return "windows";
  return op === "dictate" ? "unavailable" : "";
}

module.exports = {
  translateCommand,
  search,
  splitCommand,
  followUp,
  dictationFor,
};
