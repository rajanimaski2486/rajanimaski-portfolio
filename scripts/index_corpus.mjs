import { readFile, rename, writeFile } from "node:fs/promises";
import { embedLocal } from "../src/lib/rag/local-embeddings.mjs";
import { corpusHash, createIndex, validateCorpus } from "../src/lib/rag/local-engine.mjs";
import { LOCAL_MODEL, documentText } from "../src/lib/rag/local-model.mjs";

const source = new URL("../corpus/corpus.json", import.meta.url);
const target = new URL("../corpus/local-index.json", import.meta.url);
const chunks = JSON.parse(await readFile(source, "utf8"));
validateCorpus(chunks);
const embeddings = [];
for (const chunk of chunks) {
  const vector = await embedLocal(documentText(chunk));
  embeddings.push({ id: chunk.id, vector: vector.map((v) => Number(v.toFixed(7))) });
}
const artifact = { schemaVersion: 1, corpusHash: corpusHash(chunks), model: LOCAL_MODEL, embeddings };
createIndex(chunks, artifact);
const tmp = new URL(`${target.href}.tmp`);
await writeFile(tmp, JSON.stringify(artifact) + "\n");
await rename(tmp, target);
console.log(`Indexed ${chunks.length} chunks locally (${LOCAL_MODEL.dimension} dimensions)`);
