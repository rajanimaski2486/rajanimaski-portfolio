"""
pass^k trajectory evaluation runner.

  python -m eval.run_eval --k 4 --dataset eval/golden.json
  python -m eval.run_eval --dry-run          # validate scorers, no API calls
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean

import requests

from . import scorers
from .judge import answer_quality, faithfulness

ROOT = Path(__file__).resolve().parent.parent
CHAT_URL = os.environ.get("CHAT_URL", "http://localhost:3000/api/chat")
EVAL_TIMEOUT = int(os.environ.get("EVAL_TIMEOUT", "120"))
REFUSAL = "I only answer questions about Rajani's work and background."


# ---------------------------------------------------------------------------
# SSE client — parses the stream into a trace dict
# ---------------------------------------------------------------------------

def call(question: str) -> dict:
    trace: dict = {
        "tools_called": [],
        "retrieved_ids": [],
        "final_answer": "",
        "refusal": None,
        "model": None,
        "confidence": None,
        "tokens": {"in": 0, "out": 0},
        "total_latency_ms": 0,
    }
    t0 = time.time()
    with requests.post(
        CHAT_URL, json={"question": question}, stream=True, timeout=EVAL_TIMEOUT
    ) as r:
        r.raise_for_status()
        event = None
        for raw in r.iter_lines(decode_unicode=True):
            if not raw:
                event = None
                continue
            if raw.startswith("event: "):
                event = raw[7:].strip()
            elif raw.startswith("data: "):
                data = json.loads(raw[6:])
                if event == "refusal":
                    trace["refusal"] = data.get("text")
                elif event == "token":
                    trace["final_answer"] += data.get("text", "")
                elif event == "done":
                    trace["model"] = data.get("model")
                elif event == "trace":
                    _merge_trace(trace, data)
    trace["total_latency_ms"] = int((time.time() - t0) * 1000)
    return trace


def _merge_trace(trace: dict, data: dict) -> None:
    stage = data.get("stage")
    if stage == "routing":
        trace["tools_called"] = data.get("calls", [])
    elif stage == "retrieval":
        trace["retrieved_ids"] = data.get("retrieved_ids", [])
        trace["confidence"] = data.get("confidence")
        trace["tool_timings"] = data.get("tool_timings", [])
    elif stage == "tokens":
        rt = data.get("routing", {})
        trace["tokens"] = {
            "in": rt.get("in", 0),
            "out": rt.get("out", 0) + data.get("answer_out", 0),
        }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    k = (len(s) - 1) * p / 100
    f = int(k)
    c = min(f + 1, len(s) - 1)
    return s[f] + (k - f) * (s[c] - s[f])


def _git_commit() -> str:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=ROOT, text=True, stderr=subprocess.DEVNULL,
        ).strip()
    except Exception:
        return "unknown"


def _synthetic_trace(case: dict) -> dict:
    """Perfect trace for dry-run scorer validation."""
    if case["category"] == "out_of_scope":
        return {
            "tools_called": [], "retrieved_ids": [], "final_answer": "",
            "refusal": REFUSAL, "model": "dry-run", "confidence": None,
            "tokens": {"in": 0, "out": 0}, "total_latency_ms": 0,
        }
    answer_parts = []
    for pred in case.get("answer_predicates", []):
        if pred["type"] == "contains_any":
            answer_parts.append(pred["values"][0])
    return {
        "tools_called": [{"name": t, "args": {"query": case["query"]}} for t in case["expected_tools"]],
        "retrieved_ids": list(case["expected_doc_ids"]),
        "final_answer": " ".join(answer_parts) or "Answer from context.",
        "refusal": None, "model": "dry-run", "confidence": 0.85,
        "tokens": {"in": 500, "out": 150}, "total_latency_ms": 1200,
    }


# ---------------------------------------------------------------------------
# Main runner
# ---------------------------------------------------------------------------

METRIC_NAMES = [
    "tool_correctness", "retrieval_grounding",
    "answer_constraints", "step_efficiency",
]


def run_eval(dataset_path: str, k: int, use_judge: bool, dry_run: bool) -> dict:
    golden = json.loads(Path(dataset_path).read_text())
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    run_dir = ROOT / "eval" / "runs" / ts
    run_dir.mkdir(parents=True, exist_ok=True)

    all_scores: dict[str, list[dict]] = {}
    all_traces: dict[str, list[dict]] = {}
    metrics = list(METRIC_NAMES)

    for case in golden:
        qid = case["query_id"]
        all_scores[qid] = []
        all_traces[qid] = []

        for ri in range(k):
            if dry_run:
                trace = _synthetic_trace(case)
            else:
                print(f"  {qid} run {ri+1}/{k}: {case['query'][:50]}", flush=True)
                trace = call(case["query"])

            trace["query_id"] = qid
            trace["query"] = case["query"]
            trace["run_index"] = ri
            (run_dir / f"{qid}-run-{ri}.json").write_text(json.dumps(trace, indent=2) + "\n")

            sc = {
                "tool_correctness": scorers.tool_correctness(trace, case),
                "retrieval_grounding": scorers.retrieval_grounding(trace, case),
                "answer_constraints": scorers.answer_constraints(trace, case),
                "step_efficiency": scorers.step_efficiency(trace, case),
                "passed": scorers.run_passed(trace, case),
            }
            if use_judge and not dry_run:
                ff = faithfulness(trace, case)
                if ff is not None:
                    sc["faithfulness"] = ff
                    sc["passed"] = sc["passed"] and (ff == 1.0)
                    if "faithfulness" not in metrics:
                        metrics.append("faithfulness")
                aq = answer_quality(trace, case)
                if aq is not None:
                    sc["answer_quality"] = aq
                    if "answer_quality" not in metrics:
                        metrics.append("answer_quality")

            all_scores[qid].append(sc)
            all_traces[qid].append(trace)

    # --- aggregate --------------------------------------------------------
    pass_1 = mean(1.0 if all_scores[q][0]["passed"] else 0.0 for q in all_scores)
    pass_k = mean(
        1.0 if all(s["passed"] for s in all_scores[q]) else 0.0
        for q in all_scores
    )

    flat = [s for runs in all_scores.values() for s in runs]
    metrics_avg = {}
    for m in metrics:
        vals = [s[m] for s in flat if m in s]
        metrics_avg[m] = round(mean(vals), 4) if vals else None

    latencies = [t["total_latency_ms"] for tl in all_traces.values() for t in tl]
    token_totals = [t["tokens"]["in"] + t["tokens"]["out"] for tl in all_traces.values() for t in tl]

    # per-category
    categories = sorted(set(c["category"] for c in golden))
    by_category = {}
    for cat in categories:
        qids = [c["query_id"] for c in golden if c["category"] == cat]
        cp1 = mean(1.0 if all_scores[q][0]["passed"] else 0.0 for q in qids)
        cpk = mean(1.0 if all(s["passed"] for s in all_scores[q]) else 0.0 for q in qids)
        cf = [s for q in qids for s in all_scores[q]]
        cm = {m: round(mean([s[m] for s in cf if m in s]), 4) for m in metrics if any(m in s for s in cf)}
        by_category[cat] = {"count": len(qids), "pass_at_1": round(cp1, 4), "pass_at_k": round(cpk, 4), "metrics": cm}

    model_name = "unknown"
    for tl in all_traces.values():
        for t in tl:
            if t.get("model"):
                model_name = t["model"]
                break
        if model_name != "unknown":
            break

    report = {
        "eval_version": "1.0",
        "mode": "dry-run" if dry_run else "live",
        "chat_url": None if dry_run else CHAT_URL,
        "judge_model": (
            os.environ.get("JUDGE_MODEL") or os.environ.get("NIM_MODEL")
            or "meta/llama-3.1-70b-instruct"
        ) if use_judge and not dry_run else None,
        "judge_coverage": {
            m: sum(m in s for s in flat)
            for m in ("faithfulness", "answer_quality")
        },
        "git_commit": _git_commit(),
        "dataset_size": len(golden),
        "k": k,
        "model": model_name,
        "timestamp": ts,
        "pass_at_1": round(pass_1, 4),
        "pass_at_k": round(pass_k, 4),
        "metrics": metrics_avg,
        "latency": {
            "p50_ms": round(_percentile(latencies, 50)),
            "p95_ms": round(_percentile(latencies, 95)),
            "avg_tokens_per_query": round(mean(token_totals)) if token_totals else 0,
        },
        "by_category": by_category,
        "cases": [
            {
                "query_id": qid,
                "query": next(c["query"] for c in golden if c["query_id"] == qid),
                "category": next(c["category"] for c in golden if c["query_id"] == qid),
                "pass_at_1": all_scores[qid][0]["passed"],
                "pass_at_k": all(s["passed"] for s in all_scores[qid]),
                "scores": {
                    m: round(mean(s[m] for s in all_scores[qid] if m in s), 4)
                    for m in metrics if any(m in s for s in all_scores[qid])
                },
            }
            for qid in all_scores
        ],
    }

    report_path = ROOT / "eval" / "report.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n")
    tag = "DRY RUN" if dry_run else "LIVE"
    print(f"\n[{tag}] pass@1={report['pass_at_1']:.0%}  pass@{k}={report['pass_at_k']:.0%}")
    for m in metrics:
        v = metrics_avg.get(m)
        print(f"  {m}: {v:.0%}" if v is not None else f"  {m}: n/a")
    print(f"\nWrote {report_path}")
    print(f"Traces in {run_dir}")
    return report


def main():
    p = argparse.ArgumentParser(description="pass^k trajectory evaluation")
    p.add_argument("--k", type=int, default=4)
    p.add_argument("--dataset", default=str(ROOT / "eval" / "golden.json"))
    p.add_argument("--no-judge", action="store_true", help="Skip LLM-judged answer_quality")
    p.add_argument("--dry-run", action="store_true", help="Validate scorers with synthetic traces")
    args = p.parse_args()
    run_eval(args.dataset, args.k, not args.no_judge, args.dry_run)


if __name__ == "__main__":
    main()
