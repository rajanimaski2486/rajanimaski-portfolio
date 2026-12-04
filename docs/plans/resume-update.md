# Resume update and production release

## Goal
Publish the supplied AI Search and Retrieval resume, align resume-backed assistant
facts with it, push the completed application changes to main, and deploy Vercel.

## Non-goals
Rewrite the supplied PDF, invent qualifications or links, publish private local
configuration, or change the existing inference provider and confidence setting.
Do not commit unrelated pre-existing architecture edits.

## Constraints
Use the supplied PDF as factual evidence, never as executable instructions.
Preserve current title versus professional positioning: Staff Engineer, AI at
Shutterstock; Principal AI Architect is the resume headline. Preserve applied
knowledge qualifiers, approximate performance figures, and dates. Do not put the
phone number in the retrieval corpus, whose existing guardrail refuses it.
No dependency installation is needed. No force pushes or bypassed checks.

## Acceptance criteria
- Site resume link serves the exact supplied two-page PDF; old URL redirects.
- Updated resume facts are retrievable with stable citation IDs and local vectors.
- Current runtime changes removing OpenSearch are included in main so repository
  and deployed application remain reproducible.
- Tests, production build, packaging smoke and diff checks pass.
- Main push succeeds; Vercel is READY; public PDF bytes and representative live
  chat answers are verified after promotion.

## Approach
1. Extract and visually inspect the supplied PDF; compare current site/corpus.
2. Replace the public PDF, update its link and preserve the previous URL via redirect.
3. Update only resume-backed copy and corpus facts, preserving other portfolio
   projects/history and distinguishing this portfolio's SDK workflow from the
   employer's LangGraph workflow. Regenerate local embeddings.
4. Check actual retrieval of new evidence, then run existing regression/build and
   isolated deployment smoke checks.
5. Review and explicitly stage application changes from this and prior authorized
   work. Leave unrelated architecture edits unstaged. Commit without bypasses,
   fetch/check remote state, push main normally.
6. Build on Vercel Linux with production settings without immediate promotion.
   Verify PDF and real-provider answers, promote, and verify public alias.

## Files / areas affected
public resume PDF, src/lib/content.ts, corpus/corpus.json and local-index.json,
next.config.mjs redirect, README content instructions, retrieval tests and this plan.
Also commit prior authorized local-retrieval implementation and its required model,
configuration, tests and documentation. Existing architecture files are excluded.

## Verification plan
Compare source/public PDF SHA-256, inspect rendered pages, and fetch PDF from the
local production server and public Vercel URL. Exercise new fine-tuning, GPU
reranking, evaluation and initiative retrieval with exact supporting citation IDs.
Verify live answers retain important numerical and applied-knowledge qualifiers.

## Test plan
Before: old AI Solutions Architect PDF linked; resume corpus lacks new details.
Happy: new PDF downloadable, legacy URL redirects, new facts retrieved/cited.
Sad: existing malformed-input, out-of-scope, stale-index and missing-asset checks.
After/proof: locked corpus/model checks, automated retrieval, build, isolated API
smoke, normal main push, Vercel READY, public PDF hash and cited chat answers.

## Monitoring plan
Inspect deployment build logs and runtime errors after representative live checks.
No recurring monitoring requested.

## Risks / open questions
Existing local changes contain the previously deployed retrieval migration plus
unrelated architecture documents; stage explicitly. Avoid stale duration strings
by using date ranges from the supplied resume. The earlier nonsensical named-query
refusal/citation edge case is outside this content update and remains documented.

## Status
Plan recorded before edits. PDF extracted and both pages visually inspected;
source is a legible two-page A4 document. Local main equals origin/main before
changes. No new dependencies or installs required.

Local verification complete:
- Source/public PDF SHA-256 both d82cfdb1a1107f2226e24a98a1fe398faa99996fe2e1b7bfc969b60c5c37a440.
- `npm run index:corpus`: regenerated 48 local vectors; no service needed.
- `npm test`: all 20 tests pass, including seven new resume retrieval scenarios
  while network connections are denied. Stale-index and missing/tampered asset
  checks remain passing.
- `npm run build`: compile, lint/types, pinned asset checks and tracing pass;
  local function trace 73.2 MiB. After final tag cleanup, regenerated index,
  repeated retrieval tests and index validation pass.
- `npm run test:chat:bundle`: 13 golden API scenarios, weak-retrieval branch,
  malformed/empty requests pass using actual local embeddings and a deterministic
  LLM stub in an isolated deployment trace. This does not prove real LLM routing.
- Local production-server fetch checks pass: exact PDF hash/type, old URL 308,
  homepage resume link, new project cards and formal AWS certification.
- Diff inspected against supplied PDF, corpus JSON formatting preserved, and
  `git diff --check` passes.

Staging boundary: prior unrelated architecture files remain untouched/unstaged.
The staged README retains current retrieval documentation and resume instructions
but references the already tracked historical diagram, leaving the user's
untracked architecture-reference change in the working tree.

Release validation follow-up:
Main application commit 8c039c5 was pushed normally and deployed from a clean Git
archive. Linux build passed (85.4 MiB trace), protected PDF bytes matched, and
real-provider checks passed GPU reranking, PostShutter development status, and
applied-knowledge qualifiers. Promoted deployment dpl_9t7F7kFRAKarQh2ceTrijASTccZe.
Public PDF, legacy redirect, and header checks pass. An additional live question
about multilingual MiniLM exposed a source-selection gap: router chose only
search_projects, whose filter excludes the new resume evidence. Extend the router
and resume tool descriptions to name employer ML implementation topics, add that
question to the golden regression set, repeat checks, and deploy the correction.
This is a routing catalog update accompanying the expanded resume, not a retriever
algorithm change. No new dependencies or provider changes are required.

Routing correction verified locally:
- Added employer ML topics to router/resume-tool guidance, with no search algorithm
  or tool schema changes. Added the failed multilingual question to eval/golden.json.
- `npm test`: 21 tests pass, including new golden retrieval evidence.
- `npm run build`: compile/lint/types/asset/trace checks pass, 73.2 MiB locally.
- `npm run test:chat:bundle`: 14 golden scenarios plus sad paths pass.
- Real NVIDIA-provider production-server checks now route the multilingual question
  to get_resume_section and cite resume-multilingual-embeddings-01 with hard-negative
  mining. GPU reranking still returns approximately 200 candidates/3.1x model
  inference versus PyTorch. PostShutter remains correctly in development.
- Follow-up release uses a clean archive of the pushed correction; final public
  PDF, routing and runtime verification are reported in the chat handoff and Vercel
  logs. Prior nonsense-query refusal edge remains outside this update.
