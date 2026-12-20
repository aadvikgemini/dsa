# Contributing & Commit Philosophy

This repository is a personal, genuine record of Data Structures, Algorithms, and Competitive Programming progress.

## Commit Philosophy

- **Real solutions only:** Commits represent genuinely solved problems, algorithmic improvements, refactoring, or documentation updates.
- **No artificial activity:** Never create empty commits, placeholder commits, or automated noise just to inflate contribution graphs.
- **Preserve correctness:** Synced solutions retain the exact accepted algorithm. Comments, complexity notes, and metadata headers are added cleanly without altering logic.

## File Naming & Metadata Standard

### LeetCode
```text
LeetCode/<Topic>/<4-digit-id>-<kebab-case-slug>.py
```
Example: `LeetCode/Arrays/0001-two-sum.py`

### Codeforces
```text
Codeforces/<Rating-or-Unrated>/<contestId><index>-<kebab-case-slug>.py
```
Example: `Codeforces/800/0004A-watermelon.py`

### Metadata Header
Every solution file includes a standardized header block:

```python
# Problem: Two Sum
# Problem ID: 1
# Platform: LeetCode
# Difficulty: Easy
# Topic: Arrays, Hashing
# Language: Python
# Time Complexity: O(n)
# Space Complexity: O(n)
# Link: https://leetcode.com/problems/two-sum/
```

## Commit Message Convention

- `feat(leetcode): add 0001-two-sum (Easy) [Arrays]`
- `feat(codeforces): add 0004A-watermelon (800)`
- `docs(readme): update repository statistics`
- `chore(scripts): improve topic mapping`
