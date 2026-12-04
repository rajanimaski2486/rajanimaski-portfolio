# Grounded chat with local retrieval

The application uses SDK-native tool routing with a bundled MiniLM/BM25 retriever.
Routing and answer generation retain the existing NIM/OpenAI providers. Retrieval
uses local CPU embeddings and immutable deployment files with no external API.

## Request flow

`POST /api/chat` accepts `{ "question": "..." }`.

1. Scope checks reject denied topics, use keywords and skill probes for known
   subjects, and fall back to an LLM classifier for ambiguous questions.
2. The LLM picks one or more tools: `search_projects`, `search_talks`,
   `get_resume_section`, `search_about`, or `get_contact`. Comparisons should call
   retrieval for both subjects. If routing fails, project/resume searches remain
   the fallback.
3. Local retrieval filters by the tool source types, embeds the query, and combines
   exact cosine and BM25. `get_contact` directly synthesizes a cited contact chunk.
4. Merge/dedupe by ID, rank by hybrid relevance, retain six chunks. Refuse if empty
   or best cosine is below `LOW_CONFIDENCE_THRESHOLD` (default `0.2`). The existing
   skill-probe exception allows honest answers about unlisted technologies when a
   resume/skills chunk is present.
5. Emit citations and stream a grounded answer with inline chunk IDs. Generation
   remains temperature zero with explicit instructions against invented facts.

The threshold was checked against the included small corpus. Similarity alone
cannot establish that every question is answerable; scope and grounding are still
necessary. See [RAG_PIPELINE.md](RAG_PIPELINE.md) for the embedding recipe and scores.

## SSE contract

Events remain `tools`, `trace`, `citations`, `token`, `refusal`, `done`, and `error`.
The Node.js route retains its 60-second duration setting. Invalid JSON or empty
questions return HTTP 400. Runtime failures emit `error`; weak or out-of-scope
retrieval emits the fixed refusal with no generated answer.

```bash
curl -N -X POST http://localhost:3000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"question":"How does Reveal differ from Scene Finder?"}'
```

## Development and Vercel

Use the checked-in model assets and generated index. Set `NIM_API_KEY` or
`OPENAI_API_KEY` for real routing and answers. No OpenSearch or embedding variables
are needed. Remove old confidence overrides or set the MiniLM value `0.2`.

```bash
npm run index:corpus       # after corpus changes, local CPU only
npm test                  # includes offline retrieval verification
npm run build             # validates assets, compiles, checks deployment trace
npm run test:chat          # production endpoint with a local deterministic LLM stub
npm run test:chat:bundle # repeat using only copied deployment-trace files
```

Vercel runs `npm run build`. The Next.js 14 configuration externalizes the CPU
runtime and includes the model and corpus files in the chat function. Builds
reject missing files and oversized traces. `.npmrc` disables dependency lifecycle
scripts; the CPU runtime already bundles its native binaries. No CUDA installer,
background process, persistent filesystem, GPU or model download runs on requests.
The Linux deployment must be built on Vercel; a local macOS build proves local
packaging and integration, not Linux execution or actual Vercel cold-start latency.

Feedback opens an email draft in the visitor email app. The previous feedback API
and OpenSearch persistence have been removed; the site never claims a note was sent.

## Main files

- `src/lib/rag/local-model.mjs`: pinned model, checksums and document recipe.
- `src/lib/rag/local-embeddings.mjs`: offline CPU inference and initialization cache.
- `src/lib/rag/local-engine.mjs`: validation, exact cosine and BM25.
- `src/lib/rag/local-search.mjs` / `retrieval.ts`: runtime retrieval entry points.
- `src/lib/rag/tools.ts`: tool definitions and source filters.
- `src/lib/rag/answer.ts`: scope, route, retrieve, gate, cite and generate.
- `scripts/index_corpus.mjs`: local artifact generation.
- `scripts/check_index.mjs` / `check_bundle.mjs`: build validation.
- `tests/`: engine, real offline model and corpus regression checks.
