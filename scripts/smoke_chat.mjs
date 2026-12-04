import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { once } from "node:events";

const golden = JSON.parse(await readFile(new URL("../eval/golden.json", import.meta.url), "utf8"));
const weak = { query: "Rajani asdlkj zzzxqv 987zzp", expected_doc_ids: [] };
const cases = [...golden, weak];
let isolatedRoot;
let command = ["node_modules/next/dist/bin/next", "start"];
if (process.argv.includes("--isolated")) {
  // Copy only the files Next.js says the route needs, then execute its compiled
  // handler. This catches accidental dependence on untraced source/model files.
  const root = process.cwd();
  const route = path.join(root, ".next/server/app/api/chat/route.js");
  const trace = JSON.parse(await readFile(`${route}.nft.json`, "utf8"));
  isolatedRoot = await mkdtemp(path.join(tmpdir(), "portfolio-chat-bundle-"));
  for (const file of new Set([route, ...trace.files.map((f) => path.resolve(path.dirname(route), f))])) {
    const relative = path.relative(root, file);
    assert.ok(!relative.startsWith(".."), `Trace outside project: ${relative}`);
    const target = path.join(isolatedRoot, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(file, target);
  }
  const handler = path.join(isolatedRoot, path.relative(root, route));
  command = ["-e", `
    const {createServer} = require('node:http');
    const {routeModule} = require(${JSON.stringify(handler)});
    createServer(async (req,res) => {
      if (req.method !== 'POST') {res.end('ready');return;}
      try {
        const parts=[];for await(const part of req) parts.push(part);
        const response=await routeModule.userland.POST(new Request('http://localhost/api/chat', {
          method:'POST',headers:{'Content-Type':'application/json'},body:Buffer.concat(parts)
        }));
        res.writeHead(response.status,Object.fromEntries(response.headers));
        for await(const chunk of response.body) res.write(chunk);
        res.end();
      }catch(error){console.error(error);res.writeHead(500);res.end(String(error));}
    }).listen(Number(process.env.SMOKE_APP_PORT),'127.0.0.1');
  `];
}
const providerErrors = [];
let generationCalls = 0;
const provider = createServer(async (req, res) => {
  try {
    assert.equal(req.url, "/v1/chat/completions", "unexpected provider path (embedding API must not be used)");
    let raw = "";
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    const user = body.messages.at(-1).content;
    const question = body.stream ? user.slice("Question: ".length).split("\n\nContext chunks:")[0] : user;
    const c = cases.find((c) => c.query === question);
    assert.ok(c, `unexpected question: ${question}`);
    if (body.stream) {
      generationCalls++;
      for (const id of c.expected_doc_ids) assert.ok(user.includes(`[${id}]`), `missing real retrieved context: ${id}`);
      const answer = `Stub answer from verified context ${c.expected_doc_ids.map((id) => `[${id}]`).join(" ")}`;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: answer }, finish_reason: null }] })}\n\n`);
      res.end("data: [DONE]\n\n");
      return;
    }
    const queries = c.query_id === "q-007"
      ? ["Reveal project purpose", "Scene Finder project purpose"] : [c === weak ? "asdlkj zzzxqv 987zzp" : question];
    const message = body.tools ? {
      role: "assistant", content: null,
      tool_calls: (c === weak ? ["get_resume_section"] : c.expected_tools).flatMap((tool) => queries.map((query, i) => ({
        id: `${tool}-${i}`, type: "function", function: { name: tool, arguments: JSON.stringify({ query }) },
      }))),
    } : { role: "assistant", content: c.category === "out_of_scope" ? "OUT_OF_SCOPE" : "IN_SCOPE" };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ choices: [{ index: 0, message, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
  } catch (err) {
    providerErrors.push(err);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: String(err) } }));
  }
});
provider.listen(0, "127.0.0.1");
await once(provider, "listening");
const providerPort = provider.address().port;
// Reserve a local ephemeral port for the application without fixed-port clashes.
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const appPort = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const env = { ...process.env };
for (const name of Object.keys(env)) if (/^(OPENSEARCH_|EMBEDDING_|NIM_|OPENAI_)/.test(name)) delete env[name];
Object.assign(env, {
  NIM_API_KEY: "local-stub-only", NIM_BASE_URL: `http://127.0.0.1:${providerPort}/v1`, NIM_MODEL: "local-llm-stub",
  // Empty values prevent .env.local from restoring obsolete services or fallbacks.
  OPENSEARCH_URL: "", EMBEDDING_API_KEY: "", EMBEDDING_BASE_URL: "", OPENAI_API_KEY: "",
  NIM_FALLBACK_MODEL: "", NIM_STREAM_MODEL: "local-llm-stub", LOW_CONFIDENCE_THRESHOLD: "0.2",
  SMOKE_APP_PORT: String(appPort),
});
if (!isolatedRoot) command.push("--hostname", "127.0.0.1", "--port", String(appPort));
const app = spawn(process.execPath, command,
  { cwd: isolatedRoot ?? process.cwd(), env, stdio: ["ignore", "pipe", "pipe"] });
