import { createHash } from "node:crypto";
import { LOCAL_MODEL } from "./local-model.mjs";

/** @typedef {import('./types').Chunk} Chunk */
/** @typedef {import('./types').Retrieved} Retrieved */

/** @param {unknown} corpus */
export function corpusHash(corpus) {
  return createHash("sha256").update(JSON.stringify(corpus)).digest("hex");
}

/** @param {number[]} vector @param {number} dimension */
export function normalize(vector, dimension) {
  if (!Array.isArray(vector) || vector.length !== dimension ||
      vector.some((v) => typeof v !== "number" || !Number.isFinite(v))) {
    throw new Error(`Invalid local embedding: expected ${dimension} finite numbers`);
  }
  const norm = Math.hypot(...vector);
  if (!Number.isFinite(norm) || norm === 0) throw new Error("Invalid zero/nonfinite embedding norm");
  return vector.map((v) => v / norm);
}

const SOURCES = new Set(["projects", "resume", "talks", "about", "courses"]);

/** @param {Chunk[]} chunks */
export function validateCorpus(chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) throw new Error("Empty local corpus");
  const ids = new Set();
  for (const c of chunks) {
    if (!c || [c.id, c.title, c.section, c.text].some((v) => typeof v !== "string" || !v.trim()) ||
        !SOURCES.has(c.source_type) || ids.has(c.id)) {
      throw new Error("Invalid local corpus fields or duplicate chunk ID");
    }
    ids.add(c.id);
  }
}

/** @param {string} text */
function tokenize(text) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * Immutable, tiny exact index. BM25 statistics cover the entire corpus so scores
 * remain comparable when multiple source-filtered tool calls are merged.
 * @param {Chunk[]} chunks
 * @param {{schemaVersion: number, corpusHash: string, model: typeof LOCAL_MODEL,
 *   embeddings: {id: string, vector: number[]}[]}} artifact
 */
export function createIndex(chunks, artifact) {
  validateCorpus(chunks);
  if (!artifact || artifact.schemaVersion !== 1 || artifact.corpusHash !== corpusHash(chunks)) {
    throw new Error("Missing or stale local index; run npm run index:corpus");
  }
  if (JSON.stringify(artifact.model) !== JSON.stringify(LOCAL_MODEL)) {
    throw new Error("Local index/model mismatch; run npm run index:corpus");
  }
  if (!Array.isArray(artifact.embeddings) || artifact.embeddings.length !== chunks.length) {
    throw new Error("Local index does not cover the corpus");
  }
  const vectors = new Map();
  for (const row of artifact.embeddings) {
    if (vectors.has(row.id)) throw new Error("Duplicate local embedding ID");
    vectors.set(row.id, normalize(row.vector, LOCAL_MODEL.dimension));
  }
  const documentFrequency = new Map();
  const docs = chunks.map((chunk) => {
    if (!vectors.has(chunk.id)) throw new Error(`Missing local embedding: ${chunk.id}`);
    // Repeat title tokens to give short, exact project names extra lexical weight.
    const tokens = tokenize(`${chunk.title} ${chunk.title} ${chunk.text} ${(chunk.tags ?? []).join(" ")}`);
    const counts = new Map();
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
    for (const token of counts.keys()) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    return { chunk, vector: vectors.get(chunk.id), counts, length: tokens.length };
  });
  const averageLength = docs.reduce((sum, d) => sum + d.length, 0) / docs.length;

  /**
   * Semantic cosine is unchanged by lexical fusion and stays in [-1,1].
   * BM25 uses a fixed saturation, never per-tool max normalization; an unrelated
   * tool's best hit should not automatically rank as highly as a strong hit.
   * @param {string} query @param {number[]} vector
   * @param {string | string[]} sourceType @param {number} k
   * @returns {Retrieved[]}
   */
  function search(query, vector, sourceType, k) {
    if (!Number.isInteger(k) || k < 1) throw new Error("Retrieval top-k must be a positive integer");
    if (!query.trim()) return [];
    const q = normalize(vector, LOCAL_MODEL.dimension);
    const sources = new Set(Array.isArray(sourceType) ? sourceType : [sourceType]);
    const terms = [...new Set(tokenize(query))];
    return docs.filter((d) => sources.has(d.chunk.source_type)).map((d) => {
      const score = Math.max(-1, Math.min(1, q.reduce((sum, v, i) => sum + v * d.vector[i], 0)));
      let bm25 = 0;
      for (const term of terms) {
        const tf = d.counts.get(term) ?? 0;
        const df = documentFrequency.get(term) ?? 0;
        const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
        bm25 += idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.length / averageLength));
      }
      const relevance = 0.7 * Math.max(0, score) + 0.3 * bm25 / (bm25 + 4);
      return { ...d.chunk, score, relevance };
    }).sort((a, b) => b.relevance - a.relevance || a.id.localeCompare(b.id)).slice(0, k);
  }
  return { search };
}
