const ownerEl = document.getElementById("owner");
const repoEl = document.getElementById("repo");
const branchEl = document.getElementById("branch");
const tokenEl = document.getElementById("token");
const statusText = document.getElementById("status-text");
const manualBtn = document.getElementById("manual-sync-btn");
const pingBtn = document.getElementById("ping-btn");
const clearTokenBtn = document.getElementById("clear-token-btn");
const logsPre = document.getElementById("logs-pre");
const logsDetails = document.getElementById("logs-details");

const TOPIC_PRIORITY = [
  "Dynamic-Programming", "Backtracking", "Greedy", "Graphs", "Trees",
  "Binary-Search", "Sliding-Window", "Two-Pointers", "Bit-Manipulation",
  "Recursion", "Stack", "Queue", "Linked-List", "Hashing", "Strings", "Arrays",
];

const TAG_TO_FOLDER = {
  "dynamic programming": "Dynamic-Programming", memoization: "Dynamic-Programming",
  backtracking: "Backtracking", greedy: "Greedy", graph: "Graphs", graphs: "Graphs",
  "breadth-first search": "Graphs", "depth-first search": "Graphs",
  "shortest path": "Graphs", "topological sort": "Graphs", "union find": "Graphs",
  tree: "Trees", trees: "Trees", "binary tree": "Trees", "binary search tree": "Trees",
  trie: "Trees", "segment tree": "Trees", "binary search": "Binary-Search",
  "sliding window": "Sliding-Window", "two pointers": "Two-Pointers",
  "bit manipulation": "Bit-Manipulation", recursion: "Recursion",
  stack: "Stack", "monotonic stack": "Stack", queue: "Queue",
  "monotonic queue": "Queue", "priority queue": "Queue", "heap (priority queue)": "Queue",
  "linked list": "Linked-List", "hash table": "Hashing", hashing: "Hashing",
  string: "Strings", strings: "Strings", array: "Arrays", arrays: "Arrays",
  matrix: "Arrays", "prefix sum": "Arrays", sorting: "Arrays",
};

const LANG_EXT = {
  python: ".py", python3: ".py", cpp: ".cpp", "c++": ".cpp", c: ".c",
  java: ".java", javascript: ".js", typescript: ".ts", golang: ".go",
  go: ".go", rust: ".rs", csharp: ".cs", kotlin: ".kt", swift: ".swift",
};

