# Vercel agent setup and deployment

## Goal

Follow the user-requested https://vercel.com/get-started.md guide, then complete
the already-authorized environment cleanup and production deployment for the
linked `rajanimaski_portfolio` project.

## Non-goals

- Create a replacement account/project or deploy into a different owner's team.
- Decommission OpenSearch infrastructure or change inference-provider credentials.
- Install redundant guidance packs or duplicate managed MCP connections.

## Constraints

- Use the existing account `rajanimaski2486`, confirmed by the user and CLI identity.
- The user enters verification codes/passwords directly in the browser.
- Preserve existing Codex settings and unrelated MCP servers.
- Keep confirmation enabled for Vercel MCP mutations.
- Supply-chain controls remain active; use pinned package versions, static
  metadata inspection, an additional release cutoff, and disabled install scripts.
- Existing CLI is 54.0.0. Latest registry version 68.6.0 was published yesterday;
  use the newest stable release published before 2026-11-27 (67.0.0), avoiding
  newly published packages while updating the old CLI for the requested setup.

## Acceptance criteria

- CLI version and authenticated account are verified.
- Vercel guidance and a single shared MCP connection are enabled or their exact
  blockers are recorded. Prefer the available managed Vercel plugin.
- Hosted obsolete variables are absent and the confidence threshold is 0.2.
- A Linux production build passes checks, deployment is ready, and live chat
  returns cited evidence and an out-of-scope refusal.

## Approach

1. Read the requested official playbook and inspect the installed CLI/project.
2. Complete the existing-account login using the confirmed GitHub-linked account.
3. Update the CLI with an exact, aged version, retaining install-script restrictions.
4. Prefer the available managed Vercel plugin for Codex. Inspect existing MCP
   entries before configuration; do not install duplicate routes.
5. Follow the official plugin/guidance setup route where supported. Pause only
   for authentication or explicitly required consent/approval.
6. Verify documentation lookup and authenticated team listing when connected.
7. Resume hosted environment cleanup and production deployment, preserving
   inference credentials. Validate before promotion and verify the public alias.

## Files / areas affected

- Global Vercel CLI installation; user-scoped Codex guidance/MCP configuration.
- Linked Vercel project environment and deployment.
- Existing local cleanup in `.env.local` and retired indexing secrets file.
- `.vercelignore` excludes local secrets and machine configuration from CLI uploads.
- This plan and `docs/plans/local-retrieval.md` verification records.

## Verification plan

Use CLI/MCP read-only account/team/project checks before hosted mutations.
Inspect exact hosted environment keys/targets without disclosing secrets. Require
successful build logs and exercise the deployed chat API, citations and refusals.

## Test plan

- Before: expired/missing CLI authentication; browser reported account-not-found.
- Happy: correct account authentication, setup verification, deployment and live chat.
- Sad: wrong account/team, missing credentials, failed build, or API error must
  preserve the existing production deployment and yield a concrete diagnosis.
- After/proof: CLI identity, MCP team check, deployment URL/status and API results.

## Monitoring plan

Inspect the initial deployment build/runtime logs and representative chat requests.
Do not schedule recurring work unless requested.

## Risks / open questions

The installed plugin supplies the shared MCP endpoint, but the running chat has
not loaded its authenticated tools. Avoid adding a duplicate MCP connection.
Linux build and live-provider behavior must pass before public promotion.

## Status

CLI updated to pinned 67.0.0 with install scripts disabled and a release cutoff.
Installed and enabled `vercel@openai-curated` (plugin 0.21.4, cache 981b02c0).
The setup command's old marketplace alias failed; the registered local
`openai-curated` marketplace succeeded. The plugin supplies a single HTTP MCP
endpoint at https://mcp.vercel.com. The running chat has no Vercel MCP tools;
authenticated MCP team lookup remains unverified. No duplicate server was added.

Authenticated CLI as `rajanimaski2486`; project inspect confirms the existing
project ID prj_iZ2d4fev9tkjGcU10kdKCysVUCe7 and owner team. Removed production
OPENSEARCH_URL, OPENSEARCH_INDEX, EMBEDDING_INPUT_TYPE, EMBEDDING_DIM and
EMBEDDING_MODEL. Updated production LOW_CONFIDENCE_THRESHOLD to 0.2 and added
0.2 for Preview/Development. Environment-name inspection confirms obsolete
variables are absent and inference variables remain. `env run` falls back to
local values for hosted Secrets, so it is not proof of the hosted threshold;
the successful hosted update command is the configuration evidence.

