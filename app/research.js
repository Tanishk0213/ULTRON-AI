const { createHash, randomUUID } = require("node:crypto");
const { open, writeFile } = require("node:fs/promises");
const path = require("node:path");
const plain = (s, n = 700) =>
  typeof s === "string"
    ? s
        .replace(/[\p{Cc}\p{Cf}\s]+/gu, " ")
        .trim()
        .slice(0, n)
    : "";
async function read(source, query, signal, request) {
  const wiki = source === "Wikipedia";
  const host = wiki ? "en.wikipedia.org" : "www.wikidata.org";
  const url = new URL("https://" + host + "/w/api.php");
  url.search = new URLSearchParams({
    format: "json",
    formatversion: "2",
    ...(wiki
      ? {
          action: "query",
          generator: "search",
          gsrnamespace: "0",
          gsrsearch: query,
          gsrlimit: "3",
          prop: "extracts",
          exlimit: "3",
          exintro: "1",
          explaintext: "1",
          exsentences: "3",
        }
      : {
          action: "wbsearchentities",
          language: "en",
          uselang: "en",
          search: query,
          limit: "3",
        }),
  }).toString();
  const res = await request(url, {
    signal,
    redirect: "error",
    credentials: "omit",
    headers: {
      "User-Agent": "ULTRON-Desktop/0.9 (https://github.com/Tanishk0213/ULTRON-AI)",
    },
  });
  if (!res.ok) throw Error("Source unavailable");
  let bytes = 0;
  const chunks = [];
  for await (const chunk of res.body) {
    signal.throwIfAborted();
    bytes += chunk.length;
    if (bytes > 512000) throw Error("Response too large");
    chunks.push(chunk);
  }
  const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const list = wiki ? data.query?.pages : data.search;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 3).flatMap((item) => {
    const id = wiki ? item.pageid : item.id;
    if (wiki ? !Number.isSafeInteger(id) || id <= 0 : !/^Q\d+$/.test(id))
      return [];
    const title = plain(wiki ? item.title : item.label, 100),
      body = plain(wiki ? item.extract : item.description);
    if (!title || !body) return [];
    return [
      {
        source,
        title,
        body,
        url: "https://" + host + (wiki ? "/?curid=" : "/wiki/") + id,
      },
    ];
  });
}

function sentences(text) {
  return text
    .replace(/([.!?])(\s+)(?=[A-Z])/g, "$1\n")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 10);
}

function synthesize(items) {
  const ranked = items.slice();
  const used = [];
  const parts = [];
  const seen = new Set();
  for (let i = 0; i < ranked.length && used.length < 5; i++) {
    const item = ranked[i];
    const candidates = sentences(item.body);
    const pick =
      candidates.find((s) => !seen.has(s.toLowerCase())) || item.body;
    if (!pick) continue;
    const key = pick.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    used.push(i);
    parts.push(pick + " [" + used.length + "]");
  }
  const answer = parts.join(" ") || "No sources returned useful excerpts.";
  return { answer, citations: used };
}

function normalize(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function scoreItem(item, queryNorm, queryTerms) {
  const titleNorm = normalize(item.title);
  const titleTerms = titleNorm.split(" ").filter(Boolean);
  const bodyNorm = normalize(item.body);
  let score = 0;
  if (titleNorm === queryNorm) score += 100;
  for (const term of queryTerms) {
    if (titleTerms.includes(term)) score += 20;
    else if (titleNorm.includes(term)) score += 8;
    if (bodyNorm.includes(term)) score += 2;
  }
  // A shorter title that carries the same terms is the better answer:
  // "Mars" beats "2001 Mars Odyssey" and "Life on Mars".
  return score - titleTerms.length * 2;
}

// SkyDive keeps the best page per source: the answer leads with the top
// source and each later citation adds one more source, never more noise.
function rank(items, query) {
  const queryNorm = normalize(query);
  const queryTerms = queryNorm.split(" ").filter(Boolean);
  const bySource = new Map();
  for (const item of items) {
    if (!bySource.has(item.source)) bySource.set(item.source, []);
    bySource.get(item.source).push(item);
  }
  const ranked = [];
  for (const source of ["Wikipedia", "Wikidata"]) {
    const group = bySource.get(source) || [];
    group.sort(
      (a, b) =>
        scoreItem(b, queryNorm, queryTerms) -
        scoreItem(a, queryNorm, queryTerms),
    );
    if (group[0]) ranked.push(group[0]);
  }
  return ranked;
}

async function research(query, signal, request = fetch, onProgress = () => {}) {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(14000)]);
  const responses = await Promise.allSettled(
    ["Wikipedia", "Wikidata"].map((source) =>
      read(source, query, bounded, request).finally(() => {
        if (!signal.aborted) onProgress();
      }),
    ),
  );
  signal.throwIfAborted();
  const items = rank(
    responses.flatMap((r) => (r.status === "fulfilled" ? r.value : [])),
    query,
  );
  const count = new Set(items.map((item) => item.source)).size;
  const status = ["unavailable", "partial", "ready"][count];
  const { answer, citations } = synthesize(items);
  return {
    items,
    status,
    answer,
    meta: { sources: items.length, cited: citations.length, query },
  };
}

