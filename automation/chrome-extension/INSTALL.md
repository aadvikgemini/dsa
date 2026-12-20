# Installing DSA GitHub Sync in Google Chrome (macOS)

This guide explains how to validate, load, configure, and test the **DSA GitHub Sync** Chrome extension on macOS.

---

## Optional Pre-Check (Run Before Loading in Chrome)

From the root of your `DSA` repository in Terminal, run:

```bash
python3 scripts/validate_extension.py
```

You should see:
`Extension validation PASSED: manifest.json, all referenced files, icons, and JS syntax are valid.`

---

## Step 1: Open Chrome Extensions

1. Open **Google Chrome**.
2. Type `chrome://extensions/` in the address bar and press **Return** (or click **Window → Extensions** in the top menu bar).

---

## Step 2: Enable Developer Mode

1. Look at the **top-right corner** of the `chrome://extensions/` page.
2. Toggle **Developer mode** to **ON** (blue).
3. New buttons will appear at the top-left: **Load unpacked**, **Pack extension**, and **Update**.

---

## Step 3: Click "Load unpacked"

Click the **Load unpacked** button at the top-left of `chrome://extensions/`. A macOS folder-picker window will open.

---

## Step 4 & 5: Select the `chrome-extension` Folder Correctly on macOS

> **Important macOS Folder Picker Behavior:**
> Chrome's **Load unpacked** dialog only accepts a **folder**, not a file. When you open `chrome-extension/`, all files inside it (`manifest.json`, `background.js`, etc.) appear **grayed out**. That is normal macOS behavior — do **not** try to click `manifest.json`, and do **not** double-click into `icons/`.

Use either of these two reliable methods:

### Method A: Click the Folder Once (Recommended)
1. Navigate to `DSA` → `automation`.
2. **Single-click** `chrome-extension` (so `chrome-extension` is highlighted, without opening inside it).
3. Click the **Select** button in the bottom-right corner of the dialog.

### Method B: If You Are Already Inside `chrome-extension`
1. Make sure the folder title at the top of the picker says `chrome-extension` (and you see grayed-out `manifest.json`, `background.js`, etc., with **nothing** highlighted inside).
2. Simply click **Select** in the bottom-right corner.

### Method C: Paste the Path Directly (`Cmd + Shift + G`)
1. Inside the macOS **Load unpacked** dialog, press **`Cmd + Shift + G`**.
2. Paste the full path to `DSA/automation/chrome-extension` and press **Return**.
3. Click **Select**.

---

## Step 6: Handling Chrome Errors

| Chrome Error | Cause | Fix |
| :--- | :--- | :--- |
| **`Manifest file is missing or unreadable`** | You accidentally selected `automation/` or `icons/` instead of `chrome-extension/`. | Click **Load unpacked** again and select the `chrome-extension` folder specifically (where `manifest.json` lives). |
| **Extension card shows an `Errors` button** | Cached old version or permission issue. | Click the **Reload (↻)** icon on the extension card, or run `python3 scripts/validate_extension.py` to check for missing files/syntax errors. |
| **Popup says `GitHub returned HTTP 401/403/404`** | Missing or under-scoped GitHub PAT, or repo `aadvikgemini/DSA` not created/pushed yet. | Ensure `https://github.com/aadvikgemini/DSA` exists on GitHub and your fine-grained PAT has **Contents: Read and write** on `DSA`. |

---

## Step 7: Verify Installation

1. On `chrome://extensions/`, you should see a card titled **DSA GitHub Sync (LeetCode)** `1.0.0` with **no** `Errors` button.
2. Click the **Puzzle piece (Extensions)** icon in Chrome's top-right toolbar and **Pin** **DSA GitHub Sync**.
3. Click the pinned icon to open the popup, enter your GitHub PAT (`github_pat_...`), click **Save Settings**, and click **Test Connection**.
   - Expected message: `Connected to aadvikgemini/DSA successfully.`

---

## Step 8: Test LeetCode-to-GitHub Synchronization

1. Open [LeetCode](https://leetcode.com) in Chrome and make sure you are signed in.
2. Open any problem (e.g., **1. Two Sum**).
3. If the tab was already open before you installed the extension, refresh the tab (**`Cmd + R`**).
4. Submit an **Accepted** Python solution.
5. Wait 2–5 seconds, then:
   - Click the **DSA GitHub Sync** toolbar icon — it will show `Last synced: Two Sum → LeetCode/Arrays/0001-two-sum.py` (or `Hashing`).
   - Open `https://github.com/aadvikgemini/DSA` and confirm the new commit appears.
