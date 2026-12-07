# Persist evaluation report across releases

## Goal
Restore the evaluation report and ensure clean Git-based deployments include it.

## Non-goals
Change the assistant, tune scores, alter the new resume, modify unrelated architecture edits, or upgrade dependencies.

## Constraints
Preserve existing unrelated changes. Commit/push only the previously implemented evaluation fix, refreshed report, focused tests/docs and this plan. Use normal Git hooks and the existing Vercel project. Release from committed source. No dependency installation.

## Acceptance criteria
- The evaluation page and generated report are present in Git and origin/main.
- Current 15-question dataset evaluated four times against the deployed real assistant.
- Production build and relevant checks pass on committed source.
- Public page shows the refreshed report, not the missing-report state.
- The resume update remains present.

## Approach
1. Confirm recurrence through public HTTP, deployment identity and Git state.
2. Refresh the live report for all 15 current questions and verify trace/metric consistency.
3. Review and commit only evaluation files; push normally to the existing main branch.
4. Export the committed source into a clean release directory, validate its build and upload inventory, then deploy without promotion.
5. Verify staged results and resume, promote, and verify the public page and Git persistence.

## Files / areas affected
`.gitignore`, `.vercelignore`, `eval/README.md`, `eval/judge.py`, `eval/run_eval.py`, `eval/report.json`, `eval/test_judge.py`, `eval/test_run_eval.py`, `src/app/evaluation/page.tsx`, `docs/plans/evaluation-report.md`, this plan.

## Verification plan
Run the real production chat endpoint 60 times with the independent NVIDIA judge. Recompute deterministic metrics from all saved traces and check report aggregation. Verify report import/contents in a clean Git export, run production build and inspect upload inventory, then verify staged and public rendered results and resume SHA-256.

## Test plan
- Before: public page returns missing-report state; production is dpl_71UAzKEn15k2JKXrbAsXjRJTqGrQ, created Dec 6 04:22 UTC. HEAD 10fb244 retains old filesystem loader; report is untracked. Resume release plan explicitly used a clean archive and excluded uncommitted evaluation work.
- Happy: all 60 live runs finish; current report, models, coverage and cases appear in committed-source deployment.
- Sad: retain actual failures; existing judge tests reject invalid verdicts and expose skipped coverage; ensure missing report cannot silently produce a successful empty-state build.
- After/proof: eight evaluation tests, production build, trace recomputation, Git/diff checks, clean export/import inventory, public results and resume hash.

## Monitoring plan
Inspect build status and public route after promotion. Future releases should use committed source; the static report import makes missing artifacts a build failure. No recurring monitor requested.

## Risks / open questions
The previous report covers 14 questions and the previous corpus; current dataset adds q-014 about embedding model comparison. A fresh run is required. Other chat releases may occur concurrently; verify the public alias and latest Git revision before promotion. Existing user architecture/README changes must remain uncommitted and unchanged.

## Status
Plan recorded before repair. Root cause confirmed: the report fix was deployed only from a dirty working tree and was omitted by the next clean-commit release.

## Local verification

Fresh run `20261207T033152Z` (December 6 evening in America/New_York) completed
all **60 live runs** against production commit 10fb244. Both judge metrics cover
all 60 runs, including the existing deterministic refusal rules. pass@1 and
pass@4 are **0.9333** (14/15 questions). Only q-007 fails, for retrieval grounding;
all newly added embedding-model comparison runs pass. Faithfulness is 1.0.
Independent recomputation from saved traces matches deterministic metrics and
aggregate/per-case passes exactly.

`npm test`: all 22 tests pass. `.venv/bin/python -m unittest
eval.test_run_eval eval.test_judge -v`: all eight checks pass. No dependency
changes. Review confirms only the scoped evaluation changes will be staged.
Clean-source build, normal Git commit/push and hosted verification are next.

Clean staged-source validation passed: `npm run build` verifies compilation,
lint/types, all ten static pages, model/index checksums and the 73.2 MiB macOS
function trace. Eight evaluation tests pass from that clean export. Initial use
of a dependency symlink omitted the native runtime from tracing and failed the
bundle check; repeating with an APFS copy of the same installed locked dependencies
passes the unchanged check. No install or check bypass was used.

Rendered HTML from the clean export contains all 15 questions, 60-run coverage,
both current models and the rounded 93% pass rates. `vercel deploy --dry --json`
includes the report, model and index among 101 source files and excludes secrets,
raw traces, dependency files and local build output. Staged diff is exactly the
11 scoped evaluation files; hashes confirm unrelated README/architecture content
is unchanged. Production release and final verification remain next.

## Release completion

The scoped fix and report are committed and pushed to `origin/main` as
`b980c2ace5437bb549ecf5947b618c6fb2ec345e`. `git ls-remote origin refs/heads/main`
confirmed that remote revision before release. `eval/report.json` is now tracked,
and the page's static import is present in Git. Unrelated working-tree edits
remain unchanged and outside the commit/release.

Created the release with `git archive HEAD`, with only the linked Vercel project
identity added locally. `vercel deploy --prod --skip-domain --yes --logs` built
that exact committed source with commit metadata; hosted compilation, lint/types,
49-chunk index validation, static pages and 85.4 MiB Linux function trace passed.
READY deployment: `dpl_Csd9HbV5z4h8t7sgnSgc1FR626US`.

Staged `vercel curl` checks passed for the evaluation page (all 15 questions,
60-run coverage and actual pass rates), the current resume SHA-256, and real chat
about the three embedding models with the expected citation and final SSE event.
`vercel promote URL --yes` then promoted the verified artifact.

Unauthenticated public HTTP checks passed after promotion:
- `/evaluation`: HTTP 200, all current cases, both model names, 60-run judge
  coverage and rounded 93% pass rates; missing-report state absent.
- Current resume: SHA-256 remains
  `22716283cada55f9e9b6c44c8f40dd9a688f68def4ce32417ebaef4ad3f28efa`.
- `/api/chat`: fixed out-of-scope refusal without answer/error tokens.
- `vercel inspect` confirms the public alias points to the checked READY deployment.
- Reloaded the existing in-app browser tab and verified the new 15-case report.

`git diff --check` passes. The final documentation-only commit records this
verification; deployed runtime and report are unchanged by that documentation.

Remaining uncertainty: the report covers a finite 15-question sample, with model
judgments for subjective checks. q-007 still misses an expected retrieval document;
that failure is displayed without score tuning. No dependency/provider changes or
assistant changes were made.

Status: complete. Report restored publicly and persisted in GitHub for future
clean-source releases.