let logs = "";
app.stdout.on("data", (b) => { logs += b; });
app.stderr.on("data", (b) => { logs += b; });
const base = `http://127.0.0.1:${appPort}`;
try {
  for (let i = 0; ; i++) {
    if (app.exitCode !== null) throw new Error(`Production server exited: ${logs}`);
    try { if ((await fetch(base, { signal: AbortSignal.timeout(1000) })).ok) break; } catch { /* server starting */ }
    if (i >= 100) throw new Error(`Production server did not start: ${logs}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  for (const c of cases) {
    const t0 = performance.now();
    const response = await fetch(`${base}/api/chat`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: c.query }),
      signal: AbortSignal.timeout(30_000),
    });
    assert.equal(response.status, 200);
    const events = (await response.text()).trim().split("\n\n").filter(Boolean).map((block) => {
      const lines = block.split("\n");
      return { event: lines[0].slice(7), data: JSON.parse(lines.find((l) => l.startsWith("data: ")).slice(6)) };
    });
    assert.ok(!events.some((e) => e.event === "error"), `API error: ${JSON.stringify(events)}\n${logs}`);
    if (c.category === "out_of_scope" || c === weak) {
      assert.ok(events.some((e) => e.event === "refusal"));
      assert.ok(!events.some((e) => e.event === "citations" || e.event === "token"));
    } else {
      const citations = events.find((e) => e.event === "citations").data.citations;
      for (const id of c.expected_doc_ids) assert.ok(citations.some((row) => row.id === id), `missing citation ${id}`);
      assert.ok(events.some((e) => e.event === "token"));
      assert.ok(events.some((e) => e.event === "done" && e.data.model === "local-llm-stub"));
    }
    console.log(`PASS ${c.query_id ?? "weak-confidence"}: ${Math.round(performance.now() - t0)} ms`);
  }
  for (const body of ["{", JSON.stringify({ question: " " })]) {
    assert.equal((await fetch(`${base}/api/chat`, { method: "POST", body, headers: { "Content-Type": "application/json" } })).status, 400);
  }
  assert.deepEqual(providerErrors, []);
  assert.equal(generationCalls, golden.filter((c) => c.category !== "out_of_scope").length);
  console.log(`Production API smoke passed: ${golden.length} golden scenarios + weak retrieval + malformed/empty requests; local LLM stub, real local embeddings`);
  if (isolatedRoot) console.log("Verified in an isolated copy of the deployment file trace, without repository source or untraced dependencies");
} catch (err) {
  console.error(logs);
  throw err;
} finally {
  if (app.exitCode === null) {
    const stopped = once(app, "exit");
    app.kill("SIGTERM");
    await stopped;
  }
  provider.closeAllConnections();
  await new Promise((resolve) => provider.close(resolve));
  if (isolatedRoot) await rm(isolatedRoot, { recursive: true, force: true });
}
