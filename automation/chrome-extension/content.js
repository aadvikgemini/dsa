(() => {
  // Inject page-world fetch interceptor as early as possible.
  const script = document.createElement("script");
  script.src = chrome.runtime.getURL("injected.js");
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);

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

  async function fetchSubmissionDetails(submissionId) {
    const resp = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: SUBMISSION_QUERY,
        variables: { submissionId: Number(submissionId) },
      }),
    });

    if (!resp.ok) {
      throw new Error(`LeetCode GraphQL returned HTTP ${resp.status}`);
    }
    const json = await resp.json();
    const details = json?.data?.submissionDetails;
    if (!details || !details.code || !details.question) {
      throw new Error("Incomplete submission details returned by LeetCode GraphQL");
    }
    return details;
  }

  window.addEventListener("message", async (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.type !== "DSA_LEETCODE_ACCEPTED") return;

    const { submissionId } = event.data;
    try {
      const details = await fetchSubmissionDetails(submissionId);
      chrome.runtime.sendMessage({
        type: "SYNC_ACCEPTED_SUBMISSION",
        payload: {
          submissionId: String(submissionId),
          code: details.code,
          language: details.lang?.verboseName || details.lang?.name || "Python",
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
    } catch (err) {
      chrome.runtime.sendMessage({
        type: "SYNC_ERROR",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
})();