`vercel deploy --dry --json` revealed that CLI upload ignores do not fully mirror
.gitignore: scripts/.env.reindex and local Claude settings would be uploaded.
Added .vercelignore, then repeated the dry run and asserted that all local
secrets/settings are excluded while corpus/local-index.json and the pinned
ONNX model are included. Validated upload: 103 files, 26,376,337 bytes.

Started a production-environment deployment with --skip-domain so the public
alias stays on its prior deployment until the new build and live checks pass.
Deployment: https://rajanimaskiportfolio-47dl28g0i-rajanimaski2486s-projects.vercel.app
Linux build passed: 293 traced files, 85.4 MiB, model/corpus/index/CPU binding
included. Deployment is READY. Protected-deployment smoke retrieved the expected
resume-location-01 citation with confidence 0.696 and about 1.5 seconds retrieval
time, but generation and the scope classifier returned NVIDIA HTTP 410. Runtime
logs confirm provider gateway rejection; this is separate from local retrieval.
The public alias has not been promoted.

Extended deployment approach: verify a currently available free NVIDIA endpoint
with the existing authorized key, test tool routing, streaming and refusal, then
replace retired hosted model selections only if those checks pass. No new
provider, paid tier, dependency or API key is required. NVIDIA's current model
listing and https://build.nvidia.com/nvidia/nemotron-3.5-bolt-e4b confirm an
available free endpoint supporting function calling. Initial classifier request
succeeds; full workflow validation is in progress.

`vercel curl` created project Protection Bypass for Automation secrets for its
authenticated checks. These remain project-scoped; no secrets were printed or
copied into repository files. Public access will be checked separately.


Production completion evidence:

- `vercel env remove NAME --confirm-name NAME` succeeded for all five obsolete
  variables; `vercel env ls` confirms absence and preserves inference keys.
- `vercel env update LOW_CONFIDENCE_THRESHOLD --environment production --value 0.2 --yes`
  and add for Preview/Development succeeded. Hosted Secrets cannot be read back;
  successful updates and the live conference answer at cosine 0.270 establish
  configuration/behavior evidence without exposing secrets.
- Actual available replacement: `nvidia/nemotron-3.5-bolt-e4b`. Initial
  real-provider tests passed in 0.3–1.8 seconds locally. Updated NIM_MODEL and
  NIM_STREAM_MODEL on Production; other inference settings/credentials preserved.
- `vercel deploy --prod --skip-domain --yes --logs`: Linux build passed, READY
  deployment dpl_8ew3wrKPYvT6YFXQdnRQaARkUF3d, 85.4 MiB traced function assets.
- `vercel curl /api/chat --deployment URL -- ...`: live location, project comparison
  and out-of-scope checks passed before promotion, with citations and final events.
- `vercel promote URL --yes`: succeeded. `vercel inspect` of the public alias
  confirms the same READY production deployment.
- Direct unauthenticated Node fetch of public homepage and chat confirmed HTTP 200,
  location/talk citations, completed answers, general knowledge refusal. Malformed
  and empty input return HTTP 400. A separate nonsensical named-subject prompt
  abstained in generated text instead of the fixed refusal; recorded explicitly
  in local-retrieval.md, with no claim that this edge test passed.
- `vercel logs --deployment ID --since 10m --query 'level:error' --json`: zero
  runtime errors on the promoted deployment after verification.
- `git diff --check`: passes. Existing user architecture edits preserved.
- Changes remain in the local working tree; no commit/push or Git integration
  was requested. CLI deploy uploads that working tree, including model assets.

Vercel plugin registration is now visible in `codex mcp list`: one enabled
https://mcp.vercel.com connection, no duplicate added. `codex mcp login vercel`
started its official OAuth authorization; awaiting user browser completion.
CLI authentication and deployment are complete independently of this extra
plugin authorization. MCP documentation/team calls remain unverified until it
finishes and the chat loads the tools.
