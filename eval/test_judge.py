import unittest
from unittest.mock import patch

from .judge import _completion_options, _score_verdict


class JudgeTests(unittest.TestCase):
    def test_exact_positive_and_negative_verdicts(self):
        for positive, negative in [("GOOD", "BAD"), ("GROUNDED", "UNSUPPORTED")]:
            with self.subTest(positive=positive):
                self.assertEqual(_score_verdict('  '+positive.lower()+'\n', positive, negative), 1.0)
                self.assertEqual(_score_verdict(negative, positive, negative), 0.0)

    def test_empty_truncated_and_conflicting_verdicts_are_rejected(self):
        for verdict in [None, '', 'GRO', 'GROUNDED or UNSUPPORTED', 'NOT GROUNDED']:
            with self.subTest(verdict=verdict), self.assertRaises(ValueError):
                _score_verdict(verdict, 'GROUNDED', 'UNSUPPORTED')

    def test_thinking_override_is_opt_in(self):
        with patch.dict('os.environ', {}, clear=True):
            self.assertEqual(_completion_options(), {'max_tokens': 256})
        with patch.dict('os.environ', {'JUDGE_DISABLE_THINKING': '1'}, clear=True):
            self.assertEqual(_completion_options()['extra_body'], {'chat_template_kwargs': {'enable_thinking': False}})


if __name__ == '__main__':
    unittest.main()
