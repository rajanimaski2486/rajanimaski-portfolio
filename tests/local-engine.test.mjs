import test from "node:test";
import assert from "node:assert/strict";
import { corpusHash, createIndex, normalize } from "../src/lib/rag/local-engine.mjs";
import { LOCAL_MODEL } from "../src/lib/rag/local-model.mjs";

const vector = (axis) => Array.from({ length: LOCAL_MODEL.dimension }, (_, i) => Number(i === axis));
const chunks = [
  { id: "project", source_type: "projects", title: "Reveal", section: "purpose", text: "A semantic search demo serving 2000 RPS." },
  { id: "resume", source_type: "resume", title: "Career", section: "skills", text: "Software engineering and Kubernetes." },
  { id: "course", source_type: "courses", title: "Training", section: "education", text: "Machine learning courses." },
];
function artifact() {
  return {
    schemaVersion: 1, corpusHash: corpusHash(chunks), model: LOCAL_MODEL,
    embeddings: chunks.map((c, i) => ({ id: c.id, vector: vector(i) })),
  };
}

test("exact semantic search retains cosine and source filtering", () => {
  const index = createIndex(chunks, artifact());
  const result = index.search("semantic discovery", vector(0), "projects", 4);
  assert.deepEqual(result.map((r) => r.id), ["project"]);
  assert.equal(result[0].score, 1);
  assert.equal("vector" in result[0], false);
  assert.deepEqual(index.search("skills", vector(1), ["resume", "courses"], 1).map((r) => r.id), ["resume"]);
});

test("lexical evidence ranks exact facts without altering semantic confidence", () => {
  const index = createIndex(chunks, artifact());
  const results = index.search("Reveal 2000 RPS", vector(2), ["projects", "resume"], 2);
  assert.equal(results[0].id, "project");
  assert.equal(results[0].score, 0);
  assert.ok(results[0].relevance > results[1].relevance);
  assert.equal(results[0].relevance, index.search("Reveal 2000 RPS", vector(2), "projects", 2)[0].relevance);
});

test("empty queries and empty source selections return no evidence", () => {
  const index = createIndex(chunks, artifact());
  assert.deepEqual(index.search(" ", [], "projects", 4), []);
  assert.deepEqual(index.search("example", vector(0), [], 4), []);
  assert.throws(() => index.search("example", vector(0), "projects", 0), /positive integer/);
});

test("stale corpus, model mismatches and missing embeddings fail closed", () => {
  const stale = structuredClone(chunks);
  stale[0].text += " changed";
  assert.throws(() => createIndex(stale, artifact()), /stale/);
  assert.throws(() => createIndex(chunks, { ...artifact(), model: { ...LOCAL_MODEL, revision: "wrong" } }), /mismatch/);
  assert.throws(() => createIndex(chunks, { ...artifact(), embeddings: [] }), /cover/);
  const wrongId = artifact();
  wrongId.embeddings[0].id = "missing";
  assert.throws(() => createIndex(chunks, wrongId), /Missing local embedding/);
});

test("duplicate IDs and invalid vectors are rejected", () => {
  assert.throws(() => createIndex([...chunks, chunks[0]], artifact()), /duplicate/);
  const duplicate = artifact();
  duplicate.embeddings[1].id = duplicate.embeddings[0].id;
  assert.throws(() => createIndex(chunks, duplicate), /Duplicate/);
  for (const bad of [[], [NaN], [Infinity], Array(384).fill(0), [...vector(0).slice(1), NaN]]) {
    assert.throws(() => normalize(bad, 384), /Invalid/);
  }
  assert.throws(() => createIndex([], artifact()), /Empty/);
});

test("rankings are repeatable with stable tie ordering", () => {
  const index = createIndex(chunks, artifact());
  const a = index.search("unmatched", vector(100), ["projects", "resume", "courses"], 4);
  assert.deepEqual(a.map((c) => c.id), ["course", "project", "resume"]);
  assert.deepEqual(a, index.search("unmatched", vector(100), ["projects", "resume", "courses"], 4));
});