function validateRepoConfig(owner, repo, branch) {
  const slugPattern = /^[a-zA-Z0-9._-]+$/;
  if (!slugPattern.test(owner) || owner === "." || owner === "..") {
    throw new Error("Invalid GitHub owner name.");
  }
  if (!slugPattern.test(repo) || repo === "." || repo === "..") {
    throw new Error("Invalid GitHub repository name.");
  }
  if (
    !branch ||
    branch.includes("..") ||
    branch.startsWith("/") ||
    branch.endsWith("/") ||
    /[\s~^:?*\[\\]/.test(branch)
  ) {
    throw new Error("Invalid GitHub branch name.");
  }
}

function setStatusMessage(kind, prefixText, messageText, codeText = "") {
  statusText.replaceChildren();
  if (prefixText) {
    const span = document.createElement("span");
    if (kind === "ok" || kind === "err") span.className = kind;
    span.textContent = prefixText;
    statusText.appendChild(span);
    statusText.appendChild(document.createTextNode(" "));
  }
  if (messageText) {
    statusText.appendChild(document.createTextNode(messageText));
  }
  if (codeText) {
    const codeEl = document.createElement("code");
    codeEl.textContent = codeText;
    statusText.appendChild(codeEl);
  }
}

function setCommitShaDisplay(shaVal, commitSha, commitUrl) {
  shaVal.replaceChildren();
  if (
    commitUrl &&
    commitSha !== "unchanged" &&
    commitUrl.startsWith("https://github.com/")
  ) {
    const link = document.createElement("a");
    link.href = commitUrl;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = commitSha.slice(0, 7);
    shaVal.appendChild(link);
  } else {
    shaVal.textContent = commitSha;
  }
}

function resolveExt(langSlug, languageName) {
  const s = String(langSlug || "").trim().toLowerCase();
  if (LANG_EXT[s]) return LANG_EXT[s];
  const n = String(languageName || "").trim().toLowerCase();
  if (LANG_EXT[n]) return LANG_EXT[n];
  if (n.includes("c++")) return ".cpp";
  return ".py";
}

function resolveTopic(tags) {
  const matched = new Set();
  for (const t of tags || []) {
    const f = TAG_TO_FOLDER[String(t).trim().toLowerCase()];
    if (f) matched.add(f);
  }
  for (const c of TOPIC_PRIORITY) {
    if (matched.has(c)) return c;
  }
  return "Miscellaneous";
}

function slugify(text) {
  return String(text).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "solution";
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64Utf8(b64) {
  const binary = atob(b64.replace(/\n/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function stripHeader(text, prefix) {
  const lines = text.split("\n");
  let idx = 0;
  while (idx < lines.length) {
    const t = lines[idx].trim();
    if (!t || t.startsWith(prefix)) idx += 1;
    else break;
  }
  return lines.slice(idx).join("\n").trim();
}

function setStep(elId, stateObj, fallbackText = "—") {
  const li = document.getElementById(elId);
  const dot = li.querySelector(".dot");
  const val = li.querySelector(".val");
  li.className = "";
  if (!stateObj) {
    dot.textContent = "○";
    val.textContent = fallbackText;
    return;
  }
  if (stateObj.ok) {
    li.className = "ok";
    dot.textContent = "✓";
  } else {
    li.className = "err";
    dot.textContent = "✕";
  }
  val.textContent = stateObj.detail || fallbackText;
}

function appendPopupLog(line) {
  const ts = new Date().toISOString().slice(11, 23);
  const formatted = `[${ts}] ${line}`;
  if (!logsPre.textContent || logsPre.textContent === "No events yet.") {
    logsPre.textContent = formatted;
  } else {
    logsPre.textContent += `\n${formatted}`;
  }
}

function renderPipeline(pipeline) {
  if (!pipeline) return;
  setStep("step-detected", pipeline.detected);
  setStep("step-fetched", pipeline.fetched);
  setStep("step-auth", pipeline.githubAuth);
  setStep("step-uploaded", pipeline.uploaded);

  const shaLi = document.getElementById("step-sha");
  const shaDot = shaLi.querySelector(".dot");
  const shaVal = shaLi.querySelector(".val");
  shaLi.className = "";
  if (pipeline.commitSha) {
    shaLi.className = "ok";
    shaDot.textContent = "✓";
    setCommitShaDisplay(shaVal, pipeline.commitSha, pipeline.commitUrl);
  } else {
    shaDot.textContent = "○";
    shaVal.textContent = "—";
  }

  if (Array.isArray(pipeline.logs) && pipeline.logs.length > 0) {
    logsPre.textContent = pipeline.logs.join("\n");
  }

  if (pipeline.error) {
    const stageLabel = pipeline.failedStage ? ` [${pipeline.failedStage}]` : "";
    setStatusMessage("err", `Error${stageLabel}:`, pipeline.error);
    logsDetails.open = true;
  } else if (pipeline.timestamp) {
    statusText.replaceChildren();
    const small = document.createElement("small");
    small.textContent = `Updated: ${pipeline.timestamp}`;
    statusText.appendChild(small);
  }
}

async function getEffectiveToken() {
  const typed = tokenEl.value.trim();
  if (typed) return typed;
  const { githubToken } = await chrome.storage.local.get("githubToken");
  return githubToken || "";
}

async function runDirectSyncFromPopup() {
  const owner = ownerEl.value.trim() || "aadvikgemini";
  const repo = repoEl.value.trim() || "DSA";
  const branch = branchEl.value.trim() || "main";
  validateRepoConfig(owner, repo, branch);

  const token = await getEffectiveToken();
  if (!token) {
    throw new Error("GitHub PAT is not configured. Enter your PAT and click Save Settings.");
  }

  appendPopupLog("Direct popup sync started (bypassing unreachable SW)");
  const tabs = await chrome.tabs.query({ url: "https://leetcode.com/*" });
  const sortedTabs = [...tabs].sort((a, b) => Number(b.active) - Number(a.active));
  if (!sortedTabs.length) {
    throw new Error("No open leetcode.com tab found. Open your LeetCode submission tab and retry.");
  }

  let payload = null;
  let lastTabErr = "";
  for (const tab of sortedTabs) {
    if (!tab.id) continue;
    appendPopupLog(`Querying LeetCode tab: ${tab.url?.split("?")[0] || "tab"}`);
    const res = await new Promise((resolve) => {
      chrome.tabs.sendMessage(tab.id, { type: "FETCH_LATEST_ACCEPTED_FROM_PAGE" }, (r) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message, noReceiver: true });
          return;
        }
        resolve(r || { ok: false, error: "Empty response from content script" });
      });
    });
    if (res.ok && res.payload) {
      payload = res.payload;
      break;
    }
    lastTabErr = res.error || "Unknown tab error";
    if (!res.noReceiver) break;
  }

  if (!payload) {
    throw new Error(
      `Could not fetch from LeetCode tab (${lastTabErr}). Refresh the LeetCode tab (Cmd+R) and retry.`
    );
  }

  if (payload.statusCode !== 10 && payload.statusDisplay !== "Accepted") {
    throw new Error(
      `Submission #${payload.submissionId} is not Accepted (status: ${payload.statusDisplay || payload.statusCode || "unknown"}).`
    );
  }

  setStep("step-detected", { ok: true, detail: `Submission #${payload.submissionId} (${payload.question.title})` });
  setStep("step-fetched", { ok: true, detail: `${payload.language} (${payload.code.length} chars)` });
  appendPopupLog(`Submission fetched: ${payload.language} (${payload.code.length} chars)`);

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const repoResp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers: ghHeaders });
  if (!repoResp.ok) {
    const errText = (await repoResp.text()).slice(0, 180);
    setStep("step-auth", { ok: false, detail: `HTTP ${repoResp.status}` });
    throw new Error(`GitHub repo check failed (HTTP ${repoResp.status}): ${errText}`);
  }
  const repoJson = await repoResp.json();
  if (repoJson.permissions && repoJson.permissions.push === false) {
    setStep("step-auth", { ok: false, detail: "Read-only token" });
    throw new Error("GitHub PAT has read-only access. Grant 'Contents: Read and write'.");
  }
  setStep("step-auth", { ok: true, detail: `${owner}/${repo} (${branch})` });
  appendPopupLog(`GitHub authentication verified for ${owner}/${repo}@${branch}`);

  const topicFolder = resolveTopic(payload.question.tags);
  const ext = resolveExt(payload.langSlug, payload.language);
  const prefix = ext === ".py" ? "#" : "//";
  const num = String(payload.question.id || "").trim();
  const padded = /^\d+$/.test(num) ? num.padStart(4, "0") : slugify(num);
  const filename = `${padded}-${slugify(payload.question.slug || payload.question.title)}${ext}`;
  const repoPath = `LeetCode/${topicFolder}/${filename}`;
  const topicText = (payload.question.tags || []).join(", ") || topicFolder;
  const content = [
    `${prefix} Problem: ${payload.question.title}`,
    `${prefix} Problem ID: ${payload.question.id}`,
    `${prefix} Platform: LeetCode`,
    `${prefix} Difficulty: ${payload.question.difficulty}`,
    `${prefix} Topic: ${topicText}`,
    `${prefix} Language: ${payload.language}`,
    `${prefix} Link: https://leetcode.com/problems/${payload.question.slug}/`,
    `${prefix} Submission ID: ${payload.submissionId}`,
    "",
    String(payload.code).trimEnd(),
    "",
  ].join("\n");

  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${repoPath}`;
  appendPopupLog(`Upload request started: ${repoPath}`);
  let existingSha = undefined;
  const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers: ghHeaders });
  if (getResp.ok) {
    const existingJson = await getResp.json();
    existingSha = existingJson.sha;
    if (stripHeader(fromBase64Utf8(existingJson.content || ""), prefix) === stripHeader(content, prefix)) {
      setStep("step-uploaded", { ok: true, detail: `Already up to date: ${repoPath}` });
      appendPopupLog(`Skipped upload (identical code): ${repoPath}`);
      return { status: "skipped", path: repoPath };
    }
  } else if (getResp.status !== 404) {
    throw new Error(`GitHub GET failed (HTTP ${getResp.status})`);
  }

  const commitMsg = `feat(leetcode): add ${filename.replace(/\.[^.]+$/, "")} (${payload.question.difficulty}) [${topicFolder}]`;
  const putResp = await fetch(apiUrl, {
    method: "PUT",
    headers: ghHeaders,
    body: JSON.stringify({
      message: commitMsg,
      content: toBase64Utf8(content),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });
  if (!putResp.ok) {
    const errText = (await putResp.text()).slice(0, 200);
    setStep("step-uploaded", { ok: false, detail: `HTTP ${putResp.status}` });
    throw new Error(`GitHub PUT failed (HTTP ${putResp.status}): ${errText}`);
  }

  const putJson = await putResp.json();
  const commitSha = putJson?.commit?.sha || "";
  const commitUrl = putJson?.commit?.html_url || "";
  setStep("step-uploaded", { ok: true, detail: repoPath });
  const shaLi = document.getElementById("step-sha");
  shaLi.className = "ok";
  shaLi.querySelector(".dot").textContent = "✓";
  setCommitShaDisplay(shaLi.querySelector(".val"), commitSha, commitUrl);
  appendPopupLog(`Upload completed: ${repoPath} (${commitSha.slice(0, 7)})`);
  return { status: "synced", path: repoPath, commitSha, commitUrl };
}

async function loadState() {
  const data = await chrome.storage.local.get([
    "githubOwner",
    "githubRepo",
    "githubBranch",
    "githubToken",
    "syncPipeline",
    "retryQueue",
  ]);
  ownerEl.value = data.githubOwner || "aadvikgemini";
  repoEl.value = data.githubRepo || "DSA";
  branchEl.value = data.githubBranch || "main";
  // Never prefill raw PAT into DOM input; indicate saved state via placeholder.
  tokenEl.value = "";
  tokenEl.placeholder = data.githubToken
    ? "Token saved (enter new PAT to replace)"
    : "github_pat_...";

  if (data.syncPipeline) {
    renderPipeline(data.syncPipeline);
  } else {
    statusText.textContent = "Save settings, click Test GitHub, then click Sync Latest Accepted Submission.";
  }

  if (data.retryQueue?.length) {
    const br = document.createElement("br");
    const small = document.createElement("small");
    small.textContent = `Queued for retry: ${data.retryQueue.length}`;
    statusText.appendChild(br);
    statusText.appendChild(small);
  }
}

document.getElementById("config-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const owner = ownerEl.value.trim();
  const repo = repoEl.value.trim();
  const branch = branchEl.value.trim() || "main";
  try {
    validateRepoConfig(owner, repo, branch);
  } catch (err) {
    setStatusMessage("err", "Validation error:", err.message);
    return;
  }

  const updates = { githubOwner: owner, githubRepo: repo, githubBranch: branch };
  const typedToken = tokenEl.value.trim();
  if (typedToken) {
    updates.githubToken = typedToken;
    tokenEl.value = "";
    tokenEl.placeholder = "Token saved (enter new PAT to replace)";
  }
  await chrome.storage.local.set(updates);
  setStatusMessage("ok", "Settings saved locally.", "");
});

clearTokenBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove(["githubToken"]);
  tokenEl.value = "";
  tokenEl.placeholder = "github_pat_...";
  setStatusMessage("ok", "Stored GitHub PAT cleared.", "");
});

pingBtn.addEventListener("click", () => {
  appendPopupLog("Popup PING sent to background service worker");
  logsDetails.open = true;
  chrome.runtime.sendMessage({ type: "PING" }, (response) => {
    const runtimeErr = chrome.runtime.lastError ? chrome.runtime.lastError.message : null;
    if (runtimeErr) {
      appendPopupLog(`PING failed: ${runtimeErr}`);
      setStatusMessage(
        "err",
        "Service worker unreachable:",
        `${runtimeErr}. (Remove & re-add unpacked folder on chrome://extensions if needed; Manual Sync still works directly.)`
      );
      return;
    }
    if (!response?.ok) {
      appendPopupLog(`PING invalid response: ${JSON.stringify(response)}`);
      setStatusMessage("err", "Service worker returned unexpected response.", "");
      return;
    }
    appendPopupLog(`PING OK (worker v${response.version})`);
    setStatusMessage("ok", `Message channel OK (worker v${response.version}).`, "");
  });
});

