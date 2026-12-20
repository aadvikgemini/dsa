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
  "c++": ".cpp",
  c: ".c",
  java: ".java",
  javascript: ".js",
  typescript: ".ts",
  golang: ".go",
  go: ".go",
  rust: ".rs",
  csharp: ".cs",
  kotlin: ".kt",
  swift: ".swift",
};

function resolveExtension(langSlug, languageName) {
  const slugKey = String(langSlug || "").trim().toLowerCase();
  if (LANG_EXT[slugKey]) return LANG_EXT[slugKey];
  const nameKey = String(languageName || "").trim().toLowerCase();
  if (LANG_EXT[nameKey]) return LANG_EXT[nameKey];
  if (nameKey.includes("c++")) return ".cpp";
  if (nameKey.includes("python")) return ".py";
  return ".py";
}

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

function formatFilename(question, langSlug, languageName) {
  const num = String(question.id || "").trim();
  const padded = /^\d+$/.test(num) ? num.padStart(4, "0") : slugify(num);
  const ext = resolveExtension(langSlug, languageName);
  return `${padded}-${slugify(question.slug || question.title)}${ext}`;
}

function commentPrefixForExt(ext) {
  return ext === ".py" ? "#" : "//";
}

function buildFileContent(payload, topicFolder) {
  const { question, language, langSlug, code, submissionId } = payload;
  const ext = resolveExtension(langSlug, language);
  const prefix = commentPrefixForExt(ext);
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

async function setPipelineState(partial) {
  const { syncPipeline = {} } = await chrome.storage.local.get("syncPipeline");
  const next = {
    ...syncPipeline,
    ...partial,
    timestamp: new Date().toISOString(),
  };
  await chrome.storage.local.set({ syncPipeline: next });
  return next;
}

async function githubRequest(url, token, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {}),
    },
  });
}

async function verifyGitHubAuth(cfg) {
  if (!cfg.token) {
    throw new Error("GitHub PAT is not configured. Open the popup and save your token.");
  }
  const repoResp = await githubRequest(
    `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`,
    cfg.token
  );
  if (!repoResp.ok) {
    const errBody = await repoResp.text();
    throw new Error(
      `GitHub auth/repo check failed (HTTP ${repoResp.status} for ${cfg.owner}/${cfg.repo}): ${errBody}`
    );
  }
  const repoJson = await repoResp.json();
  if (repoJson.permissions && repoJson.permissions.push === false) {
    throw new Error("GitHub PAT has read-only access. Grant 'Contents: Read and write' permission.");
  }
  return repoJson;
}

async function pushToGitHubWithRetry(payload, maxAttempts = 3) {
  const cfg = await getConfig();

  await setPipelineState({
    detected: {
      ok: true,
      detail: `Submission #${payload.submissionId} (${payload.question.title})`,
    },
    fetched: {
      ok: true,
      detail: `${payload.language} (${payload.code.length} chars)`,
    },
    githubAuth: null,
    uploaded: null,
    commitSha: "",
    commitUrl: "",
    error: "",
  });

  await verifyGitHubAuth(cfg);
  await setPipelineState({
    githubAuth: { ok: true, detail: `Authenticated to ${cfg.owner}/${cfg.repo} (${cfg.branch})` },
  });

  const topicFolder = resolveTopicFolder(payload.question.tags);
  const ext = resolveExtension(payload.langSlug, payload.language);
  const prefix = commentPrefixForExt(ext);
  const filename = formatFilename(payload.question, payload.langSlug, payload.language);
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
        const existingCode = stripHeader(fromBase64Utf8(existingJson.content || ""), prefix);
        const newCode = stripHeader(content, prefix);
        if (existingCode === newCode) {
          cfg.syncedSubmissions[payload.submissionId] = Date.now();
          await chrome.storage.local.set({ syncedSubmissions: cfg.syncedSubmissions });
          await setPipelineState({
            uploaded: { ok: true, detail: `Already up to date: ${repoPath}` },
            commitSha: "unchanged",
            error: "",
          });
          return { status: "skipped", reason: "identical_code", path: repoPath };
        }
      } else if (getResp.status !== 404) {
        const errText = await getResp.text();
        throw new Error(`GitHub GET failed (HTTP ${getResp.status}): ${errText}`);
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
        const putJson = await putResp.json();
        const commitSha = putJson?.commit?.sha || "";
        const commitUrl = putJson?.commit?.html_url || "";

        cfg.syncedSubmissions[payload.submissionId] = Date.now();
        await chrome.storage.local.set({
          syncedSubmissions: cfg.syncedSubmissions,
          lastSync: {
            status: "success",
            path: repoPath,
            title: payload.question.title,
            commitSha,
            commitUrl,
            timestamp: new Date().toISOString(),
          },
        });
        await setPipelineState({
          uploaded: { ok: true, detail: repoPath },
          commitSha,
          commitUrl,
          error: "",
        });
        return { status: "synced", path: repoPath, commitSha, commitUrl };
      }

      if (putResp.status >= 400 && putResp.status < 500 && putResp.status !== 409 && putResp.status !== 429) {
        const errText = await putResp.text();
        throw new Error(`GitHub PUT failed (HTTP ${putResp.status}): ${errText}`);
      }
      throw new Error(`Transient GitHub error (HTTP ${putResp.status})`);
    } catch (err) {
      if (attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
    }
  }
}

