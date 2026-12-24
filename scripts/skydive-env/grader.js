// SkyDive grader: scores a research() result against the rubric.
const rubric = require("./rubric.json");

function grade(result, corpusEntry = null) {
  const scores = {};
  const details = [];
  const fail = (id, msg) => {
    scores[id] = false;
    details.push(`${id}: ${msg}`);
  };
  const pass = (id) => {
    scores[id] = true;
  };

  if (!result || typeof result !== "object") {
    for (const id of Object.keys(rubric.criteria)) fail(id, "missing result");
    return { ok: false, scores, details, total: 0 };
  }

  const { status, items = [], answer = "", meta = {} } = result;

  // S1 shape
  pass("S1");
  for (const key of ["status", "items", "answer", "meta"])
    if (!(key in result)) fail("S1", `missing ${key}`);

  // S8 non-empty answer
  if (typeof answer === "string" && answer.trim().length > 0) pass("S8");
  else fail("S8", "answer is empty");

  // S2 at least one citation (only when sources exist)
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((m) =>
    parseInt(m[1], 10),
  );
  if (items.length === 0) pass("S2");
  else if (cited.length > 0) pass("S2");
  else fail("S2", "no inline citations");

  // S3 valid indices, S5 no out-of-range
  const bad = cited.filter((n) => !Number.isSafeInteger(n) || n < 1 || n > items.length);
  if (bad.length === 0) {
    pass("S3");
    pass("S5");
  } else {
    fail("S3", `invalid indices: ${bad.join(", ")}`);
    fail("S5", `out-of-range citations`);
  }

  // S4 first citation is [1] and overlaps first source body
  const firstSentence = answer.split(/[.!?]/).map((s) => s.trim())[0] || "";
  if (items.length === 0) {
    pass("S4");
  } else if (cited[0] === 1) {
    const top = items[0]?.body || "";
    const overlap =
      top &&
      firstSentence &&
      top
        .toLowerCase()
        .split(/[.!?]/)
        .some((s) => {
          const t = s.trim().toLowerCase();
          return t.length > 8 && firstSentence.toLowerCase().includes(t);
        });
    if (overlap) pass("S4");
    else fail("S4", "first sentence does not overlap the top source body");
  } else {
    fail("S4", `first citation is [${cited[0]}], expected [1]`);
  }

  // S6 meta.sources
  if (meta.sources === items.length) pass("S6");
  else fail("S6", `meta.sources=${meta.sources}, items.length=${items.length}`);

  // S7 meta.cited
  const distinct = new Set(cited.filter((n) => n >= 1 && n <= items.length)).size;
  if (items.length === 0 && meta.cited === 0) pass("S7");
  else if (meta.cited === distinct) pass("S7");
  else fail("S7", `meta.cited=${meta.cited}, distinct cited=${distinct}`);

  // S9 source order preserved (compare to corpus if provided)
  if (corpusEntry && corpusEntry.wikipedia && corpusEntry.wikidata) {
    const expectedTitles = [
      corpusEntry.wikipedia.title,
      corpusEntry.wikidata.label,
    ];
    const actualTitles = items.map((i) => i.title);
    if (JSON.stringify(actualTitles) === JSON.stringify(expectedTitles))
      pass("S9");
    else fail("S9", `source order changed: ${actualTitles.join(", ")}`);
  } else {
    pass("S9");
  }

  // S10 no internal sentence duplication
  const sentences = answer
    .split(/[.!?]/)
    .map((s) => s.replace(/\[\d+\]/g, "").trim().toLowerCase())
    .filter((s) => s.length > 8);
  const dupes = sentences.filter(
    (s, i) => sentences.indexOf(s) !== i,
  );
  if (dupes.length === 0) pass("S10");
  else fail("S10", `repeated sentence: ${dupes[0]}`);

  const total = Object.values(scores).filter(Boolean).length;
  const ok = total === Object.keys(rubric.criteria).length;
  return { ok, scores, details, total };
}

module.exports = { grade, rubric };