document.getElementById("test-btn").addEventListener("click", async () => {
  const owner = ownerEl.value.trim();
  const repo = repoEl.value.trim();
  const branch = branchEl.value.trim() || "main";
  try {
    validateRepoConfig(owner, repo, branch);
  } catch (err) {
    setStatusMessage("err", "Validation error:", err.message);
    return;
  }

  const token = await getEffectiveToken();
  if (!token) {
    setStatusMessage("err", "Please enter and save a GitHub PAT first.", "");
    return;
  }
  statusText.textContent = "Testing GitHub authentication, write access, and branch...";
  try {
    const resp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (!resp.ok) {
      const errBody = (await resp.text()).slice(0, 200);
      setStep("step-auth", { ok: false, detail: `HTTP ${resp.status}` });
      setStatusMessage("err", `GitHub returned HTTP ${resp.status}:`, errBody);
      return;
    }
    const repoJson = await resp.json();
    if (repoJson.permissions && repoJson.permissions.push === false) {
      setStep("step-auth", { ok: false, detail: "Read-only token" });
      setStatusMessage("err", "Token has read-only access.", "Grant 'Contents: Read and write'.");
      return;
    }

    const branchResp = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
        },
      }
    );
    if (!branchResp.ok) {
      setStep("step-auth", { ok: false, detail: `Branch '${branch}' not found` });
      setStatusMessage("err", `Branch '${branch}' not found`, `(HTTP ${branchResp.status}).`);
      return;
    }

    setStep("step-auth", { ok: true, detail: `Connected to ${owner}/${repo} (${branch})` });
    setStatusMessage("ok", `GitHub auth, write access, and branch '${branch}' verified.`, "");
  } catch (err) {
    setStep("step-auth", { ok: false, detail: err.message });
    setStatusMessage("err", "Network error:", err.message);
  }
});

