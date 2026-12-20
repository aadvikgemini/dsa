const ownerEl = document.getElementById("owner");
const repoEl = document.getElementById("repo");
const branchEl = document.getElementById("branch");
const tokenEl = document.getElementById("token");
const statusText = document.getElementById("status-text");

async function loadState() {
  const data = await chrome.storage.local.get([
    "githubOwner",
    "githubRepo",
    "githubBranch",
    "githubToken",
    "lastSync",
    "retryQueue",
  ]);
  ownerEl.value = data.githubOwner || "aadvikgemini";
  repoEl.value = data.githubRepo || "DSA";
  branchEl.value = data.githubBranch || "main";
  tokenEl.value = data.githubToken || "";

  if (data.lastSync) {
    const { status, path, title, error, timestamp } = data.lastSync;
    if (status === "success") {
      statusText.innerHTML = `<span class="ok">Last synced:</span> ${title} → <code>${path}</code><br><small>${timestamp}</small>`;
    } else {
      statusText.innerHTML = `<span class="err">Sync error (${title}):</span> ${error}`;
    }
  }
  if (data.retryQueue?.length) {
    statusText.innerHTML += `<br><small>Queued for retry: ${data.retryQueue.length}</small>`;
  }
}

document.getElementById("config-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await chrome.storage.local.set({
    githubOwner: ownerEl.value.trim(),
    githubRepo: repoEl.value.trim(),
    githubBranch: branchEl.value.trim() || "main",
    githubToken: tokenEl.value.trim(),
  });
  statusText.innerHTML = `<span class="ok">Settings saved locally.</span>`;
});

document.getElementById("test-btn").addEventListener("click", async () => {
  const owner = ownerEl.value.trim();
  const repo = repoEl.value.trim();
  const token = tokenEl.value.trim();
  if (!token) {
    statusText.innerHTML = `<span class="err">Please enter a GitHub PAT first.</span>`;
    return;
  }
  statusText.textContent = "Testing GitHub connection...";
  try {
    const resp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (resp.ok) {
      statusText.innerHTML = `<span class="ok">Connected to ${owner}/${repo} successfully.</span>`;
    } else {
      statusText.innerHTML = `<span class="err">GitHub returned HTTP ${resp.status}. Check token permissions and repo name.</span>`;
    }
  } catch (err) {
    statusText.innerHTML = `<span class="err">Network error: ${err.message}</span>`;
  }
});

loadState();
