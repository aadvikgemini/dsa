import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BG_PATH = path.resolve(__dirname, "../automation/chrome-extension/background.js");

function createMockChrome({
  storageData = {},
  tabs = [],
  tabHandler = null,
  csrfCookie = { value: "mock-csrf" },
} = {}) {
  const store = { ...storageData };
  const runtime = {
    lastError: null,
    onMessage: { addListener: () => {} },
  };

  return {
    store,
    runtime,
    storage: {
      local: {
        get: async (keys) => {
          if (typeof keys === "string") {
            return { [keys]: store[keys] };
          }
          if (Array.isArray(keys)) {
            const out = {};
            for (const k of keys) out[k] = store[k];
            return out;
          }
          return { ...store };
        },
        set: async (obj) => {
          Object.assign(store, obj);
        },
      },
    },
    alarms: {
      create: () => {},
      onAlarm: { addListener: () => {} },
    },
    cookies: {
      get: async () => csrfCookie,
    },
    tabs: {
      query: async () => tabs,
      sendMessage: (tabId, message, callback) => {
        if (tabHandler) {
          tabHandler(tabId, message, callback, runtime);
        } else {
          callback({ ok: false, error: "No tab handler" });
        }
      },
    },
  };
}

function invokeListener(handleRuntimeMessage, message) {
  return new Promise((resolve) => {
    let keepOpen;
    let resolvedResp = null;
    let hasResp = false;
    keepOpen = handleRuntimeMessage(message, {}, (resp) => {
      hasResp = true;
      resolvedResp = resp;
      if (keepOpen !== undefined) {
        resolve({ keepOpen, resp });
      }
    });
    if (hasResp) {
      resolve({ keepOpen, resp: resolvedResp });
    }
  });
}

function loadBackground() {
  const code = fs.readFileSync(BG_PATH, "utf8");
  const mod = { exports: {} };
  const fn = new Function("module", "exports", code);
  fn(mod, mod.exports);
  return mod.exports;
}

test("1. Async message success: PING and SYNC_LATEST_ACCEPTED return structured response", async () => {
  global.chrome = createMockChrome({
    storageData: {
      githubToken: "ghp_test_token",
      githubOwner: "aadvikgemini",
      githubRepo: "DSA",
      githubBranch: "main",
    },
    tabs: [{ id: 1, active: true, url: "https://leetcode.com/problems/sum-of-subarray-ranges/submissions/2221380736/" }],
    tabHandler: (_tabId, _msg, cb) => {
      cb({
        ok: true,
        receivedAt: "12:00:00.000",
        payload: {
          submissionId: "2221380736",
          code: "class Solution {\npublic:\n    long long subArrayRanges(vector<int>& nums) { return 0; }\n};",
          language: "C++",
          langSlug: "cpp",
          question: {
            id: "2104",
            title: "Sum of Subarray Ranges",
            slug: "sum-of-subarray-ranges",
            difficulty: "Medium",
            tags: ["Array", "Stack", "Monotonic Stack"],
          },
        },
      });
    },
  });

  global.fetch = async (url, opts = {}) => {
    if (url === "https://api.github.com/repos/aadvikgemini/DSA") {
      return new Response(JSON.stringify({ permissions: { push: true } }), { status: 200 });
    }
    if (url === "https://api.github.com/repos/aadvikgemini/DSA/branches/main") {
      return new Response(JSON.stringify({ name: "main" }), { status: 200 });
    }
    if (url.includes("/contents/LeetCode/Stack/2104-sum-of-subarray-ranges.cpp") && (!opts.method || opts.method === "GET")) {
      return new Response("Not Found", { status: 404 });
    }
    if (url.includes("/contents/LeetCode/Stack/2104-sum-of-subarray-ranges.cpp") && opts.method === "PUT") {
      return new Response(
        JSON.stringify({
          commit: {
            sha: "abc1234567890",
            html_url: "https://github.com/aadvikgemini/DSA/commit/abc1234567890",
          },
        }),
        { status: 201 }
      );
    }
    return new Response("Unexpected URL", { status: 500 });
  };

  const bg = loadBackground();
  const ping = await invokeListener(bg.handleRuntimeMessage, { type: "PING" });
  assert.equal(ping.resp.ok, true);
  assert.equal(ping.resp.stage, "ping");

  const syncRes = await invokeListener(bg.handleRuntimeMessage, {
    type: "SYNC_LATEST_ACCEPTED",
    sentAt: "12:00:00.000",
  });
  assert.equal(syncRes.keepOpen, true);
  assert.equal(syncRes.resp.ok, true);
  assert.equal(syncRes.resp.stage, "completed");
  assert.equal(syncRes.resp.result.path, "LeetCode/Stack/2104-sum-of-subarray-ranges.cpp");
  assert.equal(syncRes.resp.result.commitSha, "abc1234567890");

  const logs = global.chrome.store.syncPipeline.logs.join("\n");
  assert.match(logs, /Popup request sent/);
  assert.match(logs, /SYNC REQUEST RECEIVED/);
  assert.match(logs, /Background request received/);
  assert.match(logs, /LeetCode tab discovered/);
  assert.match(logs, /Content script request received/);
  assert.match(logs, /Submission fetched/);
  assert.match(logs, /GitHub authentication verified/);
  assert.match(logs, /Upload request started/);
  assert.match(logs, /Upload completed/);
  assert.match(logs, /Commit SHA received/);
});

