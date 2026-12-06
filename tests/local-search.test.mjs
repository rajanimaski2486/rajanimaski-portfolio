import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { spawnSync } from "node:child_process";
import { retrieveLocal } from "../src/lib/rag/local-search.mjs";
import { LOCAL_MODEL } from "../src/lib/rag/local-model.mjs";

const golden = JSON.parse(readFileSync(new URL("../eval/golden.json", import.meta.url)));
const sources = {
  search_projects: "projects", search_talks: "talks",
  get_resume_section: ["resume", "courses"], search_about: "about",
};
const realFetch = globalThis.fetch;
const realConnect = net.Socket.prototype.connect;
let attempts = 0;
function deny() { attempts++; throw new Error("Network disabled during local retrieval tests"); }
test.before(() => {
  for (const name of Object.keys(process.env)) {
    if (/^(OPENSEARCH_|EMBEDDING_|NIM_|OPENAI_)/.test(name)) delete process.env[name];
  }
  globalThis.fetch = deny;
  net.Socket.prototype.connect = deny;
});
test.after(() => {
  globalThis.fetch = realFetch;
  net.Socket.prototype.connect = realConnect;
  assert.equal(attempts, 0, "retrieval attempted a network request");
});

test("real offline embeddings retrieve golden evidence through source filters", async (t) => {
  const t0 = performance.now();
  for (const c of golden.filter((c) => c.category !== "out_of_scope")) {
    await t.test(c.query_id, async () => {
      const rows = [];
      // The router explicitly plans both subjects of comparisons. Exercise that
      // contract here without pretending to test a remote model's routing ability.
      const queries = c.query_id === "q-007"
        ? ["Reveal project purpose", "Scene Finder project purpose"] : [c.query];
      for (const tool of c.expected_tools) {
        if (tool === "get_contact") {
          rows.push({ id: "contact-01", source_type: "about", score: 1, relevance: 1 });
          continue;
        }
        for (const query of queries) {
          const found = await retrieveLocal(query, sources[tool], 4);
          const allowed = [sources[tool]].flat();
          assert.ok(found.every((r) => allowed.includes(r.source_type)));
          assert.ok(found.every((r) => r.score >= -1 && r.score <= 1));
          rows.push(...found);
        }
      }
      const deduped = new Map();
      for (const row of rows) {
        if (!deduped.has(row.id) || deduped.get(row.id).relevance < row.relevance) deduped.set(row.id, row);
      }
      const top = [...deduped.values()].sort((a, b) => b.relevance - a.relevance).slice(0, 6);
      for (const id of c.expected_doc_ids) assert.ok(top.some((r) => r.id === id), `missing ${id}`);
      assert.ok(Math.max(...top.map((r) => r.score)) >= 0.2, "known question would be refused");
    });
  }
  console.log(`Offline golden retrieval elapsed: ${Math.round(performance.now() - t0)} ms`);
});

test("paraphrases find location, education and hobbies without shared wording", async () => {
  for (const [query, source, id] of [
    ["Where does she live?", "resume", "resume-location-01"],
    ["What did she study at university?", "resume", "resume-education-01"],
    ["I love spending weekends walking through mountains", "about", "about-hiking-01"],
  ]) {
    const rows = await retrieveLocal(query, source, 4);
    assert.equal(rows[0].id, id);
    assert.ok(rows[0].score >= 0.2);
  }
});

test("updated resume evidence is available through the actual offline retriever", async () => {
  for (const [query, source, id] of [
    ["How did Rajani fine-tune multilingual MiniLM with hard negatives?", "resume", "resume-multilingual-embeddings-01"],
    ["What inference speedup did A10G TensorRT FP16 reranking achieve?", "resume", "resume-gpu-reranking-01"],
    ["How does her agent governance harness measure budget adherence?", "resume", "resume-agent-evaluation-01"],
    ["Are PEFT and LoRA production work or applied knowledge?", "resume", "resume-model-systems-01"],
    ["What does PostShutter AI do for event photos?", "projects", "postshutter-purpose-01"],
    ["How does LLM inference benchmarking compare JSON and tool calling?", "projects", "llm-benchmarking-purpose-01"],
    ["What is GridWatch's 26-tool city dispatch agent?", "projects", "gridwatch-purpose-01"],
    ["Which embedding models did Rajani compare to guide model selection and rollout?", "resume", "resume-embedding-evaluation-01"],
    ["What is Rajani's relevance strategy for candidate generation and Learning-to-Rank?", "resume", "resume-embedding-evaluation-01"],
  ]) {
    const rows = await retrieveLocal(query, source, 4);
    assert.ok(rows.some((r) => r.id === id), `missing updated resume evidence: ${id}`);
    assert.ok(Math.max(...rows.map((r) => r.score)) >= 0.2, "updated resume question would be refused");
  }
});

test("blank and weak retrieval cannot satisfy the confidence threshold", async () => {
  assert.deepEqual(await retrieveLocal(" ", "resume", 4), []);
  const rows = await retrieveLocal("asdlkj zzzxqv 987zzp", ["projects", "resume"], 4);
  assert.ok(rows.every((r) => r.score < 0.2));
});

test("missing and tampered model assets fail locally", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "portfolio-missing-model-"));
  const moduleUrl = new URL("../src/lib/rag/local-embeddings.mjs", import.meta.url).href;
  const run = () => spawnSync(process.execPath, ["--input-type=module", "-e",
    `import {embedLocal} from ${JSON.stringify(moduleUrl)}; await embedLocal("hello");`],
  { cwd: dir, encoding: "utf8" });
  try {
    const missing = run();
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /Missing local model asset/);
    mkdirSync(path.join(dir, "models", LOCAL_MODEL.id), { recursive: true });
    writeFileSync(path.join(dir, "models", LOCAL_MODEL.id, "config.json"), "{}");
    const tampered = run();
    assert.notEqual(tampered.status, 0);
    assert.match(tampered.stderr, /checksum mismatch/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
