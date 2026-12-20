(() => {
  if (window.__dsaSyncInjected) return;
  window.__dsaSyncInjected = true;

  const seenSubmissions = new Set();
  const originalFetch = window.fetch;

  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
      const match = url.match(/\/submissions\/detail\/(\d+)\/check\/?/);
      if (match) {
        const submissionId = match[1];
        const cloned = response.clone();
        cloned
          .json()
          .then((data) => {
            if (
              data &&
              data.state === "SUCCESS" &&
              data.status_msg === "Accepted" &&
              !seenSubmissions.has(submissionId)
            ) {
              seenSubmissions.add(submissionId);
              const slugMatch = window.location.pathname.match(/\/problems\/([^/]+)/);
              window.postMessage(
                {
                  type: "DSA_LEETCODE_ACCEPTED",
                  submissionId,
                  titleSlug: slugMatch ? slugMatch[1] : "",
                },
                window.location.origin
              );
            }
          })
          .catch(() => {});
      }
    } catch (_) {
      // Never interfere with LeetCode's own fetch calls.
    }
    return response;
  };
})();
