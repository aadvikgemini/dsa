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

async function resetPipelineState() {
  const fresh = {
    detected: null,
    fetched: null,
    githubAuth: null,
    uploaded: null,
    commitSha: "",
    commitUrl: "",
    failedStage: "",
    error: "",
    logs: [],
    timestamp: new Date().toISOString(),
  };
  await chrome.storage.local.set({ syncPipeline: fresh });
  return fresh;
}

async function updatePipelineState(partial, logEntry = null) {
  const { syncPipeline = {} } = await chrome.storage.local.get("syncPipeline");
  const logs = Array.isArray(syncPipeline.logs) ? [...syncPipeline.logs] : [];
  if (logEntry) {
    const time = new Date().toISOString().slice(11, 19);
    logs.push(`[${time}] ${logEntry}`);
  }
  const next = {
    ...syncPipeline,
    ...partial,
    logs: logs.slice(-20),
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
    throw new Error("GitHub PAT is not configured. Save your token in the extension popup.");
  }
  const repoResp = await githubRequest(
    `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`,
    cfg.token
  );
  if (!repoResp.ok) {
    const errBody = (await repoResp.text()).slice(0, 200);
    throw new Error(
      `GitHub repo check failed (HTTP ${repoResp.status} for ${cfg.owner}/${cfg.repo}): ${errBody}`
    );
  }
  const repoJson = await repoResp.json();
  if (repoJson.permissions && repoJson.permissions.push === false) {
    throw new Error("GitHub PAT has read-only access. Grant 'Contents: Read and write' permission.");
  }
  const branchResp = await githubRequest(
    `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/branches/${encodeURIComponent(cfg.branch)}`,
    cfg.token
  );
  if (!branchResp.ok) {
    throw new Error(
      `GitHub branch '${cfg.branch}' not found or inaccessible (HTTP ${branchResp.status}).`
    );
  }
  return repoJson;
}

async function pushToGitHubWithRetry(payload, maxAttempts = 3) {
  const cfg = await getConfig();

  await updatePipelineState(
    {
      detected: {
        ok: true,
        detail: `Submission #${payload.submissionId} (${payload.question.title})`,
      },
      fetched: {
        ok: true,
        detail: `${payload.language} (${payload.code.length} chars)`,
      },
      failedStage: "",
      error: "",
    },
    `Fetched ${payload.language} code (${payload.code.length} chars) for #${payload.submissionId}`
  );

  try {
    await verifyGitHubAuth(cfg);
    await updatePipelineState(
      {
        githubAuth: { ok: true, detail: `${cfg.owner}/${cfg.repo} (${cfg.branch})` },
      },
      `GitHub auth verified for ${cfg.owner}/${cfg.repo}@${cfg.branch}`
    );
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : String(authErr);
    await updatePipelineState(
      {
        githubAuth: { ok: false, detail: msg },
        failedStage: "githubAuth",
        error: msg,
      },
      `GitHub auth error: ${msg}`
    );
    throw authErr;
  }

  const topicFolder = resolveTopicFolder(payload.question.tags);
  const ext = resolveExtension(payload.langSlug, payload.language);
  const prefix = commentPrefixForExt(ext);
  const filename = formatFilename(payload.question, payload.langSlug, payload.language);
  const repoPath = `LeetCode/${topicFolder}/${filename}`;
  const content = buildFileContent(payload, topicFolder);
  const apiUrl = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${repoPath}`;

  await updatePipelineState({}, `Preparing upload to ${repoPath}`);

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
          await updatePipelineState(
            {
              uploaded: { ok: true, detail: `Already up to date: ${repoPath}` },
              commitSha: "unchanged",
              failedStage: "",
              error: "",
            },
            `Skipped upload: ${repoPath} already contains identical code`
          );
          return { status: "skipped", reason: "identical_code", path: repoPath };
        }
      } else if (getResp.status !== 404) {
        const errText = (await getResp.text()).slice(0, 200);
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
        await updatePipelineState(
          {
            uploaded: { ok: true, detail: repoPath },
            commitSha,
            commitUrl,
            failedStage: "",
            error: "",
          },
          `Committed ${repoPath} (${commitSha.slice(0, 7)})`
        );
        return { status: "synced", path: repoPath, commitSha, commitUrl };
      }

      const errText = (await putResp.text()).slice(0, 200);
      if (putResp.status >= 400 && putResp.status < 500 && putResp.status !== 409 && putResp.status !== 429) {
        throw new Error(`GitHub PUT failed (HTTP ${putResp.status}): ${errText}`);
      }
      throw new Error(`Transient GitHub error (HTTP ${putResp.status}): ${errText}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt === maxAttempts) {
        await updatePipelineState(
          {
            uploaded: { ok: false, detail: msg },
            failedStage: "uploaded",
            error: msg,
          },
          `Upload failed after ${maxAttempts} attempt(s): ${msg}`
        );
        throw err;
      }
      await updatePipelineState({}, `Attempt ${attempt} failed (${msg}); retrying...`);
      await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
    }
  }
}

