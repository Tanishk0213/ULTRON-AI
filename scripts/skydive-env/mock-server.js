// Minimal mock Wikipedia/Wikidata server for the SkyDive harness.
const http = require("node:http");
const { URL } = require("node:url");
const corpus = require("./corpus.json");

function wikipediaResponse(entry) {
  if (!entry.wikipedia) return { query: { pages: [] } };
  return {
    query: {
      pages: [
        {
          pageid: 1000 + corpus.indexOf(entry),
          title: entry.wikipedia.title,
          extract: entry.wikipedia.extract,
        },
      ],
    },
  };
}

function wikidataResponse(entry) {
  if (!entry.wikidata) return { search: [] };
  return {
    search: [
      {
        id: entry.wikidata.id,
        label: entry.wikidata.label,
        description: entry.wikidata.description,
      },
    ],
  };
}

function findEntry(query) {
  const q = (query || "").toLowerCase().trim();
  if (!q) return undefined;
  return corpus.find((e) =>
    [e.query, e.wikipedia?.title, e.wikidata?.label]
      .filter(Boolean)
      .some((s) => s.toLowerCase().includes(q)),
  );
}

function create(port = 0) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const action = url.searchParams.get("action");
    const search =
      url.searchParams.get(action === "query" ? "gsrsearch" : "search") || "";
    const entry = findEntry(search);
    let data;
    if (url.hostname === "www.wikidata.org" || action === "wbsearchentities")
      data = entry ? wikidataResponse(entry) : { search: [] };
    else data = entry ? wikipediaResponse(entry) : { query: { pages: [] } };
    const body = JSON.stringify(data);
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(body),
    });
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

module.exports = { create, corpus };
