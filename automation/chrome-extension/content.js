(() => {
  const SUBMISSION_QUERY = `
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
  `;

  function getCsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  async function fetchSubmissionDetails(submissionId) {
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
      body: JSON.stringify({
        query: SUBMISSION_QUERY,
        variables: { submissionId: Number(submissionId) },
      }),
    });

    if (!resp.ok) {
      throw new Error(`LeetCode GraphQL returned HTTP ${resp.status}`);
    }
    const json = await resp.json();
    if (json?.errors?.length) {
      throw new Error(json.errors[0].message || "LeetCode GraphQL error");
    }
    const details = json?.data?.submissionDetails;
    if (!details || !details.code || !details.question) {
      throw new Error("Incomplete submission details returned by LeetCode GraphQL (are you signed in?)");
    }
    return details;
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
      const details = await fetchSubmissionDetails(submissionId);
      const res = await sendMessageAsync({
        type: "SYNC_ACCEPTED_SUBMISSION",
        payload: {
          submissionId: String(submissionId),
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
        },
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