async function leetcodeGraphqlFromWorker(query, variables = {}) {
  const csrfCookie = await chrome.cookies.get({
    url: "https://leetcode.com",
    name: "csrftoken",
  });
  const headers = {
    "Content-Type": "application/json",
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
    const bodySnippet = (await resp.text()).slice(0, 200);
    if (resp.status === 403 || resp.status === 401) {
      throw new Error(
        `LeetCode GraphQL HTTP ${resp.status} from background worker. Open or refresh a leetcode.com tab in Chrome and click Sync again.`
      );
    }
    throw new Error(`LeetCode GraphQL HTTP ${resp.status}: ${bodySnippet || resp.statusText}`);
  }
  const json = await resp.json();
  if (json?.errors?.length) {
    throw new Error(`LeetCode GraphQL error: ${json.errors[0].message}`);
  }
  return json.data;
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message, noReceiver: true });
        return;
      }
      resolve(response || { ok: false, error: "Empty response from LeetCode tab content script" });
    });
  });
}

async function fetchLatestFromOpenTabOrWorker() {
  const tabs = await chrome.tabs.query({ url: "https://leetcode.com/*" });
  const sortedTabs = tabs.sort((a, b) => Number(b.active) - Number(a.active));

  for (const tab of sortedTabs) {
    if (!tab.id) continue;
    await updatePipelineState({}, `Querying open LeetCode tab (${tab.url?.split("?")[0] || "tab"})`);
    const res = await sendTabMessage(tab.id, { type: "FETCH_LATEST_ACCEPTED_FROM_PAGE" });
    if (res.ok && res.payload) {
      return res.payload;
    }
    if (!res.noReceiver && res.error) {
      throw new Error(res.error);
    }
  }

  await updatePipelineState({}, "No active LeetCode content script found; querying GraphQL from worker");
  const userData = await leetcodeGraphqlFromWorker(`
    query globalData {
      userStatus {
        username
        isSignedIn
      }
    }
  `);
  const userStatus = userData?.userStatus;
  if (!userStatus?.isSignedIn || !userStatus?.username) {
    throw new Error("Not signed in to LeetCode in Chrome. Open leetcode.com, sign in, and retry.");
  }

  const recentData = await leetcodeGraphqlFromWorker(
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

  const detailsData = await leetcodeGraphqlFromWorker(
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

  return {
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
  };
}

async function syncLatestAcceptedSubmission() {
  await resetPipelineState();
  await updatePipelineState({}, "Starting manual sync for latest accepted submission");

  let payload;
  try {
    payload = await fetchLatestFromOpenTabOrWorker();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await updatePipelineState(
      {
        fetched: { ok: false, detail: msg },
        failedStage: "fetched",
        error: msg,
      },
      `LeetCode fetch failed: ${msg}`
    );
    throw err;
  }

  return pushToGitHubWithRetry(payload);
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
  if (message?.type === "SYNC_PROGRESS") {
    if (message.stage === "detected") {
      resetPipelineState()
        .then(() =>
          updatePipelineState(
            { detected: { ok: true, detail: message.detail } },
            `Detected ${message.detail}`
          )
        )
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }
  }

  if (message?.type === "SYNC_ACCEPTED_SUBMISSION") {
    pushToGitHubWithRetry(message.payload)
      .then((res) => sendResponse({ ok: true, result: res }))
      .catch(async (err) => {
        const errMsg = err instanceof Error ? err.message : String(err);
        await enqueueRetry(message.payload, errMsg);
        sendResponse({ ok: false, stage: "upload", error: errMsg });
      });
    return true;
  }

  if (message?.type === "SYNC_LATEST_ACCEPTED") {
    syncLatestAcceptedSubmission()
      .then((res) => sendResponse({ ok: true, result: res }))
      .catch((err) => {
        const errMsg = err instanceof Error ? err.message : String(err);
        sendResponse({ ok: false, stage: "sync", error: errMsg });
      });
    return true;
  }

  if (message?.type === "SYNC_ERROR") {
    updatePipelineState(
      {
        fetched: { ok: false, detail: message.error },
        failedStage: message.stage || "fetch",
        error: message.error,
      },
      `Error at ${message.stage || "fetch"}: ${message.error}`
    )
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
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
