# Local portfolio retrieval

## Goal

Remove the always-on OpenSearch domain by shipping the portfolio retrieval data
with the Next.js application. Preserve tool routing, grounded answers, citations,
refusals, and SSE streaming. Prefer retrieval that also needs no embedding API.

## Non-goals

- Change portfolio facts, project descriptions, or historical references to OpenSearch.
- Replace the agent with canned answers.
- Decommission the old OpenSearch domain; production Vercel deployment was
  subsequently explicitly requested and is in scope.
- Assume removing retrieval services removes language-model API dependencies.

## Constraints

- Current deployment is documented as Next.js 14 on Vercel, Node API routes.
- User confirmed Vercel-only deployment during implementation. Require ordinary
  Node.js Functions, bundled read-only data/model assets, CPU execution and no
  persistent server. Validate file tracing and standard-size bundle limits before
  claiming deployment readiness; do not require Large Functions beta or a paid tier.
- Corpus contains 42 chunks, 38,699 bytes, and 26,527 text characters.
- Existing query embeddings use NVIDIA NIM; routing, the scope classifier's
  fallback, and answer generation also use NIM/OpenAI APIs.
- Feedback independently uses the same OpenSearch client/domain.
- Preserve existing README and architecture edits already present in the worktree.
- The user explicitly approved the pinned runtime installation and model download.
  Lifecycle installers are disabled; existing package versions remain unchanged.
- There is no repository `.agent/PLANS.md`; use the supplied planning contract.

## Acceptance criteria

1. Retrieval succeeds with no OpenSearch configuration, credentials, client, or service.
2. For fully local retrieval, queries make no embedding requests or model downloads.
3. Corpus, index, and any embedding model assets are present in the deployed artifact.
4. All five tools preserve their source filters and citation IDs; contact stays synthetic.
5. Empty/irrelevant queries refuse; named-project, factual, paraphrased, and comparison
   queries retrieve the required evidence.
6. Grounding scores are calibrated for the selected retriever; the current 0.28
   threshold is not assumed valid after an embedding-model/scoring change.
7. Feedback has no OpenSearch dependency and does not claim to persist unsaved notes.
8. Required checks pass and a local production artifact exercises the new retrieval path.

## Approach

### Recommended semantic retrieval design

1. Use an immutable, generated local artifact containing chunk metadata and normalized
   passage vectors. Record corpus hash, embedding model identity/revision, dimension,
   normalization, and query/passage encoding settings. Fail validation on stale or
   incompatible artifacts.
2. Replace `opensearch.ts` with a server-side retrieval module. Keep shared chunk types
   separate from the storage implementation. Load data once per warm process; filter
   by source type, compute exact cosine similarity against every eligible chunk, and
   return top-k. At this size exact nearest neighbors avoid an ANN/database dependency.
   Current 1,024-d float32 vectors require 172,032 bytes; 384-d require 64,512 bytes,
   excluding metadata and serialization overhead.
3. Retain lexical matching for names, technologies, and numbers with a small local BM25
   implementation. Fuse lexical and semantic rankings using an explicit rule, retain
   semantic similarity separately for confidence, and test cross-tool merged rankings.
4. For zero external retrieval calls, bundle a compact, pinned embedding model and
   runtime, using the same model for offline passage vectors and runtime queries.
   Use the approved quantized MiniLM ONNX model and pinned runtime. Verify package/model provenance, eligible versions, asset size,
   licensing, and cold-start costs before selection. Package tokenizers and runtime
   assets too; disable remote model and WASM downloads. Check existing dependencies
   first: the current manifest has no local embedding runtime.
5. Maintain the `hybridSearch` result contract while updating imports in `tools.ts`
   and `answer.ts`. Keep the existing LLM workflow unless the user chooses to remove
   inference APIs as well.
6. Replace the OpenSearch indexing script with reproducible local artifact generation.
   Generate vectors ahead of deployment; normal builds must not need NIM/OpenSearch
   credentials. Corpus edits require regenerated artifacts and redeployment.
