# Local retrieval and Vercel development

The application bundles quantized MiniLM embeddings and an exact nearest-neighbor
index. No OpenSearch, Docker or local inference daemon is required for retrieval.

```bash
npm ci                    # locked install; lifecycle scripts disabled
npm test                  # includes real local embeddings with network blocked
npm run dev               # http://localhost:3000
```

Set `NIM_API_KEY` or `OPENAI_API_KEY` in `.env.local` for real tool routing and
streamed answers. Retrieval needs neither key. Old `OPENSEARCH_*` and `EMBEDDING_*`
variables are unused. Remove old confidence overrides or use `0.2` for MiniLM.

After editing the corpus:

```bash
npm run index:corpus       # local, offline, deterministic vectors
npm test
```

To verify the production route without remote inference:

```bash
# Stop npm run dev before building: both write .next.
npm run build
npm run test:chat          # starts a temporary production server and local LLM stub
npm run test:chat:bundle # repeat using only copied deployment-trace files
```

The stub verifies application wiring, filters, confidence/refusals, citations and
SSE. It does not establish real-provider answer quality. For live evaluation, use
an existing Python environment with the evaluation requirements and run
`CHAT_URL=http://localhost:3000/api/chat python3 -m eval.run_eval --k 1` while
serving the application with a real inference provider configured.

`npm run model:download` is an explicit network operation for restoring the pinned
model assets. It checks SHA-256 before writing. Normal builds and queries do not
fetch models. Keep `models/` and `corpus/local-index.json` committed so Vercel can
build and serve the application from its deployment files.
