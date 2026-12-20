const TOPIC_PRIORITY = [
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
];

const TAG_TO_FOLDER = {
  "dynamic programming": "Dynamic-Programming",
  memoization: "Dynamic-Programming",
  backtracking: "Backtracking",
  greedy: "Greedy",
  graph: "Graphs",
  graphs: "Graphs",
  "breadth-first search": "Graphs",
  "depth-first search": "Graphs",
  "shortest path": "Graphs",
  "topological sort": "Graphs",
  "union find": "Graphs",
  "minimum spanning tree": "Graphs",
  tree: "Trees",
  trees: "Trees",
  "binary tree": "Trees",
  "binary search tree": "Trees",
  trie: "Trees",
  "segment tree": "Trees",
  "binary indexed tree": "Trees",
  "binary search": "Binary-Search",
  "sliding window": "Sliding-Window",
  "two pointers": "Two-Pointers",
  "bit manipulation": "Bit-Manipulation",
  bitmask: "Bit-Manipulation",
  recursion: "Recursion",
  "divide and conquer": "Recursion",
  stack: "Stack",
  "monotonic stack": "Stack",
  queue: "Queue",
  "monotonic queue": "Queue",
  "priority queue": "Queue",
  "heap (priority queue)": "Queue",
  "linked list": "Linked-List",
  "doubly-linked list": "Linked-List",
  "hash table": "Hashing",
  hashing: "Hashing",
  "hash function": "Hashing",
  string: "Strings",
  strings: "Strings",
  "string matching": "Strings",
  array: "Arrays",
  arrays: "Arrays",
  matrix: "Arrays",
  "prefix sum": "Arrays",
  sorting: "Arrays",
};

const LANG_EXT = {
  python: ".py",
  python3: ".py",
  cpp: ".cpp",
  c: ".c",
  java: ".java",
  javascript: ".js",
  typescript: ".ts",
  golang: ".go",
  rust: ".rs",
};

function resolveTopicFolder(tags) {
  const matched = new Set();
  for (const tag of tags || []) {
    const folder = TAG_TO_FOLDER[String(tag).trim().toLowerCase()];
    if (folder) matched.add(folder);
  }
  for (const candidate of TOPIC_PRIORITY) {
    if (matched.has(candidate)) return candidate;
  }
  return "Miscellaneous";
}

function slugify(text) {
  return (
    String(text)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "solution"
  );
}

function formatFilename(question, langSlug) {
  const num = String(question.id || "").trim();
  const padded = /^\d+$/.test(num) ? num.padStart(4, "0") : slugify(num);
  const ext = LANG_EXT[String(langSlug || "").toLowerCase()] || ".py";
  return `${padded}-${slugify(question.slug || question.title)}${ext}`;
}

function buildFileContent(payload, topicFolder) {
  const { question, language, langSlug, code, submissionId } = payload;
  const ext = LANG_EXT[String(langSlug || "").toLowerCase()] || ".py";
  const prefix = ext === ".py" ? "#" : "//";
  const topicText = (question.tags || []).join(", ") || topicFolder;
  const header = [
    `${prefix} Problem: ${question.title}`,
    `${prefix} Problem ID: ${question.id}`,
    `${prefix} Platform: LeetCode`,
    `${prefix} Difficulty: ${question.difficulty}`,
    `${prefix} Topic: ${topicText}`,
    `${prefix} Language: ${language}`,
    `${prefix} Link: https://leetcode.com/problems/${question.slug}/`,
    `${prefix} Submission ID: ${submissionId}`,
  ].join("\n");

  return `${header}\n\n${String(code).trimEnd()}\n`;
}

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

function fromBase64Utf8(b64) {
  const binary = atob(b64.replace(/\n/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function stripHeader(text, prefix = "#") {
  const lines = text.split("\n");
  let idx = 0;
  while (idx < lines.length) {
    const trimmed = lines[idx].trim();
    if (!trimmed || trimmed.startsWith(prefix)) {
      idx += 1;
    } else {
      break;
    }
  }
  return lines.slice(idx).join("\n").trim();
}

async function getConfig() {
  const data = await chrome.storage.local.get([
    "githubToken",
    "githubOwner",
    "githubRepo",
    "githubBranch",
    "syncedSubmissions",
    "retryQueue",
  ]);
  return {
    token: data.githubToken || "",
    owner: data.githubOwner || "aadvikgemini",
    repo: data.githubRepo || "DSA",
    branch: data.githubBranch || "main",
    syncedSubmissions: data.syncedSubmissions || {},
    retryQueue: data.retryQueue || [],
  };
}

async function githubRequest(url, token, options = {}) {
  const resp = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {}),
    },
  });
  return resp;
}