test("2. Background error: missing GitHub PAT returns structured githubAuth failure", async () => {
  global.chrome = createMockChrome({
    storageData: { githubToken: "" },
    tabs: [{ id: 1, active: true, url: "https://leetcode.com/problems/two-sum/" }],
    tabHandler: (_tabId, _msg, cb) => {
      cb({
        ok: true,
        receivedAt: "12:00:00.000",
        payload: {
          submissionId: "1",
          code: "def twoSum(): pass",
          language: "Python3",
          langSlug: "python3",
          question: { id: "1", title: "Two Sum", slug: "two-sum", difficulty: "Easy", tags: ["Array"] },
        },
      });
    },
  });

  const bg = loadBackground();
  const res = await invokeListener(bg.handleRuntimeMessage, { type: "SYNC_LATEST_ACCEPTED" });
  assert.equal(res.resp.ok, false);
  assert.equal(res.resp.stage, "githubAuth");
  assert.match(res.resp.error, /GitHub PAT is not configured/);
});

test("3. Content script timeout: sendTabMessage resolves with timedOut=true instead of hanging", async () => {
  global.chrome = createMockChrome({
    tabs: [{ id: 7, active: true, url: "https://leetcode.com/problems/two-sum/" }],
    tabHandler: () => {
      // Never calls callback
    },
  });
  const bg = loadBackground();
  const res = await bg.sendTabMessage(7, { type: "FETCH_LATEST_ACCEPTED_FROM_PAGE" }, 30);
  assert.equal(res.ok, false);
  assert.equal(res.timedOut, true);
  assert.match(res.error, /timed out/i);
});

test("4. LeetCode tab missing: falls back to worker GraphQL and reports auth error clearly", async () => {
  global.chrome = createMockChrome({
    storageData: { githubToken: "ghp_test" },
    tabs: [],
  });
  global.fetch = async () => new Response(JSON.stringify({ data: { userStatus: { isSignedIn: false } } }), { status: 200 });

  const bg = loadBackground();
  const res = await invokeListener(bg.handleRuntimeMessage, { type: "SYNC_LATEST_ACCEPTED" });
  assert.equal(res.resp.ok, false);
  assert.equal(res.resp.stage, "fetched");
  assert.match(res.resp.error, /Not signed in to LeetCode/);
});

test("5. LeetCode GraphQL failure: HTTP 403 surfaces stage=fetched and exact HTTP status", async () => {
  global.chrome = createMockChrome({
    storageData: { githubToken: "ghp_test" },
    tabs: [],
  });
  global.fetch = async () => new Response("Forbidden", { status: 403 });

  const bg = loadBackground();
  const res = await invokeListener(bg.handleRuntimeMessage, { type: "SYNC_LATEST_ACCEPTED" });
  assert.equal(res.resp.ok, false);
  assert.equal(res.resp.stage, "fetched");
  assert.match(res.resp.error, /HTTP 403/);
});

test("6. GitHub API failure: HTTP 422 on PUT surfaces stage=uploaded and API details", async () => {
  global.chrome = createMockChrome({
    storageData: { githubToken: "ghp_test", githubOwner: "aadvikgemini", githubRepo: "DSA", githubBranch: "main" },
    tabs: [{ id: 1, active: true, url: "https://leetcode.com/problems/two-sum/" }],
    tabHandler: (_tabId, _msg, cb) => {
      cb({
        ok: true,
        payload: {
          submissionId: "99",
          code: "class Solution {};",
          language: "C++",
          langSlug: "cpp",
          question: { id: "1", title: "Two Sum", slug: "two-sum", difficulty: "Easy", tags: ["Array"] },
        },
      });
    },
  });
  global.fetch = async (url, opts = {}) => {
    if (url === "https://api.github.com/repos/aadvikgemini/DSA") {
      return new Response(JSON.stringify({ permissions: { push: true } }), { status: 200 });
    }
    if (url === "https://api.github.com/repos/aadvikgemini/DSA/branches/main") {
      return new Response(JSON.stringify({ name: "main" }), { status: 200 });
    }
    if (opts.method === "PUT") {
      return new Response(JSON.stringify({ message: "Invalid request" }), { status: 422 });
    }
    return new Response("Not Found", { status: 404 });
  };

  const bg = loadBackground();
  const res = await invokeListener(bg.handleRuntimeMessage, { type: "SYNC_LATEST_ACCEPTED" });
  assert.equal(res.resp.ok, false);
  assert.equal(res.resp.stage, "uploaded");
  assert.match(res.resp.error, /GitHub PUT failed \(HTTP 422\)/);
});