7. Remove OpenSearch runtime/configuration and obsolete development scripts/dependencies
   after feedback migration. Keep dependency/lockfile changes minimal and policy compliant.
8. Verify Next.js 14 packaging includes local data/model/runtime assets server-side.
   Vercel supports bundled reads, but its function filesystem is read-only except
   temporary scratch space; do not implement durable feedback in a local JSON file.

### Smaller alternatives

- **Smallest domain-removal change:** bundle vectors from the existing embedding model,
  keep NIM query embeddings, and use exact cosine plus local lexical matching. This
  removes the domain but retains an external retrieval dependency.
- **Smallest fully local retriever:** local BM25 over the bundled corpus, optionally
  TF-IDF cosine. This needs no added model/runtime dependency, but is lexical retrieval;
  it must not be described as equivalent to pretrained semantic embeddings. Evaluate
  paraphrase recall before deciding whether local semantic embeddings are necessary.

### Feedback decision

For the documented Vercel deployment, recommend replacing the stored-feedback form
with an explicit email-composer link using the existing portfolio contact address.
This removes server-side storage and keeps the action honest about delivery. If
persistent in-app feedback is required, it needs durable storage or a deployment
with a persistent disk; that changes the zero-service constraint. Do not silently
discard messages or treat process memory or `/tmp` as durable storage.

### Language-model decision

Implementation follows the accepted recommendation: remove retrieval infrastructure
and retrieval APIs while retaining the existing answer/router provider. A requirement
for zero inference APIs needs a separate local-generation/browser-inference design
and resource/quality validation. A tiny vector index alone cannot replace the LLM.

## Files / areas affected

- `src/lib/rag/opensearch.ts`, `embeddings.ts`, `config.ts`, `tools.ts`, `answer.ts`.
- New local retrieval module, shared types, artifact validation and retrieval checks.
- `corpus/corpus.json`, generated index and, if chosen, packaged embedding assets.
- `scripts/index_corpus.py`, `scripts/dev-opensearch.sh`, `scripts/requirements.txt`.
- `src/lib/feedback.ts`, feedback API, modal and relevant UI call sites.
- `package.json`, `package-lock.json`, `.env.example`, `next.config.mjs` as needed.
- README, LOCAL/RAG documentation, architecture references, evaluation instructions.

## Verification plan

- Exercise actual local search and each retrieval tool with OpenSearch/embedding env
  variables absent and outbound network denied. Verify exact citation IDs and source
  filters, not merely nonempty responses.
- Exercise the full API with a local deterministic LLM stub to prove tools, merged
  context, confidence/refusals, citations, and streaming survive the migration. This
  proves integration, not real-provider answer quality.
- Run live LLM golden evaluations separately if inference APIs remain configured;
  report separately from deterministic offline proof.
- Build with existing locked dependencies, inspect deployed file tracing/bundling,
  and serve the production artifact to prove required assets survive packaging.
  Do not build while a dev server is writing the same `.next` directory.
- Review the complete diff and search runtime imports/configuration for remaining
  OpenSearch coupling. Check intentional historical content separately.

## Test plan

- **Before:** static inspection shows retrieval requires `OPENSEARCH_URL` and an
  embedding API; feedback also requires the domain. TypeScript baseline passes.
- **Happy:** resume title/location/skills, named projects, 2000 RPS facts, talks,
  interests, contact, and comparisons produce relevant filtered chunks and citations.
  Use all 13 `eval/golden.json` cases, plus paraphrases and direct per-tool cases.
- **Sad:** blank/unrelated query, absent technology, empty source, invalid vector
  dimensions, nonfinite/zero vectors, duplicate IDs, stale corpus hash, missing model,
  and missing artifact. Preserve existing denied-topic and jailbreak behavior.
- **After/proof:** no retrieval network access; repeatable rankings; calibrated refusal
  behavior; cold/warm retrieval timing and memory; successful production-bundle smoke
  test; feedback UI accurately reflects its replacement behavior.
