# Setup & Automation Guide (macOS + Chrome + GitHub)

This guide walks you through connecting your `DSA` repository to GitHub, installing the Chrome extension on macOS, verifying your first automatic LeetCode sync, and troubleshooting common issues.

---

## Architecture Overview

- **LeetCode Sync (`automation/chrome-extension/`):** Runs in Chrome on `leetcode.com/problems/*`. It detects `Accepted` submissions, fetches your exact accepted code and problem tags via LeetCode's GraphQL endpoint using your active browser session, and commits directly to GitHub via the GitHub REST API.
- **Statistics & README (`scripts/stats.py` + `.github/workflows/update-stats.yml`):** Automatically recalculates topic counts, difficulty breakdowns, and featured solutions whenever a solution is pushed.
- **Manual / Codeforces CLI (`scripts/sync.py`):** Lets you add Codeforces or local Python solutions with standardized metadata headers and duplicate detection.

---

## Step 1: Create and Push the GitHub Repository

1. Go to [GitHub New Repository](https://github.com/new) while signed in as `aadvikgemini`.
2. Set **Repository name** to `DSA`.
3. Choose **Public** (so your portfolio and contribution graph are visible).
4. Do **not** initialize with a README, `.gitignore`, or license (they are already in your local `DSA` folder).
5. In your Mac Terminal, inside the `DSA` directory, push the repository:

```bash
git remote add origin https://github.com/aadvikgemini/DSA.git
git push -u origin main
```

*(If you use GitHub CLI `gh`, you can run `gh repo create aadvikgemini/DSA --public --source=. --push` instead.)*

---

## Step 2: Create a Fine-Grained GitHub Personal Access Token (PAT)

1. Open GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Name it `DSA-LeetCode-Sync`.
3. Set **Repository access** to **Only select repositories** → select `aadvikgemini/DSA`.
4. Under **Repository permissions**, grant:
   - **Contents:** `Read and write`
   - **Metadata:** `Read-only` (selected automatically)
5. Click **Generate token** and copy the token (`github_pat_...`).

> **Security Note:** Never commit this token to Git or paste it into code. It is stored locally inside Chrome's extension storage (`chrome.storage.local`).

---

## Step 3: Install the Chrome Extension on macOS

1. Open **Google Chrome** on your Mac.
2. Navigate to `chrome://extensions/`.
3. Toggle **Developer mode** ON (top-right corner).
4. Click **Load unpacked** (top-left).
5. Select the `DSA/automation/chrome-extension` folder.
6. Pin **DSA GitHub Sync** to your Chrome toolbar.

---

## Step 4: Configure & Test the Connection

1. Click the **DSA GitHub Sync** icon in Chrome.
2. Verify the fields:
   - **GitHub Username:** `aadvikgemini`
   - **Repository Name:** `DSA`
   - **Branch:** `main`
   - **GitHub Personal Access Token:** paste your `github_pat_...`
3. Click **Save Settings**.
4. Click **Test Connection** — you should see:
   `Connected to aadvikgemini/DSA successfully.`

---

## Step 5: Verify Automatic Sync End-to-End

1. Sign in to [LeetCode](https://leetcode.com) in Chrome.
2. Open any problem (for example, **1. Two Sum**).
3. Submit a **wrong** solution first (optional check) — verify nothing is pushed to GitHub.
4. Submit an **Accepted** Python solution.
5. Within 2–5 seconds:
   - Click the extension icon to see `Last synced: Two Sum → LeetCode/Arrays/0001-two-sum.py`.
   - Open `https://github.com/aadvikgemini/DSA` and verify the new commit (`feat(leetcode): add 0001-two-sum (Easy) [Arrays]`).
   - Check the **Actions** tab on GitHub to confirm `Update DSA Statistics` updates `README.md`.
   - Check your GitHub profile contribution graph (`https://github.com/aadvikgemini`) to confirm the qualifying commit appears.

---

## Step 6: Syncing Codeforces or Local Solutions via CLI

To add a Codeforces solution from your Mac Terminal:

```bash
python3 scripts/sync.py add \
  --platform codeforces \
  --id 4A \
  --contest-id 4 \
  --index A \
  --rating 800 \
  --title "Watermelon" \
  --file path/to/watermelon.py \
  --url "https://codeforces.com/problemset/problem/4/A" \
  --commit
```

To manually refresh `README.md` statistics (including fetching public Codeforces/LeetCode API stats):

```bash
python3 scripts/sync.py stats --remote
```

---

## Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `GitHub returned HTTP 401/403` | Token expired or missing `Contents: Read and write` | Regenerate fine-grained PAT for `aadvikgemini/DSA` with `Contents: Read and write` and click **Save Settings**. |
| `GitHub returned HTTP 404` | Repo `aadvikgemini/DSA` not created yet or wrong branch | Create `aadvikgemini/DSA` on GitHub and push `main` first. |
| Accepted submission didn't sync | Extension loaded after tab was already open | Refresh the LeetCode problem tab (`Cmd + R`) after installing/reloading the extension. |
| Network offline during submit | Temporary connection drop | The extension automatically queues failed syncs and retries via `chrome.alarms` every 2–5 minutes. |
| Duplicate submission | Submitting identical code twice | The extension and `scripts/sync.py` compare submission IDs and code hashes and skip unchanged duplicates. |
