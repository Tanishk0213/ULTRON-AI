// Instant local desktop skills (inspired by Windows-Use & SkyDive reliability).
// Runs deterministic browser/search intents without waiting on an LLM screenshot loop.

function cleanQuery(raw) {
  return String(raw || "")
    .replace(/^\s*(?:please\s+|hey\s+ultron[,\s]+)/i, "")
    .replace(/\s+(?:on|in)\s+youtube\s*$/i, "")
    .replace(/\s+(?:nu|nu\s+sollu|pannu|podu|play\s+pannu|kudu)\s*$/i, "")
    .trim();
}

function parseQuickSkill(text) {
  if (typeof text !== "string") return null;
  const s = text.trim();
  if (!s) return null;

  // YouTube play / search (English + Tanglish)
  // Examples:
  //   "open youtube and play love songs"
  //   "play tamil love songs on youtube"
  //   "youtube la love songs play pannu"
  //   "search lofi beats on youtube"
  const ytPatterns = [
    /(?:open\s+)?youtube\s+(?:and|la|,)\s*(?:play|search|open|find|podu)\s+(.+)/i,
    /(?:play|search|find)\s+(.+?)\s+(?:on|in)\s+youtube\b/i,
    /youtube\s+(?:play|search)\s+(.+)/i,
    /youtube\s+la\s+(.+?)(?:\s+play\s+pannu|\s+podu|\s+search\s+pannu)?$/i,
  ];
  for (const re of ytPatterns) {
    const m = re.exec(s);
    if (m) {
      const query = cleanQuery(m[1]);
      if (query) {
        return {
          kind: "youtube_search",
          query,
          url:
            "https://www.youtube.com/results?search_query=" +
            encodeURIComponent(query),
          message: "Opened YouTube search for \"" + query + "\".",
        };
      }
    }
  }

  // Google search (English + Tanglish)
  // Examples:
  //   "search google for python tutorial"
  //   "google la weather chennai search pannu"
  const googlePatterns = [
    /^(?:open\s+)?google\s+(?:and|la|,)\s*(?:search|find)\s+(?:for\s+)?(.+)/i,
    /^search\s+(?:google\s+for|on\s+google\s+for?)\s+(.+)/i,
    /^google\s+search\s+(.+)/i,
    /^google\s+la\s+(.+?)(?:\s+search\s+pannu|\s+thedu)?$/i,
  ];
  for (const re of googlePatterns) {
    const m = re.exec(s);
    if (m) {
      const query = cleanQuery(m[1]);
      if (query) {
        return {
          kind: "google_search",
          query,
          url: "https://www.google.com/search?q=" + encodeURIComponent(query),
          message: "Opened Google search for \"" + query + "\".",
        };
      }
    }
  }

  return null;
}

module.exports = { parseQuickSkill };
