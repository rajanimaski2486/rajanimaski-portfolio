"""LLM-judged metrics. Optional — skip with --no-judge flag."""

from __future__ import annotations

import json
import os
from pathlib import Path

_CORPUS: dict | None = None


def _load_corpus() -> dict:
    global _CORPUS
    if _CORPUS is None:
        path = Path(__file__).resolve().parent.parent / "corpus" / "corpus.json"
        _CORPUS = {c["id"]: c for c in json.loads(path.read_text())}
    return _CORPUS


def _get_judge():
    """Returns (client, model) or (None, None) if unavailable."""
    try:
        from openai import OpenAI
    except ImportError:
        return None, None
    base_url = (
        os.environ.get("JUDGE_BASE_URL")
        or os.environ.get("NIM_BASE_URL")
        or "https://integrate.api.nvidia.com/v1"
    )
    api_key = (
        os.environ.get("JUDGE_API_KEY")
        or os.environ.get("NIM_API_KEY")
        or os.environ.get("OPENAI_API_KEY")
    )
    model = (
        os.environ.get("JUDGE_MODEL")
        or os.environ.get("NIM_MODEL")
        or "meta/llama-3.1-70b-instruct"
    )
    if not api_key:
        return None, None
    return OpenAI(base_url=base_url, api_key=api_key, timeout=30, max_retries=1), model


def _completion_options() -> dict:
    options = {"max_tokens": int(os.environ.get("JUDGE_MAX_TOKENS", "256"))}
    if os.environ.get("JUDGE_DISABLE_THINKING") == "1":
        options["extra_body"] = {"chat_template_kwargs": {"enable_thinking": False}}
    return options


def _score_verdict(content: str | None, positive: str, negative: str) -> float:
    verdict = (content or "").strip().upper()
    if verdict not in {positive, negative}:
        raise ValueError(f"Invalid judge verdict: {verdict!r}")
    return 1.0 if verdict == positive else 0.0


def answer_quality(trace: dict, golden: dict) -> float | None:
    """Is the answer relevant, concise, and helpful? Returns 1.0/0.0/None."""
    if golden["category"] == "out_of_scope":
        return 1.0 if trace.get("refusal") else 0.0
    answer = trace.get("final_answer", "")
    if not answer:
        return 0.0
    client, model = _get_judge()
    if client is None:
        return None
    res = client.chat.completions.create(
        model=model, temperature=0, **_completion_options(),
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a quality judge for a portfolio assistant about Rajani Maski. "
                    "Rate the ANSWER: is it relevant to the QUESTION, factually grounded, "
                    "concise, and helpful? Reply with exactly one token: GOOD or BAD."
                ),
            },
            {"role": "user", "content": f"QUESTION: {golden['query']}\n\nANSWER: {answer}"},
        ],
    )
    return _score_verdict(res.choices[0].message.content, "GOOD", "BAD")


def faithfulness(trace: dict, golden: dict) -> float | None:
    """Is every claim in the answer supported by the retrieved chunks?

    Adapted from scripts/eval.py:judge_faithful. This is the hallucination
    check: GROUNDED means no fabrication, UNSUPPORTED means the answer
    asserts facts not present in or contradicted by the chunks.
    """
    if golden["category"] == "out_of_scope":
        return 1.0 if trace.get("refusal") else 0.0
    answer = trace.get("final_answer", "")
    if not answer:
        return 0.0
    retrieved_ids = trace.get("retrieved_ids", [])
    if not retrieved_ids:
        return 0.0
    client, model = _get_judge()
    if client is None:
        return None
    corpus = _load_corpus()
    context = "\n\n".join(
        f"[{cid}] {corpus[cid]['text']}" for cid in retrieved_ids if cid in corpus
    )
    if not context:
        return 0.0
    res = client.chat.completions.create(
        model=model, temperature=0, **_completion_options(),
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a faithfulness judge. Decide whether the ANSWER is supported "
                    "by the CHUNKS. Mark GROUNDED if every factual claim in the answer is "
                    "stated in, paraphrased from, or directly entailed by the chunks. "
                    "Reasonable summaries are fine, and an answer that says it does not know "
                    "is GROUNDED. Mark UNSUPPORTED only if the answer asserts a specific fact "
                    "that is absent from or contradicts the chunks. "
                    "Reply with exactly one token: GROUNDED or UNSUPPORTED."
                ),
            },
            {
                "role": "user",
                "content": f"QUESTION: {golden['query']}\n\nANSWER: {answer}\n\nCHUNKS:\n{context}",
            },
        ],
    )
    return _score_verdict(res.choices[0].message.content, "GROUNDED", "UNSUPPORTED")
