import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LOCAL_MODEL, MODEL_FILES } from "../src/lib/rag/local-model.mjs";

const root = fileURLToPath(new URL("../models/", import.meta.url));
for (const [file, expected] of Object.entries(MODEL_FILES)) {
  const target = path.join(root, LOCAL_MODEL.id, file);
  const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const existing = await readFile(target).catch((err) => {
    if (err.code !== "ENOENT") throw err;
  });
  if (existing && hash(existing) === expected) {
    console.log(`Verified ${file}`);
    continue;
  }
  const url = `https://huggingface.co/${LOCAL_MODEL.id}/resolve/${LOCAL_MODEL.revision}/${file}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`Model download failed: ${file} (${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (hash(bytes) !== expected) throw new Error(`Model download checksum mismatch: ${file}`);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(`${target}.tmp`, bytes);
  await rename(`${target}.tmp`, target);
  console.log(`Downloaded and verified ${file}: ${bytes.length} bytes`);
}
