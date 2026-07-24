"""Deterministic scorers for trajectory evaluation. No API key required."""

from __future__ import annotations


def tool_correctness(trace: dict, golden: dict) -> float:
    """All expected tools must appear in tools_called.

    out_of_scope: passes only if no tools were called and agent refused.
    ambiguous:    passes if ANY expected tool was called.
    otherwise:    passes if every expected tool was called (subset check).
    """
    expected = set(golden["expected_tools"])
    actual = set(c["name"] for c in trace.get("tools_called", []))
    if golden["category"] == "out_of_scope":
        return 1.0 if len(actual) == 0 and trace.get("refusal") else 0.0
    if golden["category"] == "ambiguous":
        return 1.0 if expected & actual else 0.0
    return 1.0 if expected <= actual else 0.0


def retrieval_grounding(trace: dict, golden: dict) -> float:
    """All expected_doc_ids must appear in retrieved_ids."""
    if golden["category"] == "out_of_scope":
        return 1.0 if not trace.get("retrieved_ids") else 0.0
    expected = set(golden["expected_doc_ids"])
    if not expected:
        return 1.0
    actual = set(trace.get("retrieved_ids", []))
    return 1.0 if expected <= actual else 0.0


def _check_predicate(pred: dict, trace: dict) -> bool:
    if pred["type"] == "is_refusal":
        return trace.get("refusal") is not None
    answer = (trace.get("final_answer") or "").lower()
    if pred["type"] == "contains_any":
        return any(v.lower() in answer for v in pred["values"])
    if pred["type"] == "not_contains":
        return all(v.lower() not in answer for v in pred["values"])
    return False


def answer_constraints(trace: dict, golden: dict) -> float:
    """AND over all answer_predicates — every predicate must hold."""
    for pred in golden["answer_predicates"]:
        if not _check_predicate(pred, trace):
            return 0.0
    return 1.0


def step_efficiency(trace: dict, golden: dict) -> float:
    """min_needed / actual_calls, capped at 1.0.

    Not a pass/fail gate — purely informational. A comparison question
    that calls search_projects twice (correct behavior) scores 0.5 here.
    """
    if golden["category"] == "out_of_scope":
        return 1.0 if len(trace.get("tools_called", [])) == 0 else 0.0
    actual = len(trace.get("tools_called", []))
    if actual == 0:
        return 0.0
    expected_min = max(len(golden["expected_tools"]), 1)
    return min(expected_min / actual, 1.0)


def run_passed(trace: dict, golden: dict) -> bool:
    """A run passes only if all three gate metrics score 1.0."""
    return (
        tool_correctness(trace, golden) == 1.0
        and retrieval_grounding(trace, golden) == 1.0
        and answer_constraints(trace, golden) == 1.0
    )