test("7. Successful upload response: live SYNC_ACCEPTED_SUBMISSION creates C++ file and returns commitSha", async () => {
  global.chrome = createMockChrome({
    storageData: { githubToken: "ghp_test", githubOwner: "aadvikgemini", githubRepo: "DSA", githubBranch: "main" },
  });
  let uploadedBody = null;
  global.fetch = async (url, opts = {}) => {
    if (url === "https://api.github.com/repos/aadvikgemini/DSA") {
      return new Response(JSON.stringify({ permissions: { push: true } }), { status: 200 });
    }
    if (url === "https://api.github.com/repos/aadvikgemini/DSA/branches/main") {
      return new Response(JSON.stringify({ name: "main" }), { status: 200 });
    }
    if (opts.method === "PUT") {
      uploadedBody = JSON.parse(opts.body);
      return new Response(
        JSON.stringify({
          commit: { sha: "def5678901234", html_url: "https://github.com/aadvikgemini/DSA/commit/def5678901234" },
        }),
        { status: 201 }
      );
    }
    return new Response("Not Found", { status: 404 });
  };

  const bg = loadBackground();
  const res = await invokeListener(bg.handleRuntimeMessage, {
    type: "SYNC_ACCEPTED_SUBMISSION",
    payload: {
      submissionId: "2221380736",
      code: "class Solution {\npublic:\n    long long subArrayRanges(vector<int>& nums) { return 0; }\n};",
      language: "C++",
      langSlug: "cpp",
      question: {
        id: "2104",
        title: "Sum of Subarray Ranges",
        slug: "sum-of-subarray-ranges",
        difficulty: "Medium",
        tags: ["Array", "Stack", "Monotonic Stack"],
      },
    },
  });
  assert.equal(res.resp.ok, true);
  assert.equal(res.resp.stage, "completed");
  assert.equal(res.resp.result.commitSha, "def5678901234");
  const decoded = Buffer.from(uploadedBody.content, "base64").toString("utf8");
  assert(decoded.startsWith("// Problem: Sum of Subarray Ranges"));
});

test("8. SEC-01: rejects unauthorized sender id and non-leetcode tab origin", async () => {
  global.chrome = createMockChrome({ storageData: { githubToken: "ghp_test" } });
  global.chrome.runtime.id = "expected-ext-id";
  const bg = loadBackground();

  const badExt = await new Promise((resolve) => {
    bg.handleRuntimeMessage({ type: "PING" }, { id: "malicious-ext-id" }, resolve);
  });
  assert.equal(badExt.ok, false);
  assert.equal(badExt.stage, "auth");

  const badTab = await new Promise((resolve) => {
    bg.handleRuntimeMessage(
      { type: "SYNC_ACCEPTED_SUBMISSION", payload: {} },
      { id: "expected-ext-id", tab: { url: "https://evil.example.com/" } },
      resolve
    );
  });
  assert.equal(badTab.ok, false);
  assert.equal(badTab.stage, "auth");
});

test("9. SEC-01: rejects non-Accepted submission payload", async () => {
  global.chrome = createMockChrome({ storageData: { githubToken: "ghp_test" } });
  const bg = loadBackground();

  const res = await invokeListener(bg.handleRuntimeMessage, {
    type: "SYNC_ACCEPTED_SUBMISSION",
    payload: {
      submissionId: "555",
      statusCode: 11,
      statusDisplay: "Wrong Answer",
      code: "int main(){}",
      language: "C++",
      langSlug: "cpp",
      question: { id: "1", title: "Two Sum", slug: "two-sum", difficulty: "Easy", tags: ["Array"] },
    },
  });
  assert.equal(res.resp.ok, false);
  assert.match(res.resp.error, /non-accepted/i);
});

test("10. SEC-03: validateRepoConfig rejects path traversal and invalid owner/repo/branch", () => {
  global.chrome = createMockChrome();
  const bg = loadBackground();
  assert.throws(() => bg.validateRepoConfig("../evil", "DSA", "main"), /Invalid GitHub owner/);
  assert.throws(() => bg.validateRepoConfig("aadvikgemini", "DSA/other", "main"), /Invalid GitHub repository/);
  assert.throws(() => bg.validateRepoConfig("aadvikgemini", "DSA", "main..bad"), /Invalid GitHub branch/);
  assert.doesNotThrow(() => bg.validateRepoConfig("aadvikgemini", "DSA", "main"));
});

test("11. SEC-02 & SEC-05: popup.js has zero innerHTML and never prefills raw githubToken", () => {
  const popupCode = fs.readFileSync(
    path.resolve(__dirname, "../automation/chrome-extension/popup.js"),
    "utf8"
  );
  assert.equal(popupCode.includes(".innerHTML"), false, "popup.js must not use innerHTML");
  assert.equal(
    popupCode.includes("tokenEl.value = data.githubToken"),
    false,
    "popup.js must not prefill raw PAT into DOM input"
  );
});
