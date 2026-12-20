"""Unit tests for DSA organization, deduplication, and stats generation."""

import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent.parent / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

import organize  # noqa: E402
import stats  # noqa: E402
import sync  # noqa: E402


class TestOrganize(unittest.TestCase):
    def test_leetcode_filename(self) -> None:
        self.assertEqual(organize.format_leetcode_filename(1, "Two Sum"), "0001-two-sum.py")
        self.assertEqual(organize.format_leetcode_filename("121", "best-time-to-buy-and-sell-stock"), "0121-best-time-to-buy-and-sell-stock.py")

    def test_codeforces_filename(self) -> None:
        self.assertEqual(organize.format_codeforces_filename(4, "A", "Watermelon"), "0004A-watermelon.py")

    def test_codeforces_path_traversal_sanitized(self) -> None:
        fn = organize.format_codeforces_filename("../../etc", "A", "Test")
        self.assertNotIn("..", fn)
        self.assertNotIn("/", fn)
        self.assertEqual(fn, "etcA-test.py")

    def test_markdown_table_cell_escaping(self) -> None:
        rendered = stats.render_featured_block(
            {
                "solutions": [
                    {
                        "title": "Two | Sum\nInject",
                        "platform": "LeetCode",
                        "difficulty": "Easy",
                        "topic": "Arrays | Hashing",
                        "time_complexity": "O(n)",
                        "space_complexity": "O(n)",
                        "rel_path": "LeetCode/Arrays/0001-two-sum.py",
                        "mtime": 1,
                    }
                ]
            }
        )
        self.assertIn("Two \\| Sum Inject", rendered)
        self.assertIn("Arrays \\| Hashing", rendered)

    def test_topic_priority(self) -> None:
        self.assertEqual(organize.resolve_leetcode_topic(["Array", "Dynamic Programming"]), "Dynamic-Programming")
        self.assertEqual(organize.resolve_leetcode_topic(["Hash Table", "Array"]), "Hashing")
        self.assertEqual(organize.resolve_leetcode_topic(["UnknownTag"]), "Miscellaneous")

    def test_codeforces_bucket(self) -> None:
        self.assertEqual(organize.resolve_codeforces_bucket(800), "800")
        self.assertEqual(organize.resolve_codeforces_bucket(1150), "1100")
        self.assertEqual(organize.resolve_codeforces_bucket(None), "Unrated")

    def test_header_and_digest_idempotency(self) -> None:
        code = "class Solution:\n    def twoSum(self, nums, target):\n        return [0, 1]\n"
        meta = {
            "title": "Two Sum",
            "problem_id": "1",
            "platform": "LeetCode",
            "difficulty": "Easy",
            "topic": "Arrays, Hashing",
            "language": "Python",
            "url": "https://leetcode.com/problems/two-sum/",
        }
        formatted = organize.format_solution_content(meta, code)
        self.assertIn("# Problem: Two Sum", formatted)
        self.assertEqual(organize.code_digest(formatted), organize.code_digest(code))


class TestSyncAndStats(unittest.TestCase):
    def test_sync_deduplication_in_temp_dir(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            orig_lc = sync.LEETCODE_DIR
            orig_cf = sync.CODEFORCES_DIR
            orig_stats_lc = stats.LEETCODE_DIR
            orig_stats_cf = stats.CODEFORCES_DIR
            orig_readme = stats.README_PATH
            orig_root = stats.REPO_ROOT
            orig_sync_root = sync.REPO_ROOT
            try:
                sync.REPO_ROOT = tmp_path
                sync.LEETCODE_DIR = tmp_path / "LeetCode"
                sync.CODEFORCES_DIR = tmp_path / "Codeforces"
                stats.LEETCODE_DIR = sync.LEETCODE_DIR
                stats.CODEFORCES_DIR = sync.CODEFORCES_DIR
                stats.REPO_ROOT = tmp_path
                stats.README_PATH = tmp_path / "README.md"
                stats.README_PATH.write_text(
                    "<!-- STATS:START -->\n<!-- STATS:END -->\n",
                    encoding="utf-8",
                )

                code = "def solve():\n    return 42\n"
                path1, changed1 = sync.sync_solution(
                    platform="leetcode",
                    problem_id="1",
                    title="Two Sum",
                    code=code,
                    difficulty="Easy",
                    tags=["Array", "Hash Table"],
                    auto_commit=False,
                )
                self.assertTrue(changed1)
                self.assertTrue(path1.exists())
                self.assertEqual(path1.parent.name, "Hashing")

                # Duplicate identical submission should be skipped
                path2, changed2 = sync.sync_solution(
                    platform="leetcode",
                    problem_id="1",
                    title="Two Sum",
                    code=code,
                    difficulty="Easy",
                    tags=["Array", "Hash Table"],
                    auto_commit=False,
                )
                self.assertFalse(changed2)
                self.assertEqual(path1, path2)

                computed = stats.compute_stats(fetch_remote=False)
                self.assertEqual(computed["total_synced"], 1)
                self.assertEqual(computed["leetcode_synced"], 1)
                self.assertEqual(computed["leetcode_difficulty"]["Easy"], 1)
            finally:
                sync.REPO_ROOT = orig_sync_root
                sync.LEETCODE_DIR = orig_lc
                sync.CODEFORCES_DIR = orig_cf
                stats.LEETCODE_DIR = orig_stats_lc
                stats.CODEFORCES_DIR = orig_stats_cf
                stats.REPO_ROOT = orig_root
                stats.README_PATH = orig_readme


if __name__ == "__main__":
    unittest.main()
