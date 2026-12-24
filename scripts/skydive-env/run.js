#!/usr/bin/env node
// SkyDive conformance harness for ULTRON's research pipeline.
// Usage:
//   node scripts/skydive-env/run.js           # mock mode
//   node scripts/skydive-env/run.js --live    # real Wikipedia/Wikidata
//   node scripts/skydive-env/run.js --mock    # explicit mock mode

const { research } = require("../../app/research");
const { grade } = require("./grader");
const { create } = require("./mock-server");
const corpus = require("./corpus.json");

const args = process.argv.slice(2);
const live = args.includes("--live");
const mock = !live;

function requestFor(baseUrl) {
  return async (url, init) => {
    const target = new URL(url);
    if (!live) {
      const rewritten = new URL(baseUrl);
      target.hostname = rewritten.hostname;
      target.port = rewritten.port;
      target.protocol = rewritten.protocol;
    }
    return fetch(target, init);
  };
}

async function run() {
  let server = null;
  let baseUrl = "";
  if (mock) {
    const created = await create();
    server = created.server;
    baseUrl = created.url;
    console.log(`Mock server listening at ${baseUrl}`);
  }

  const request = requestFor(baseUrl);
  const rows = [];
  let failed = 0;

  for (const entry of corpus) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const result = await research(entry.query, controller.signal, request);
      const scored = grade(result, entry);
      rows.push({
        id: entry.id,
        query: entry.query,
        status: result.status,
        total: scored.total,
        ok: scored.ok,
        details: scored.details,
        answer: result.answer,
      });
      if (!scored.ok) failed++;
    } catch (err) {
      rows.push({
        id: entry.id,
        query: entry.query,
        status: "error",
        total: 0,
        ok: false,
        details: [err.message],
        answer: "",
      });
      failed++;
    } finally {
      clearTimeout(timeout);
    }
  }

  if (server) server.close();

  console.log("\nSkyDive conformance report");
  console.log("==========================");
  for (const row of rows) {
    const mark = row.ok ? "PASS" : "FAIL";
    console.log(`\n[${mark}] ${row.id}: ${row.query}`);
    console.log(`  status: ${row.status} | score: ${row.total}/10`);
    if (row.answer) console.log(`  answer: ${row.answer}`);
    for (const d of row.details) console.log(`  - ${d}`);
  }
  console.log("\n==========================");
  console.log(`${rows.length - failed}/${rows.length} cases passed`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
