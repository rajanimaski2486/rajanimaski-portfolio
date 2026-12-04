import { readFileSync } from "node:fs";
import path from "node:path";
import { createIndex } from "./local-engine.mjs";
import { embedLocal } from "./local-embeddings.mjs";

let index;

/**
 * Used by the application and offline retrieval checks. All state is immutable
 * and may be recreated on a Vercel cold start; no runtime disk writes.
 * @param {string} query @param {string | string[]} sourceType @param {number} k
 * @returns {Promise<import('./types').Retrieved[]>}
 */
export async function retrieveLocal(query, sourceType, k) {
  if (!Number.isInteger(k) || k < 1) throw new Error("Retrieval top-k must be a positive integer");
  if (!query.trim()) return [];
  if (!index) {
    const root = path.join(process.cwd(), "corpus");
    const corpus = JSON.parse(readFileSync(path.join(root, "corpus.json"), "utf8"));
    let artifact;
    try {
      artifact = JSON.parse(readFileSync(path.join(root, "local-index.json"), "utf8"));
    } catch {
      throw new Error("Missing or invalid local index; run npm run index:corpus");
    }
    index = createIndex(corpus, artifact);
  }
  return index.search(query, await embedLocal(query), sourceType, k);
}
