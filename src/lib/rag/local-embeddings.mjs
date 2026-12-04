import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_MODEL, MODEL_FILES } from "./local-model.mjs";
import { normalize } from "./local-engine.mjs";

let extractor;

async function loadExtractor() {
  const root = path.join(process.cwd(), "models");
  for (const [file, expected] of Object.entries(MODEL_FILES)) {
    let data;
    try {
      data = await readFile(path.join(root, LOCAL_MODEL.id, file));
    } catch {
      throw new Error(`Missing local model asset ${file}; run npm run model:download`);
    }
    if (createHash("sha256").update(data).digest("hex") !== expected) {
      throw new Error(`Local model checksum mismatch: ${file}`);
    }
  }
  const { env, pipeline } = await import("@huggingface/transformers");
  // A request must never fetch a model, tokenizer or runtime from a CDN.
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = root + path.sep;
  env.useFSCache = false;
  env.useBrowserCache = false;
  const result = await pipeline("feature-extraction", LOCAL_MODEL.id, {
    dtype: LOCAL_MODEL.dtype,
    device: "cpu",
    local_files_only: true,
    session_options: { intraOpNumThreads: 1, interOpNumThreads: 1 },
  });
  result.tokenizer.model_max_length = LOCAL_MODEL.maxTokens;
  return result;
}

/** @param {string} text @returns {Promise<number[]>} */
export async function embedLocal(text) {
  if (typeof text !== "string" || !text.trim()) throw new Error("Cannot embed empty text");
  // Share initialization across concurrent tool calls and warm requests.
  extractor ??= loadExtractor().catch((err) => {
    extractor = undefined;
    throw err;
  });
  const pipe = await extractor;
  const result = await pipe(text, { pooling: LOCAL_MODEL.pooling, normalize: true });
  return normalize(Array.from(result.data), LOCAL_MODEL.dimension);
}
