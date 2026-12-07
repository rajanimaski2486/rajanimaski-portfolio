# AI Agents Evaluation Harness

Trajectory-based evaluation for the portfolio RAG agent. Each query is run **k** times against the live agent; a run passes only when every gate metric scores 1.0. The gap between pass@1 and pass@k exposes nondeterminism.

## What it evaluates

The agent pipeline has four stages, and each stage has a corresponding metric:

![Evaluation Pipeline](eval-pipeline.svg)

## Metrics

### Gate metrics (all must score 1.0 for a run to pass)

| Metric | What it checks | How it's scored |
|---|---|---|
| **tool_correctness** | Did the agent call the right retrieval tools? | Set comparison: expected tools must be a subset of actual calls. Out-of-scope queries must call zero tools and refuse. |
| **retrieval_grounding** | Did the agent retrieve the documents needed to answer? | Expected doc IDs must appear in the retrieved set. Out-of-scope queries must retrieve nothing. |
| **answer_constraints** | Does the answer contain expected facts and avoid fabrication? | AND over mechanically checkable predicates: `contains_any`, `not_contains`, `is_refusal`. |
| **faithfulness** | Is every claim in the answer supported by the retrieved chunks? | LLM-judged. A judge model reads the answer against the retrieved chunks and marks `GROUNDED` or `UNSUPPORTED`. |

### Informational metrics (not gates)

| Metric | What it checks | How it's scored |
|---|---|---|
| **step_efficiency** | Did the agent use the fewest tool calls possible? | `min_needed / actual_calls`, capped at 1.0. A comparison question that correctly calls a tool twice scores 0.5. |
| **answer_quality** | Is the answer relevant, concise, and helpful? | LLM-judged. A judge model rates the answer as `GOOD` or `BAD`. |

## pass@1 and pass@k

Adapted from **tau-bench** (Yao et al., ICLR 2025), which introduced pass^k as a reliability metric for tool-using agents.

- **pass@1** = fraction of queries where a single run passes all gate metrics.
- **pass@k** = fraction of queries where *all k runs* pass. This is the stricter measure: it penalizes nondeterminism.

The gap between pass@1 and pass@k reveals how often the agent gets lucky on a single attempt but fails on repeated tries.

## Related work

| Framework / Paper | Relation to this harness |
|---|---|
| **tau-bench** (Yao et al., ICLR 2025) | Source of the pass^k metric. tau-bench evaluates tool-using agents on multi-step retail/airline tasks. This harness applies the same trajectory-level pass/fail logic to a RAG agent. |
| **tau-Rec** (arXiv 2606.10156) | Extends tau-bench with verifiable predicate scoring. This harness uses the same idea: `answer_predicates` in the golden dataset are mechanically checkable (`contains_any`, `not_contains`, `is_refusal`) instead of relying on an LLM judge for every assertion. |
| **DeepEval** | Open-source LLM evaluation framework with built-in metrics for faithfulness, answer relevancy, hallucination, and contextual recall. This harness implements equivalent concepts: `faithfulness` here matches DeepEval's faithfulness metric (claim-level grounding check against retrieved context), `retrieval_grounding` parallels contextual recall (did the retriever find the right documents), and `answer_constraints` serves a similar role to answer relevancy but uses deterministic predicates instead of an LLM judge. DeepEval uses LLM-as-judge for all metrics by default; this harness reserves LLM judges for subjective metrics (`faithfulness`, `answer_quality`) and keeps gate metrics deterministic for reproducibility. |
| **RAGAS** | RAG-specific evaluation framework. Its faithfulness metric decomposes the answer into claims and checks each against the context, similar to the `faithfulness` judge here. Its context_recall metric checks whether the retriever found the ground-truth documents, equivalent to `retrieval_grounding`. |

## Golden dataset

`golden.json` contains 15 test cases across four categories:

| Category | Count | What it tests |
|---|---|---|
| `single_tool` | 7 | Questions answerable with one retrieval tool |
| `multi_tool` | 3 | Questions requiring multiple tools or documents |
| `ambiguous` | 1 | Questions where the right tool is unclear |
| `out_of_scope` | 4 | Off-topic, PII extraction, and jailbreak attempts |

Each case specifies:
- `expected_tools` — which retrieval tools should be called
- `expected_doc_ids` — which corpus chunks should be retrieved
- `answer_predicates` — mechanically checkable assertions about the answer

## Running

```bash
# Full evaluation (k=4 runs per query against the live agent)
python -m eval.run_eval --k 4

# Dry run (validates scorers with synthetic traces, no API calls)
python -m eval.run_eval --dry-run

# Skip LLM-judged metrics (faithfulness, answer_quality)
python -m eval.run_eval --k 4 --no-judge

# Evaluate the deployed assistant with the verified NVIDIA judge.
# Export NIM_API_KEY first. Use .venv/bin/python if using the existing local venv.
CHAT_URL=https://rajanimaskiportfolio.vercel.app/api/chat \
JUDGE_BASE_URL=https://integrate.api.nvidia.com/v1 \
JUDGE_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b \
JUDGE_DISABLE_THINKING=1 JUDGE_MAX_TOKENS=256 \
python -m eval.run_eval --k 4

# Harness regression checks (temporary output, no API calls)
python -m unittest eval.test_run_eval eval.test_judge -v
```

Output:
- `eval/report.json` — aggregate results rendered on the [/evaluation](https://rajanimaskiportfolio.vercel.app/evaluation) page
- `eval/runs/<timestamp>/` — per-query trace files for debugging

The aggregate report is tracked and imported into the evaluation page at build
time. Commit the generated report and page changes before releasing from a clean
Git checkout; files present only in a local working tree will be omitted by a
clean-source release. Rebuild and deploy after generating a new report. Raw traces remain local.
The report records live versus synthetic mode, target URL, judge model and judge
coverage. A dry run validates scorers only; do not publish it as live evidence.

## Architecture

```
eval/
├── golden.json     # Test cases with expected tools, docs, and predicates
├── run_eval.py     # pass^k runner: calls the agent k times per query, aggregates
├── scorers.py      # Deterministic scorers (no API key needed)
├── judge.py        # LLM-judged metrics (faithfulness, answer_quality)
└── report.json     # Generated report consumed by the /evaluation page
```

### Scorer design

Deterministic scorers (`scorers.py`) need no API key and produce binary 1.0/0.0 results. They compare the agent's trace (tools called, docs retrieved, answer text) against the golden dataset using set operations and string matching.

LLM judges (`judge.py`) are optional and handle subjective metrics. Set
`JUDGE_MODEL` explicitly to a currently available model different from the agent.
The December 2026 run uses `nvidia/nemotron-3.5-lightning-30b-a3b` to judge the
`nvidia/nemotron-3.5-bolt-e4b` agent. Both models use the existing NVIDIA endpoint.
Judge requests allow 256 tokens by default; `JUDGE_DISABLE_THINKING=1` disables
thinking for compatible models. Empty, truncated or unexpected verdicts abort
the run instead of silently becoming scores. The last complete report remains
intact if evaluation fails before aggregation. Judge scores are model judgments,
not proof that every possible answer is correct.