- Existing `eval --dry-run` uses synthetic perfect traces and cannot establish actual
  retrieval correctness. Typecheck/lint likewise do not exercise retrieval.

## Monitoring plan

- Use existing retrieval traces for selected tools, returned IDs, confidence and timings.
- Track errors, refusal rate and representative golden-query regressions after deployment.
- If a local model is chosen, measure cold initialization separately from warm retrieval.
- Re-run golden retrieval checks whenever corpus, model, fusion or thresholds change.

## Risks / open questions

- Routing and answers still require the configured inference provider. The local
  model supplies embeddings only.
- Semantic model/runtime packaging may cost more cold-start time and artifact size
  than the index itself; benchmark rather than assume a free-tier deployment fit.
- Local lexical-only retrieval may be sufficient but has unmeasured paraphrase recall.
- Feedback persistence cannot be preserved by writing inside immutable function bundles.
- Current index contains text only; deployed OpenSearch vectors were not inspected or
  exported during this review. They would need regeneration or an authorized export.
- Live provider availability and Vercel packaging are verified below; arbitrary
  answer quality and strict refusal/citation behavior are not exhaustively verified.

## Status

Implementation complete and deployed to the existing production project.
Authenticated as `rajanimaski2486`. The public alias
https://rajanimaskiportfolio.vercel.app resolves to READY deployment
`dpl_8ew3wrKPYvT6YFXQdnRQaARkUF3d` (December 4, 2026).

Removed all obsolete OPENSEARCH_* and EMBEDDING_* assignments from the local
configuration and all five obsolete hosted variables. Set confidence to 0.2 in
Production, Preview and Development. Inference credentials were preserved.

Vercel Linux/x64 build passed checksums, compilation, lint/typecheck and bundle
validation: 293 traced files, 85.4 MiB, including model/corpus/index/native CPU
binding. Deployment upload dry-run exposed a local secret file despite
.gitignore; .vercelignore now excludes local environment/settings files and
regenerated local output. Repeated dry-run asserts secrets are excluded and
model/index are included. No local secrets were uploaded.

Initial live check proved local retrieval worked but existing NVIDIA model
settings returned HTTP 410. Verified the available free endpoint
nvidia/nemotron-3.5-bolt-e4b using the existing NVIDIA key; local real-provider
checks passed routing, cited location answer, two-project comparison and general
knowledge refusal. Updated hosted NIM_MODEL and NIM_STREAM_MODEL, then rebuilt.
No provider credential, dependency or paid service was added for this repair.
The environment template now names the verified model and leaves fallback optional.

Protected deployment checks passed before promotion: cited location answer,
Reveal/Scene Finder comparison with both projects and citations, general-knowledge
refusal and final SSE done events naming the current model. Promoted the verified
deployment, then checked the public URL without authentication or bypass:

- Homepage HTTP 200.
- Location answer cites resume-location-01; public response about 4.6 seconds
  including cold local retrieval about 1.1 seconds.
- Conference answer cites talk-opensearchcon-01, confidence 0.270 (below the prior
  0.28 threshold), and completes successfully.
- Capital-of-France request returns the fixed refusal with no answer tokens.
- Malformed JSON and blank question both return HTTP 400.
- Runtime error log scan for this deployment returns zero records after checks.

Additional edge probe is NOT a passing fixed-refusal test: the nonsensical query
"Rajani asdlkj zzzxqv 987zzp" retrieves resume chunks with confidence 0.438 because
the router retains Rajani's name, and the generator says "I do not know [no chunk
ids]." It abstains but invents a citation-shaped marker instead of emitting the
fixed refusal event. The deterministic stub test deliberately strips the name
and proves only the low-confidence branch; it does not prove real-router behavior
on that input. General answerability/citation validation remains a limitation.

See docs/plans/vercel-setup.md for setup/OAuth details and reproducible commands.

Implemented:

- Pinned `@huggingface/transformers@3.8.1`, native CPU runtime, MiniLM revision
  `751bff37182d3f1213fa05d7196b954e230abad9`, and five model SHA-256 checksums.
