# Evaluation report

## Goal
Run the real assistant evaluation and display its report on the public evaluation page.

## Non-goals
Improve scores, change the dataset or assistant, upgrade dependencies, or modify unrelated architecture work.

## Constraints
Use existing configured inference services and installed dependencies. Preserve failures and label any skipped judge checks. Do not bypass checks or expose secrets. Keep report available in deployment rather than ignored local output.

## Acceptance criteria
- All 14 golden questions run four times against the real deployed chat endpoint.
- Report records actual metrics, model, timestamp and per-case results.
- Evaluation page includes that report in its build and displays the results.
- A local production build and deployed page verification confirm results replace the missing-report state.

## Approach
1. Inspect current harness, page loading, ignore rules and existing deployment workflow.
2. Verify live API and judge access using existing credentials without installing dependencies.
3. Run k=4 evaluation, inspect trace completeness and independently recompute report totals.
4. Track and bundle generated report; make minimal harness corrections if needed for reliable judge execution.
5. Build, inspect rendered report, deploy to existing project and verify public results.

## Files / areas affected
`eval/report.json`, `.gitignore`, `src/app/evaluation/page.tsx`, potentially `eval/judge.py` and focused evaluation tests/docs.

## Verification plan
Exercise real `/api/chat` through all 56 evaluations. Recompute metrics from stored traces. Serve/build the evaluation route and verify model, percentages, dataset size and date. Verify the public route after deployment.

## Test plan
- Before: report exists locally but `eval/report.json` is ignored; deployed page reports harness not run.
- Happy: complete 56 live runs, valid judge results and rendered report.
- Sad: retain actual failing cases; verify skipped judge or malformed judge responses cannot be mistaken for successful checks if harness changes are required.
- After/proof: report totals match saved traces, build and targeted checks pass, public HTML contains report rather than empty state.

## Monitoring plan
Retain local raw traces for diagnosis. Re-run on assistant, corpus, model or dataset changes. Check deployment logs if report rendering or API execution fails.

## Risks / open questions
Python requests is installed but Python OpenAI SDK is absent; use an existing environment if available or the already-installed HTTP client. Live API failures or judge availability may require explicit report limitations. Existing report is stale (July model); it is not evidence of current behavior.

## Status
Complete. Live evaluation, report packaging, builds and public deployment verified; see completion evidence below.

## Completion evidence

Completed and published December 5, 2026 (UTC report timestamp
`20261205T051705Z`; client timezone date December 5). The current golden dataset
contains **14** questions, including the newer q-002b case; the previous README
and local report counts were stale. Ran four repetitions each, **56 live runs**.

Results: pass@1 and pass@4 both **0.9286** (13/14 questions). Tool correctness,
answer constraints, faithfulness, answer quality and step efficiency score 1.0;
retrieval grounding scores 0.9286. Both judge metrics cover all 56 runs (out-of-scope
refusals are scored by the existing deterministic rule). The independent NVIDIA
judge is `nvidia/nemotron-3.5-lightning-30b-a3b`; the evaluated agent is
`nvidia/nemotron-3.5-bolt-e4b`.

q-007 (Reveal versus Scene Finder) fails retrieval grounding in all four runs.
It retrieves `reveal-result-01` and Scene Finder chunks but omits the specifically
expected `reveal-purpose-01`. Its answer still passes the faithfulness judge.
This failure remains visible, and no dataset, assistant or score tuning was done.

Commands and evidence:

- `.venv/bin/python -m eval.run_eval --k 4` with the production CHAT_URL and judge
  environment documented in eval/README.md: completed all 56 real API trajectories
  and judge checks. Loaded the existing NIM key through installed `@next/env` into
  the child process; no credential values were printed or changed. The system
  Python lacked the SDK; the existing venv supplied it without installation.
- `.venv/bin/python -m unittest eval.test_run_eval eval.test_judge -v`: eight
  regression checks pass, including dry-run provenance, skipped-judge coverage,
  failed faithfulness gates, invalid/truncated verdict rejection and opt-in thinking.
- Independent Python trace recomputation: 56 saved traces with four unique run
  indexes per question; nonempty answers/refusals; current model on every answer;
  deterministic metrics and total/per-case pass rates exactly match the report.
  Faithfulness is 1.0, so deterministic passes also reproduce final gated passes.
- `./node_modules/.bin/tsc --noEmit --incremental false` and
  `./node_modules/.bin/next lint`: pass.
- `npm run build`: passes model/index checksums, Next compilation, lint/typecheck,
  all static page generation and bundle validation (local macOS trace 73.2 MiB).
- `npm run start -- --port 3100`: local production HTTP page and built HTML contain
  both model names, date, 56-run coverage and all 14 test cases. Browser screenshot
  inspection confirms readable cards and wrapped metadata at the app viewport.
- `vercel deploy --dry --json`: upload includes report, local index and model;
  excludes local secrets, machine settings and raw evaluation traces.
- `vercel deploy --prod --skip-domain --yes --logs`: Linux build passes including
  85.4 MiB chat trace, READY deployment `dpl_EiyZqaFgRaUdTKyNtoAmbma34ovB`.
- `vercel curl /evaluation --deployment URL` verifies all cases, model names, date,
  coverage and 93% rounded pass rates on the staged production artifact.
  `vercel curl /api/chat --deployment URL` verifies cited location answer and final
  SSE event with the expected model, without error events.
- `vercel promote URL --yes`: promoted the checked artifact. Public URL:
  https://rajanimaskiportfolio.vercel.app/evaluation
- Direct unauthenticated HTTP GET verifies HTTP 200, current report and all cases,
  with no missing-report message. Direct public chat POST verifies an out-of-scope
  refusal and no answer/error tokens (the existing refusal branch closes without a done event). `vercel inspect` confirms the
  public alias points to the verified READY deployment. Browser inspection also
  confirms the published results are visible.
- `git diff --check`: passes. Reviewed task diff and new report/tests. Pre-existing
  README and architecture changes were preserved. No commit/push was requested.

The report is now included by Git/upload rules and statically imported by the page;
missing reports fail the build rather than silently publishing an empty state.
The judge now allows a configurable 256-token budget, with optional thinking
suppression, bounded request timeouts and exact verdict validation.

Remaining uncertainty: 14 questions and four repetitions are a finite sample;
LLM judge scores are judgments rather than exhaustive grounding proof. The q-007
retrieval miss remains unresolved. No dependency upgrades or assistant fixes were
attempted. Existing Browserslist staleness warnings remain nonblocking.

Status: complete; public report verified.

## December 6 recurrence

The December 5 deployment above was verified, but its evaluation files were not
committed or pushed. The subsequent resume release used a clean archive of
10fb244 and omitted these local changes, restoring the old empty evaluation page.
The aggregate report had been removed from ignore rules but was still untracked.
Follow-up docs/plans/evaluation-report-persistence.md makes the fix durable by
committing/pushing the scoped evaluation work, refreshing the current 15-case
report, and deploying a clean Git export. The old completion evidence documents
the December 5 release only; it does not establish persistence across releases.
