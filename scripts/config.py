"""Central configuration for the DSA portfolio and automation scripts."""

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

GITHUB_USERNAME = "aadvikgemini"
REPO_NAME = "DSA"
LEETCODE_USERNAME = "Aadvik_Gemini"
CODEFORCES_HANDLE = "AadvikGemini__"

LEETCODE_PROFILE_URL = f"https://leetcode.com/u/{LEETCODE_USERNAME}/"
CODEFORCES_PROFILE_URL = f"https://codeforces.com/profile/{CODEFORCES_HANDLE}"
GITHUB_PROFILE_URL = f"https://github.com/{GITHUB_USERNAME}"
REPO_URL = f"https://github.com/{GITHUB_USERNAME}/{REPO_NAME}"

LEETCODE_DIR = REPO_ROOT / "LeetCode"
CODEFORCES_DIR = REPO_ROOT / "Codeforces"
README_PATH = REPO_ROOT / "README.md"

SOLUTION_EXTENSIONS = {".py", ".cpp", ".cc", ".java", ".js", ".ts", ".go", ".rs"}

# Ordered from most specific algorithmic paradigm to general data structures.
TOPIC_PRIORITY = [
    "Dynamic-Programming",
    "Backtracking",
    "Greedy",
    "Graphs",
    "Trees",
    "Binary-Search",
    "Sliding-Window",
    "Two-Pointers",
    "Bit-Manipulation",
    "Recursion",
    "Stack",
    "Queue",
    "Linked-List",
    "Hashing",
    "Strings",
    "Arrays",
]

TAG_TO_FOLDER = {
    "dynamic programming": "Dynamic-Programming",
    "memoization": "Dynamic-Programming",
    "backtracking": "Backtracking",
    "greedy": "Greedy",
    "graph": "Graphs",
    "graphs": "Graphs",
    "breadth-first search": "Graphs",
    "depth-first search": "Graphs",
    "shortest path": "Graphs",
    "topological sort": "Graphs",
    "union find": "Graphs",
    "minimum spanning tree": "Graphs",
    "tree": "Trees",
    "trees": "Trees",
    "binary tree": "Trees",
    "binary search tree": "Trees",
    "trie": "Trees",
    "segment tree": "Trees",
    "binary indexed tree": "Trees",
    "binary search": "Binary-Search",
    "sliding window": "Sliding-Window",
    "two pointers": "Two-Pointers",
    "bit manipulation": "Bit-Manipulation",
    "bitmask": "Bit-Manipulation",
    "recursion": "Recursion",
    "divide and conquer": "Recursion",
    "stack": "Stack",
    "monotonic stack": "Stack",
    "queue": "Queue",
    "monotonic queue": "Queue",
    "priority queue": "Queue",
    "heap (priority queue)": "Queue",
    "linked list": "Linked-List",
    "doubly-linked list": "Linked-List",
    "hash table": "Hashing",
    "hashing": "Hashing",
    "hash function": "Hashing",
    "string": "Strings",
    "strings": "Strings",
    "string matching": "Strings",
    "array": "Arrays",
    "arrays": "Arrays",
    "matrix": "Arrays",
    "prefix sum": "Arrays",
    "sorting": "Arrays",
}

README_TOPICS = [
    ("Arrays", "LeetCode/Arrays"),
    ("Strings", "LeetCode/Strings"),
    ("Hashing", "LeetCode/Hashing"),
    ("Two Pointers", "LeetCode/Two-Pointers"),
    ("Sliding Window", "LeetCode/Sliding-Window"),
    ("Binary Search", "LeetCode/Binary-Search"),
    ("Recursion", "LeetCode/Recursion"),
    ("Linked Lists", "LeetCode/Linked-List"),
    ("Stacks", "LeetCode/Stack"),
    ("Queues", "LeetCode/Queue"),
    ("Trees", "LeetCode/Trees"),
    ("Graphs", "LeetCode/Graphs"),
    ("Greedy Algorithms", "LeetCode/Greedy"),
    ("Backtracking", "LeetCode/Backtracking"),
    ("Dynamic Programming", "LeetCode/Dynamic-Programming"),
    ("Bit Manipulation", "LeetCode/Bit-Manipulation"),
]

CODEFORCES_BUCKETS = ["800", "900", "1000", "1100", "1200", "1300", "1400", "Unrated"]
