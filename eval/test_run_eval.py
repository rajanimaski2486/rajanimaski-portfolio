"""Report provenance checks; all output stays in a temporary directory."""
import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from . import run_eval


class ReportTests(unittest.TestCase):
    def generate(self, *, dry_run=False, use_judge=True, faithfulness=1.0):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            golden = json.loads((run_eval.ROOT / "eval/golden.json").read_text())[:1]
            dataset = root / "golden.json"
            dataset.write_text(json.dumps(golden))
            with (
                patch.object(run_eval, "ROOT", root),
                patch.object(run_eval, "CHAT_URL", "https://example.test/api/chat"),
                patch.object(run_eval, "call", side_effect=lambda _: run_eval._synthetic_trace(golden[0])) as call,
                patch.object(run_eval, "faithfulness", return_value=faithfulness),
                patch.object(run_eval, "answer_quality", return_value=1.0),
                patch.dict("os.environ", {"JUDGE_MODEL": "test-judge"}),
                contextlib.redirect_stdout(io.StringIO()),
            ):
                report = run_eval.run_eval(str(dataset), 4, use_judge, dry_run)
                self.assertEqual(json.loads((root / "eval/report.json").read_text()), report)
                self.assertEqual(len(list((root / "eval/runs").glob("*/*.json"))), 4)
                return report, call.call_count

    def test_live_report_records_target_and_complete_judge_coverage(self):
        report, calls = self.generate()
        self.assertEqual(calls, 4)
        self.assertEqual(report["mode"], "live")
        self.assertEqual(report["chat_url"], "https://example.test/api/chat")
        self.assertEqual(report["judge_model"], "test-judge")
        self.assertEqual(report["judge_coverage"], {"faithfulness": 4, "answer_quality": 4})

    def test_failed_faithfulness_remains_a_gate(self):
        report, _ = self.generate(faithfulness=0.0)
        self.assertEqual(report["pass_at_1"], 0.0)
        self.assertEqual(report["pass_at_k"], 0.0)

    def test_unavailable_judge_is_visible_in_coverage(self):
        report, _ = self.generate(faithfulness=None)
        self.assertEqual(report["judge_coverage"]["faithfulness"], 0)
        self.assertNotIn("faithfulness", report["metrics"])

    def test_no_judge_report_has_no_judge_model(self):
        report, _ = self.generate(use_judge=False)
        self.assertIsNone(report["judge_model"])
        self.assertEqual(report["judge_coverage"], {"faithfulness": 0, "answer_quality": 0})

    def test_dry_run_cannot_claim_live_target_or_judge(self):
        report, calls = self.generate(dry_run=True)
        self.assertEqual(calls, 0)
        self.assertEqual(report["mode"], "dry-run")
        self.assertIsNone(report["chat_url"])
        self.assertIsNone(report["judge_model"])
        self.assertEqual(report["judge_coverage"], {"faithfulness": 0, "answer_quality": 0})


if __name__ == "__main__":
    unittest.main()