const html = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function citationsHtml(answer) {
  return answer.replace(/\[(\d+)\]/g, '<sup>[$1]</sup>');
}

function report(job, slides) {
  const synthesized =
    job.answer && job.answer !== "No sources returned useful excerpts."
      ? '<section style="margin:2em 0"><h2>Synthesized answer</h2><p>' +
        citationsHtml(html(job.answer)) +
        "</p></section>"
      : "";
  return (
    '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>' +
    html(job.text) +
    "</title><style>body{max-width:52rem;margin:auto;padding:5vw;font:18px/1.6 system-ui;color:#172a3e}h1,h2{line-height:1.15}h1{font-size:2.5em}small,a{color:#166758}article{border-top:1px solid #cededb;padding:2em 0;break-inside:avoid}sup{color:#166758;font-weight:600}</style>" +
    (slides
      ? "<style>html{scroll-snap-type:y proximity}article,header{min-height:85vh;scroll-snap-align:start;break-after:page;display:grid;align-content:center;font-size:clamp(18px,2vw,30px)}</style>"
      : "") +
    '<header><small>ULTRON &nbsp; / &nbsp; RESEARCH &nbsp; · &nbsp; ' +
    new Date(job.finished).toISOString().slice(0, 10) +
    "</small><h1>" +
    html(job.text) +
    "</h1><p>" +
    (job.status === "partial" ? "One source returned results. " : "") +
    "Review the original pages before sharing.</p></header>" +
    synthesized +
    job.items
      .map(
        (r, i) =>
          "<article><small>[" +
          (i + 1) +
          "] &nbsp; / &nbsp; " +
          html(r.source) +
          "</small><h2>" +
          html(r.title) +
          "</h2><p>" +
          html(r.body) +
          '</p><a href="' +
          html(r.url) +
          '">View original and contributors</a> · ' +
          (r.source === "Wikipedia"
            ? '<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>'
            : "CC0") +
          "</article>",
      )
      .join("")
  );
}

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function save(directory, content, kind) {
  const name =
    "Ultron-" +
    kind +
    "-" +
    randomUUID().slice(0, 8) +
    (kind === "draft" ? ".eml" : ".html");
  const bytes = Buffer.from(content, "utf8");
  await writeFile(path.join(directory, name), bytes, {
    flag: "wx",
    mode: 0o600,
  });
  return { name, digest: hash(bytes), size: bytes.length };
}
const encode = (bytes) =>
  Buffer.from(bytes)
    .toString("base64")
    .match(/.{1,76}/g)
    .join("\r\n");
async function draft(directory, job, to) {
  if (
    typeof to !== "string" ||
    !/^[\w.+-]{1,64}@[a-z0-9.-]{1,160}\.[a-z]{2,24}$/i.test(to) ||
    /[\r\n]/.test(to)
  )
    throw Error("Enter one recipient address.");
  const file = job.document;
  if (!file || !/^Ultron-(?:report|slides)-[0-9a-f]{8}\.html$/.test(file.name))
    throw Error("Save a report or slides first.");
  let bytes;
  try {
    const handle = await open(path.join(directory, file.name), "r");
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.size !== file.size || info.size > 256000)
        throw Error();
      bytes = Buffer.alloc(file.size);
      await handle.read(bytes, 0, bytes.length, 0);
      if (hash(bytes) !== file.digest) throw Error();
    } finally {
      await handle.close();
    }
  } catch {
    throw Error(
      "This file changed or disappeared. Save a fresh report before attaching it.",
    );
  }
  const boundary = "ultron_" + randomUUID();
  const mail = [
    "X-Unsent: 1",
    "To: " + to,
    "Subject: ULTRON research report",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="' + boundary + '"',
    "",
    "--" + boundary,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    encode(
      (job.answer ? job.answer + "\n\n" : "") +
        "Here are the research notes for " +
        job.text +
        ". Please review the linked sources in the attachment.",
    ),
    "--" + boundary,
    'Content-Type: text/html; name="' + file.name + '"',
    'Content-Disposition: attachment; filename="' + file.name + '"',
    "Content-Transfer-Encoding: base64",
    "",
    encode(bytes),
    "--" + boundary + "--",
    "",
  ].join("\r\n");
  return save(directory, mail, "draft");
}
module.exports = { research, report, save, draft, synthesize };
