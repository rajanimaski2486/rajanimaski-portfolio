import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createIndex } from "../src/lib/rag/local-engine.mjs";
import { LOCAL_MODEL, MODEL_FILES } from "../src/lib/rag/local-model.mjs";

const corpus = JSON.parse(await readFile(new URL("../corpus/corpus.json", import.meta.url), "utf8"));
const artifact = JSON.parse(await readFile(new URL("../corpus/local-index.json", import.meta.url), "utf8"));
createIndex(corpus, artifact);
for (const [file, expected] of Object.entries(MODEL_FILES)) {
  const bytes = await readFile(new URL(`../models/${LOCAL_MODEL.id}/${file}`, import.meta.url));
  if (createHash("sha256").update(bytes).digest("hex") !== expected) throw new Error(`Model checksum mismatch: ${file}`);
}
console.log(`Verified local index (${corpus.length} chunks) and all pinned model checksums`);
