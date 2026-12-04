# Rajani Maski — portfolio

Resume-first portfolio with an optional grounded chat + voice assistant. Dark,
calm, one-glance. The landing is the resume; the AI is a reward for the curious,
never imposed.

Live: https://rajanimaskiportfolio.vercel.app

## Stack

- **Next.js 14** App Router, TypeScript, deployed on **Vercel**.
- **Tailwind** + shadcn/ui foundations, dark design tokens (one accent `#5dcca5`).
- **RAG**: SDK-native tool routing with **bundled local retrieval**. Quantized
  MiniLM embeddings (384 dimensions), exact cosine top-k and local BM25. No
  OpenSearch domain, embedding API, Docker or vector database.
- **Answers and routing**: NVIDIA NIM primary, OpenAI optional fallback, through
  the OpenAI SDK. These inference APIs still need a configured key.
- **Voice**: browser Web Speech API (STT + TTS). Zero extra infra.

## Routes

- `/` landing (hero latent-space canvas, positioning, current work, chat invite)
- `/projects` filterable grid (active + past)
- `/talks` talks, writing, certifications strip
- `/about` running, hiking, autism advocacy
- `/api/chat` RAG endpoint with SDK-native tool routing (SSE) — see [RAG.md](RAG.md)

Chat + voice is a persistent docked pill, not a route.

## Develop

```bash
npm ci             # locked dependencies; lifecycle scripts disabled by .npmrc
npm run dev        # http://localhost:3000
npm run build      # production build (runs lint + typecheck)
```

> Do not run `npm run build` while `npm run dev` is running — both write `.next`
> and the prod build will clobber the dev server's asset manifest.

## RAG backend

Retrieval assets ship with the application in `models/` and `corpus/local-index.json`.
Normal builds verify their checksums and corpus hash without calling an embedding
service. Only answer generation and tool routing need `NIM_API_KEY` or
`OPENAI_API_KEY` (see [`.env.example`](.env.example)).

After editing `corpus/corpus.json`, regenerate and verify the index:

```bash
npm run index:corpus   # local CPU embeddings, no credentials or network
npm test              # engine + real offline retrieval tests
npm run build         # lint/typecheck + deployment asset and size checks
npm run test:chat      # production API integration with a local LLM stub
npm run test:chat:bundle # repeat using only copied deployment-trace files
```

The pinned model is `Xenova/all-MiniLM-L6-v2`, Apache-2.0, quantized to about
23 MB. The model revision and SHA-256 checksums live in
`src/lib/rag/local-model.mjs`. If assets need restoring, explicitly run
`npm run model:download`, then regenerate the index. Normal builds and queries do
not download models. Commit the model files and index alongside code.

For Vercel, keep the Node.js runtime and default `npm run build` command. CPU
binaries are supplied by the locked runtime package; `.npmrc` disables lifecycle
installers, including CUDA downloads. No persistent disk or model server is used.
Remove obsolete `OPENSEARCH_*` and `EMBEDDING_*` deployment variables. Set
`LOW_CONFIDENCE_THRESHOLD=0.2` or remove an old override to use the MiniLM default.
Vercel rebuilds its own Linux artifact; the build rejects missing assets and chat
traces above 240 MB, leaving room under the standard 250 MB function limit.

Feedback opens a draft in the visitor email app. The site stores no feedback and
only the visitor sends the draft.

Endpoint contracts and failure behavior: [RAG.md](RAG.md).
Data generation and retrieval scoring: [RAG_PIPELINE.md](RAG_PIPELINE.md).

## Architecture

[Historical architecture diagram](docs/architecture.svg) describes the previous
OpenSearch deployment. The current implementation and deployment flow is:

```mermaid
flowchart TB
  CORPUS["corpus/corpus.json · 48 chunks"] --> INDEX["Offline local MiniLM embedding"]
  MODEL["Pinned MiniLM · 384-d · quantized"] --> INDEX
  INDEX --> ARTIFACT["corpus/local-index.json"]
  CHAT["Chat + browser voice"] --> API["Vercel Node.js Function · /api/chat"]
  API --> ROUTE["Scope check + SDK tool routing"]
  ROUTE --> SEARCH["Local BM25 + exact cosine top-k"]
  MODEL --> SEARCH
  ARTIFACT --> SEARCH
  SEARCH --> GATE["Confidence gate + citations"]
  GATE --> GEN["NIM/OpenAI grounded generation"]
  GEN --> SSE["SSE answer stream"]
  SSE --> CHAT
```

Model assets, corpus and vectors are read-only deployment files. A warm function
reuses its in-memory index and embedding model; a cold function recreates them.
Voice enters the same chat endpoint. Historical diagrams remain in `docs/`.

## Content

Site copy and project data live in `src/lib/content.ts`. Items marked `TODO`
(GitHub/LinkedIn handles, project links, one-liners) are placeholders to confirm.
The resume download is `public/Rajani_Maski_AI_Search_Retrieval_Resume.pdf`, linked
from `site.resume`. When updating it, sync resume-backed facts in
`corpus/corpus.json` and run `npm run index:corpus` before building. The previous
AI Solutions Architect PDF URL redirects to this document.

## Writing style

No apostrophe-contractions and no dashes in user-facing prose. One accent color,
used only where it means something. Two font weights site-wide (400 / 500).