manualBtn.addEventListener("click", () => {
  const sentAt = new Date().toISOString().slice(11, 23);
  manualBtn.disabled = true;
  manualBtn.textContent = "Syncing latest accepted submission...";
  statusText.textContent = "Sending sync request...";
  logsPre.textContent = `[${sentAt}] Popup request sent`;
  logsDetails.open = true;

  chrome.runtime.sendMessage({ type: "SYNC_LATEST_ACCEPTED", sentAt }, (response) => {
    const runtimeErr = chrome.runtime.lastError ? chrome.runtime.lastError.message : null;

    if (runtimeErr || !response) {
      appendPopupLog(`SW messaging failed (${runtimeErr || "no response"}); running direct popup sync...`);
      runDirectSyncFromPopup()
        .then((res) => {
          manualBtn.disabled = false;
          manualBtn.textContent = "Sync Latest Accepted Submission";
          if (res.status === "skipped") {
            setStatusMessage("ok", "Already synced:", "", res.path);
          } else {
            setStatusMessage("ok", "Uploaded:", "", res.path);
          }
        })
        .catch((err) => {
          manualBtn.disabled = false;
          manualBtn.textContent = "Sync Latest Accepted Submission";
          const msg = err instanceof Error ? err.message : String(err);
          appendPopupLog(`Direct sync error: ${msg}`);
          setStatusMessage("err", "Sync failed:", msg);
        });
      return;
    }

    manualBtn.disabled = false;
    manualBtn.textContent = "Sync Latest Accepted Submission";
    chrome.storage.local.get("syncPipeline", ({ syncPipeline }) => {
      if (syncPipeline) renderPipeline(syncPipeline);
      if (!response.ok) {
        const stageTag = response.stage ? ` [${response.stage}]` : "";
        const errText = response.error || syncPipeline?.error || "Background handler returned ok: false.";
        setStatusMessage("err", `Sync failed${stageTag}:`, errText);
        return;
      }
      if (response.result?.status === "skipped") {
        setStatusMessage("ok", "Already synced:", "", response.result.path);
      } else {
        setStatusMessage("ok", "Uploaded:", "", response.result.path);
      }
    });
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.syncPipeline?.newValue) {
    renderPipeline(changes.syncPipeline.newValue);
  }
});

loadState();
