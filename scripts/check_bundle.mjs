import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { LOCAL_MODEL, MODEL_FILES } from "../src/lib/rag/local-model.mjs";

const root = process.cwd();
const trace = path.join(root, ".next/server/app/api/chat/route.js.nft.json");
const data = JSON.parse(await readFile(trace, "utf8"));
const files = new Set(data.files.map((f) => path.resolve(path.dirname(trace), f)));
for (const file of [...Object.keys(MODEL_FILES).map((f) => `models/${LOCAL_MODEL.id}/${f}`),
  "corpus/corpus.json", "corpus/local-index.json"]) {
  assert.ok(files.has(path.join(root, file)), `Missing deployment asset: ${file}`);
}
assert.ok([...files].some((f) => f.includes(`onnxruntime-node/bin/napi-v3/${process.platform}/${process.arch}/`) && f.endsWith(".node")),
  "Native CPU binding missing from deployment trace");
let bytes = 0;
for (const file of files) bytes += (await stat(file)).size;
// Leave margin below the standard 250 MB limit for Vercel's function wrapper.
assert.ok(bytes < 240_000_000, `Chat trace is too large: ${bytes} bytes`);
console.log(`Chat deployment trace: ${files.size} files, ${(bytes / 1024 / 1024).toFixed(1)} MiB; model, corpus, index and CPU binding included`);
console.log(`Build platform: ${process.platform}/${process.arch}; Vercel must build its own Linux artifact`);
