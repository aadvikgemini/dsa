(() => {
  const USER_STATUS_QUERY = `
    query globalData {
      userStatus {
        username
        isSignedIn
      }
    }
  `;

  const RECENT_AC_QUERY = `
    query recentAcSubmissions($username: String!, $limit: Int!) {
      recentAcSubmissionList(username: $username, limit: $limit) {
        id
        title
        titleSlug
        timestamp
      }
    }
  `;

  const SUBMISSION_QUERY = `
    query submissionDetails($submissionId: Int!) {
      submissionDetails(submissionId: $submissionId) {
        statusCode
        statusDisplay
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
  `;

  function getCsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  async function leetcodeGraphql(query, variables = {}) {
    const headers = {
      "Content-Type": "application/json",
    };
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrftoken"] = csrf;
    }

    const resp = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({ query, variables }),
    });

    if (!resp.ok) {
      const bodySnippet = (await resp.text()).slice(0, 200);
      throw new Error(`LeetCode GraphQL HTTP ${resp.status}: ${bodySnippet || resp.statusText}`);
    }
    const json = await resp.json();
    if (json?.errors?.length) {
      throw new Error(`LeetCode GraphQL error: ${json.errors[0].message}`);
    }
    return json.data;
  }

  async function fetchSubmissionDetails(submissionId) {
    const data = await leetcodeGraphql(SUBMISSION_QUERY, { submissionId: Number(submissionId) });
    const details = data?.submissionDetails;
    if (!details || !details.code || !details.question) {
      throw new Error(
        `Submission #${submissionId} details unavailable or empty (verify you are signed in to LeetCode).`
      );
    }
    if (details.statusCode !== 10 && details.statusDisplay !== "Accepted") {
      throw new Error(
        `Submission #${submissionId} is not Accepted (status: ${details.statusDisplay || details.statusCode || "unknown"}).`
      );
    }
    return {
      submissionId: String(submissionId),
      statusCode: details.statusCode,
      statusDisplay: details.statusDisplay,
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

  async function fetchLatestAcceptedFromPage() {
    // If user is currently viewing a specific submission URL, use that submission ID directly.
    const urlMatch = window.location.pathname.match(/\/submissions\/(\d+)/);
    if (urlMatch) {
      return fetchSubmissionDetails(urlMatch[1]);
    }

    const userData = await leetcodeGraphql(USER_STATUS_QUERY);
    const userStatus = userData?.userStatus;
    if (!userStatus?.isSignedIn || !userStatus?.username) {
      throw new Error("Not signed in to LeetCode in this browser.");
    }

    const recentData = await leetcodeGraphql(RECENT_AC_QUERY, {
      username: userStatus.username,
      limit: 1,
    });
    const latest = recentData?.recentAcSubmissionList?.[0];
    if (!latest?.id) {
      throw new Error(`No recent accepted submissions found for ${userStatus.username}.`);
    }
    return fetchSubmissionDetails(latest.id);
  }

  function sendMessageAsync(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(response || { ok: false, error: "No response from background service worker" });
      });
    });
  }

  // Handle manual sync requests delegated from background.js so GraphQL runs in leetcode.com origin.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "FETCH_LATEST_ACCEPTED_FROM_PAGE") {
      return false;
    }
    const receivedAt = new Date().toISOString().slice(11, 23);
    let responded = false;
    const reply = (data) => {
      if (!responded) {
        responded = true;
        sendResponse({ receivedAt, ...data });
      }
    };

    (async () => {
      try {
        const payload = await fetchLatestAcceptedFromPage();
        reply({ ok: true, payload });
      } catch (err) {
        reply({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  });

  window.addEventListener("message", async (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.type !== "DSA_LEETCODE_ACCEPTED") return;

    const { submissionId, titleSlug } = event.data;
    await sendMessageAsync({
      type: "SYNC_PROGRESS",
      stage: "detected",
      detail: `Accepted submission #${submissionId}${titleSlug ? ` (${titleSlug})` : ""}`,
    });

    try {
      const payload = await fetchSubmissionDetails(submissionId);
      const res = await sendMessageAsync({
        type: "SYNC_ACCEPTED_SUBMISSION",
        payload,
      });
      if (!res.ok) {
        console.error("[DSA GitHub Sync] Upload failed:", res.error);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[DSA GitHub Sync] Fetch error:", msg);
      await sendMessageAsync({
        type: "SYNC_ERROR",
        stage: "fetch",
        error: msg,
      });
    }
  });
})();