async function pushToGitHubWithRetry(payload, maxAttempts = 3) {
  const cfg = await getConfig();
  if (!cfg.token) {
    throw new Error("GitHub token not configured. Open the extension popup to set your PAT.");
  }

  if (cfg.syncedSubmissions[payload.submissionId]) {
    return { status: "skipped", reason: "already_synced" };
  }

  const topicFolder = resolveTopicFolder(payload.question.tags);
  const filename = formatFilename(payload.question, payload.langSlug);
  const repoPath = `LeetCode/${topicFolder}/${filename}`;
  const content = buildFileContent(payload, topicFolder);
  const apiUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${repoPath}`;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      let existingSha = undefined;
      const getResp = await githubRequest(`${apiUrl}?ref=${encodeURIComponent(cfg.branch)}`, cfg.token);
      if (getResp.ok) {
        const existingJson = await getResp.json();
        existingSha = existingJson.sha;
        const existingCode = stripHeader(fromBase64Utf8(existingJson.content || ""));
        const newCode = stripHeader(content);
        if (existingCode === newCode) {
          cfg.syncedSubmissions[payload.submissionId] = Date.now();
          await chrome.storage.local.set({ syncedSubmissions: cfg.syncedSubmissions });
          return { status: "skipped", reason: "identical_code", path: repoPath };
        }
      } else if (getResp.status !== 404) {
        throw new Error(`GitHub GET failed with HTTP ${getResp.status}`);
      }

      const commitMsg = `feat(leetcode): add ${filename.replace(/\.[^.]+$/, "")} (${payload.question.difficulty}) [${topicFolder}]`;
      const putResp = await githubRequest(apiUrl, cfg.token, {
        method: "PUT",
        body: JSON.stringify({
          message: commitMsg,
          content: toBase64Utf8(content),
          branch: cfg.branch,
          ...(existingSha ? { sha: existingSha } : {}),
        }),
      });

      if (putResp.ok) {
        cfg.syncedSubmissions[payload.submissionId] = Date.now();
        await chrome.storage.local.set({
          syncedSubmissions: cfg.syncedSubmissions,
          lastSync: {
            status: "success",
            path: repoPath,
            title: payload.question.title,
            timestamp: new Date().toISOString(),
          },
        });
        return { status: "synced", path: repoPath };
      }

      if (putResp.status >= 400 && putResp.status < 500 && putResp.status !== 409 && putResp.status !== 429) {
        const errText = await putResp.text();
        throw new Error(`GitHub PUT failed (${putResp.status}): ${errText}`);
      }
      throw new Error(`Transient GitHub error (${putResp.status})`);
    } catch (err) {
      if (attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
    }
  }
}

async function enqueueRetry(payload, errorMessage) {
  const { retryQueue = [] } = await chrome.storage.local.get("retryQueue");
  const exists = retryQueue.some((item) => item.submissionId === payload.submissionId);
  if (!exists) {
    retryQueue.push(payload);
  }
  await chrome.storage.local.set({
    retryQueue,
    lastSync: {
      status: "error",
      title: payload.question?.title || "Unknown",
      error: errorMessage,
      timestamp: new Date().toISOString(),
    },
  });
  chrome.alarms.create("dsa_retry_sync", { delayInMinutes: 2 });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SYNC_ACCEPTED_SUBMISSION") {
    pushToGitHubWithRetry(message.payload)
      .then((res) => sendResponse({ ok: true, result: res }))
      .catch(async (err) => {
        const errMsg = err instanceof Error ? err.message : String(err);
        await enqueueRetry(message.payload, errMsg);
        sendResponse({ ok: false, error: errMsg });
      });
    return true;
  }

  if (message?.type === "SYNC_ERROR") {
    chrome.storage.local.set({
      lastSync: {
        status: "error",
        title: "LeetCode Fetch",
        error: message.error,
        timestamp: new Date().toISOString(),
      },
    });
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "dsa_retry_sync") return;
  const { retryQueue = [] } = await chrome.storage.local.get("retryQueue");
  if (!retryQueue.length) return;

  const remaining = [];
  for (const item of retryQueue) {
    try {
      await pushToGitHubWithRetry(item, 2);
    } catch (_) {
      remaining.push(item);
    }
  }
  await chrome.storage.local.set({ retryQueue: remaining });
  if (remaining.length > 0) {
    chrome.alarms.create("dsa_retry_sync", { delayInMinutes: 5 });
  }
});
