(() => {
  if (window.__dsaSyncInjected) return;
  window.__dsaSyncInjected = true;

  const seenSubmissions = new Set();
  const originalFetch = window.fetch;

  function extractUrl(input) {
    if (typeof input === "string") return input;
    if (input instanceof URL) return input.href;
    if (input && typeof input.url === "string") return input.url;
    return "";
  }

  function handleCheckResponse(url, data) {
    const match = url.match(/\/submissions\/detail\/(\d+)\/check\/?/);
    if (!match || !data) return;
    const submissionId = match[1];
    const isAccepted =
      data.state === "SUCCESS" &&
      (data.status_msg === "Accepted" || data.status_code === 10);

    if (isAccepted && !seenSubmissions.has(submissionId)) {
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
  }

  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = extractUrl(args[0]);
      if (url.includes("/submissions/detail/") && url.includes("/check")) {
        response
          .clone()
          .json()
          .then((data) => handleCheckResponse(url, data))
          .catch(() => {});
      }
    } catch (_) {
      // Never interfere with LeetCode's own fetch calls.
    }
    return response;
  };
})();
