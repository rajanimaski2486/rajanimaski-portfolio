# Local retrieval pipeline

The index is immutable application data. There is no retrieval service or database.
The current corpus has 42 hand-authored chunks and five source types: `projects`,
`resume`, `talks`, `about` and `courses`. IDs are stable citation keys.

## Index generation

1. Edit `corpus/corpus.json` without changing IDs unnecessarily.
2. Run `npm run index:corpus`. It validates the corpus and uses the local quantized
   `Xenova/all-MiniLM-L6-v2` model to embed each chunk.
3. Input includes its source category, title, section, tags and body. Mean pooling,
   normalization and a 256-token limit are identical for generation and queries.
4. Commit `corpus/local-index.json` alongside the corpus. The artifact records its
   schema, corpus SHA-256, model revision, formatting recipe, dimension and vectors.

The model emits 384-dimensional vectors. Exact search scans at most 42 vectors,
so an approximate nearest-neighbor graph or native database is unnecessary.
Model assets are about 23 MB and float32 vectors would occupy about 63 KiB;
JSON serialization adds overhead. Checksums are pinned in `local-model.mjs`.

## Query execution

1. The existing scope guardrail and LLM router choose tools.
2. Each retrieval tool passes its query and source filters to `retrieveLocal`.
3. A warm function reuses the index and CPU embedding model. Cold starts validate
   corpus/model compatibility and model file checksums. There are no disk writes,
   downloads or API keys in this path.
4. Eligible chunks receive exact cosine similarity and BM25 lexical scores. BM25
   statistics use the whole corpus; titles get extra lexical weight.
5. Ranking uses `0.7 * max(0, cosine) + 0.3 * BM25 / (BM25 + 4)`. There is no
   per-tool max normalization, so merging tools does not promote a weak tool's
   best hit to a perfect score. Ties use the stable chunk ID.
6. Return four chunks per call by default, merge/dedupe across tools, retain six.
   The confidence gate uses raw semantic cosine, independently of ranking.
7. The LLM receives only those chunks and streams a cited answer.

Comparison questions retain the existing router contract: retrieve both subjects
with separate focused queries. Contact remains a synthetic chunk from site data.

## Reproducibility and failure behavior

`npm run build` validates model checksums and corpus/index compatibility before
Next.js compilation. It checks the final chat file trace for model assets, both
corpus files, native CPU binding and a conservative 240 MB size ceiling.
Missing or stale assets fail explicitly; no remote retriever silently takes over.

`npm test` blocks network connections, removes provider configuration, exercises
real embeddings against the golden in-scope cases, checks paraphrases and source
filters, and rejects missing/tampered assets and malformed vectors.
The confidence default is 0.2, calibrated on this small corpus. It is an evidence
heuristic; unsupported questions still depend on the scope and grounded-answer
checks. Changes to corpus, model or scoring require re-evaluation.

The standard Vercel Node.js Function reads packaged files. All initialization state
is disposable. No runtime persistence, GPU, Docker or model server is required.