async function leetcodeGraphql(query, variables = {}) {
  const csrfCookie = await chrome.cookies.get({
    url: "https://leetcode.com",
    name: "csrftoken",
  });
  const headers = {
    "Content-Type": "application/json",
    Referer: "https://leetcode.com/",
  };
  if (csrfCookie?.value) {
    headers["x-csrftoken"] = csrfCookie.value;
  }

  const resp = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    credentials: "include",
    headers,
    body: JSON.stringify({ query, variables }),
  });

  if (!resp.ok) {
    throw new Error(`LeetCode GraphQL returned HTTP ${resp.status}`);
  }
  const json = await resp.json();
  if (json?.errors?.length) {
    throw new Error(json.errors[0].message || "LeetCode GraphQL error");
  }
  return json.data;
}

async function syncLatestAcceptedSubmission() {
  await setPipelineState({
    detected: null,
    fetched: null,
    githubAuth: null,
    uploaded: null,
    commitSha: "",
    commitUrl: "",
    error: "",
  });

  const userData = await leetcodeGraphql(`
    query globalData {
      userStatus {
        username
        isSignedIn
      }
    }
  `);
  const userStatus = userData?.userStatus;
  if (!userStatus?.isSignedIn || !userStatus?.username) {
    throw new Error("Not signed in to LeetCode in Chrome. Sign in at leetcode.com and try again.");
  }

  const recentData = await leetcodeGraphql(
    `
    query recentAcSubmissions($username: String!, $limit: Int!) {
      recentAcSubmissionList(username: $username, limit: $limit) {
        id
        title
        titleSlug
        timestamp
      }
    }
  `,
    { username: userStatus.username, limit: 1 }
  );

  const latest = recentData?.recentAcSubmissionList?.[0];
  if (!latest?.id) {
    throw new Error(`No recent accepted submissions found for ${userStatus.username}.`);
  }

  await setPipelineState({
    detected: {
      ok: true,
      detail: `Latest Accepted #${latest.id} (${latest.title})`,
    },
  });

  const detailsData = await leetcodeGraphql(
    `
    query submissionDetails($submissionId: Int!) {
      submissionDetails(submissionId: $submissionId) {
        runtimeDisplay
        memoryDisplay
        code
        lang {
          name
          verboseName
        }
        question {
          questionFrontendId
          title
          titleSlug
          difficulty
          topicTags {
            name
          }
        }
      }
    }
  `,
    { submissionId: Number(latest.id) }
  );

  const details = detailsData?.submissionDetails;
  if (!details || !details.code || !details.question) {
    throw new Error(`Could not fetch source code for submission #${latest.id}.`);
  }

  return pushToGitHubWithRetry({
    submissionId: String(latest.id),
    code: details.code,
    language: details.lang?.verboseName || details.lang?.name || "Unknown",
    langSlug: details.lang?.name || "python3",
    runtime: details.runtimeDisplay || "",
    memory: details.memoryDisplay || "",
    question: {
      id: details.question.questionFrontendId,
      title: details.question.title,
      slug: details.question.titleSlug,
      difficulty: details.question.difficulty,
      tags: (details.question.topicTags || []).map((t) => t.name),
    },
  });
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
  await setPipelineState({
    uploaded: { ok: false, detail: "Upload failed (queued for retry)" },
    error: errorMessage,
  });
  chrome.alarms.create("dsa_retry_sync", { delayInMinutes: 2 });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SYNC_PROGRESS") {
    if (message.stage === "detected") {
      setPipelineState({
        detected: { ok: true, detail: message.detail },
        error: "",
      }).then(() => sendResponse({ ok: true }));
      return true;
    }
  }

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

  if (message?.type === "SYNC_LATEST_ACCEPTED") {
    syncLatestAcceptedSubmission()
      .then((res) => sendResponse({ ok: true, result: res }))
      .catch(async (err) => {
        const errMsg = err instanceof Error ? err.message : String(err);
        await setPipelineState({ error: errMsg });
        sendResponse({ ok: false, error: errMsg });
      });
    return true;
  }

  if (message?.type === "SYNC_ERROR") {
    setPipelineState({
      fetched: { ok: false, detail: "Failed to fetch submission source code" },
      error: message.error,
    }).then(() => {
      chrome.storage.local.set({
        lastSync: {
          status: "error",
          title: "LeetCode Fetch",
          error: message.error,
          timestamp: new Date().toISOString(),
        },
      });
      sendResponse({ ok: true });
    });
    return true;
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