- Bundled 23 MB quantized model and generated 42 vectors in a 168,596-byte artifact.
- Local exact cosine and BM25 with source filters, stable IDs, model/corpus
  validation, no network downloads, and reusable cold-start initialization.
- Confidence default 0.2: generic talk query cosine about 0.221 passes; the tested
  nonsense query scores below 0.2. A single similarity threshold cannot prove
  answerability; scope and generation grounding remain necessary.
- Preserved SDK tools, contact synthesis, citations, refusal and streaming contracts.
- Removed OpenSearch client/configuration, ingestion/container tooling and feedback
  persistence. The feedback modal opens a draft, never sends or claims delivery.
- Next.js 14 externalization and file tracing include the model, corpus, index and
  native CPU library. Other platform binaries are excluded. The build enforces a
  240 MB conservative ceiling without requiring Vercel Large Functions beta.
- Normal builds verify assets locally. Explicit model restoration is the only
  model download operation. Lifecycle installers remain disabled in `.npmrc`.

Evidence and reproducible commands:

- `npm install --save-exact @huggingface/transformers@3.8.1 --ignore-scripts`:
  approved pinned runtime installed without lifecycle scripts.
- `npm uninstall @opensearch-project/opensearch --ignore-scripts`: removed the
  client and four orphaned dependencies. Lockfile comparison shows no version
  changes to any existing package; new records are the runtime dependency tree.
- `npm run model:download`: downloaded the five pinned assets and verified hashes.
- `npm run index:corpus`: generated all 42 embeddings locally, without keys.
- `npm test`: 19 tests pass. Six engine tests plus real model retrieval across
  nine in-scope golden scenarios, three paraphrases, weak/empty queries, and
  missing/tampered assets. Network connections are blocked and provider variables
  removed in real-model tests. Comparison uses the existing router contract of
  two focused queries; this is not a claim about real-model tool selection.
- `npm run build`: asset checks, Next compilation, lint/typecheck and deployment
  trace validation pass. The local macOS/arm64 trace is approximately 73.1 MiB
  after excluding other platform binaries, down from 183.7 MiB.
- `npm run test:chat`: production Next endpoint passes all 13 golden scenarios,
  a weak-confidence refusal, and malformed/empty request checks. Real embeddings
  with a deterministic local LLM stub verify context, citations and SSE wiring.
- `npm run test:chat:bundle`: the same scenarios pass with the compiled API handler
  in an isolated copy containing only traced deployment files, without repository
  source or untraced dependencies. Initial local model/request took about 1.36 s;
  this is not a measurement of Vercel performance.
- `./node_modules/.bin/tsc --noEmit --incremental false` and `git diff --check` pass.
- `npm audit`: reports existing project advisories (including Next.js) and inherited
  high-severity advisories in the added runtime's sharp/image dependencies and tar
  installer dependency. This text-only adapter exposes no image decoding or archive
  extraction, and install scripts are disabled. No broad dependency upgrades were
  attempted. The dependency audit is not clean; a separate upgrade review remains.
- Diff inspection preserves the pre-existing README architecture reference and
  untracked architecture artifacts. Historical diagrams are explicitly labeled in
  README; current architecture and setup are in RAG.md and RAG_PIPELINE.md.

Vercel handoff:

1. Commit code, generated index and all model assets together (ordinary Git files).
2. Use the standard Node.js runtime and `npm run build` command on Vercel.
3. Keep a NIM/OpenAI inference key. Remove obsolete `OPENSEARCH_*` / `EMBEDDING_*`
   variables and remove old confidence overrides or set `LOW_CONFIDENCE_THRESHOLD=0.2`.
4. Production is verified below. Decommissioning any old OpenSearch domain remains
   a separate operation; no OpenSearch infrastructure was modified.

Deployment/model references checked:

- https://vercel.com/kb/guide/how-can-i-use-files-in-serverless-functions
- https://vercel.com/docs/functions/runtimes
- https://huggingface.co/docs/transformers.js/custom_usage
