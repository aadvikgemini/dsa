const ownerEl = document.getElementById("owner");
const repoEl = document.getElementById("repo");
const branchEl = document.getElementById("branch");
const tokenEl = document.getElementById("token");
const statusText = document.getElementById("status-text");
const manualBtn = document.getElementById("manual-sync-btn");
const pingBtn = document.getElementById("ping-btn");
const logsPre = document.getElementById("logs-pre");
const logsDetails = document.getElementById("logs-details");

function setStep(elId, stateObj, fallbackText = "—") {
  const li = document.getElementById(elId);
  const dot = li.querySelector(".dot");
  const val = li.querySelector(".val");
  li.className = "";
  if (!stateObj) {
    dot.textContent = "○";
    val.textContent = fallbackText;
    return;
  }
  if (stateObj.ok) {
    li.className = "ok";
    dot.textContent = "✓";
  } else {
    li.className = "err";
    dot.textContent = "✕";
  }
  val.textContent = stateObj.detail || fallbackText;
}

function appendPopupLog(line) {
  const ts = new Date().toISOString().slice(11, 23);
  const formatted = `[${ts}] ${line}`;
  if (!logsPre.textContent || logsPre.textContent === "No events yet.") {
    logsPre.textContent = formatted;
  } else {
    logsPre.textContent += `\n${formatted}`;
  }
}

function renderPipeline(pipeline) {
  if (!pipeline) return;
  setStep("step-detected", pipeline.detected);
  setStep("step-fetched", pipeline.fetched);
  setStep("step-auth", pipeline.githubAuth);
  setStep("step-uploaded", pipeline.uploaded);

  const shaLi = document.getElementById("step-sha");
  const shaDot = shaLi.querySelector(".dot");
  const shaVal = shaLi.querySelector(".val");
  shaLi.className = "";
  if (pipeline.commitSha) {
    shaLi.className = "ok";
    shaDot.textContent = "✓";
    if (pipeline.commitUrl && pipeline.commitSha !== "unchanged") {
      shaVal.innerHTML = `<a href="${pipeline.commitUrl}" target="_blank" rel="noreferrer">${pipeline.commitSha.slice(0, 7)}</a>`;
    } else {
      shaVal.textContent = pipeline.commitSha;
    }
  } else {
    shaDot.textContent = "○";
    shaVal.textContent = "—";
  }

  if (Array.isArray(pipeline.logs) && pipeline.logs.length > 0) {
    logsPre.textContent = pipeline.logs.join("\n");
  }

  if (pipeline.error) {
    const stageLabel = pipeline.failedStage ? ` [${pipeline.failedStage}]` : "";
    statusText.innerHTML = `<span class="err">Error${stageLabel}:</span> ${pipeline.error}`;
    logsDetails.open = true;
  } else if (pipeline.timestamp) {
    statusText.innerHTML = `<small>Updated: ${pipeline.timestamp}</small>`;
  }
}

async function loadState() {
  const data = await chrome.storage.local.get([
    "githubOwner",
    "githubRepo",
    "githubBranch",
    "githubToken",
    "syncPipeline",
    "retryQueue",
  ]);
  ownerEl.value = data.githubOwner || "aadvikgemini";
  repoEl.value = data.githubRepo || "DSA";
  branchEl.value = data.githubBranch || "main";
  tokenEl.value = data.githubToken || "";

  if (data.syncPipeline) {
    renderPipeline(data.syncPipeline);
  } else {
    statusText.textContent = "Save settings, click Ping SW or Test GitHub, then click Sync Latest Accepted Submission.";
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

pingBtn.addEventListener("click", () => {
  appendPopupLog("Popup PING sent to background service worker");
  logsDetails.open = true;
  chrome.runtime.sendMessage({ type: "PING" }, (response) => {
    const runtimeErr = chrome.runtime.lastError ? chrome.runtime.lastError.message : null;
    if (runtimeErr) {
      appendPopupLog(`PING failed: ${runtimeErr}`);
      statusText.innerHTML = `<span class="err">Service worker unreachable:</span> ${runtimeErr}`;
      return;
    }
    if (!response?.ok) {
      appendPopupLog(`PING invalid response: ${JSON.stringify(response)}`);
      statusText.innerHTML = `<span class="err">Service worker returned unexpected response.</span>`;
      return;
    }
    appendPopupLog(`PING OK (worker v${response.version})`);
    statusText.innerHTML = `<span class="ok">Message channel OK (worker v${response.version}).</span>`;
  });
});

document.getElementById("test-btn").addEventListener("click", async () => {
  const owner = ownerEl.value.trim();
  const repo = repoEl.value.trim();
  const branch = branchEl.value.trim() || "main";
  const token = tokenEl.value.trim();
  if (!token) {
    statusText.innerHTML = `<span class="err">Please enter a GitHub PAT first.</span>`;
    return;
  }
  statusText.textContent = "Testing GitHub authentication, write access, and branch...";
  try {
    const resp = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
    });
    if (!resp.ok) {
      const errBody = await resp.text();
      setStep("step-auth", { ok: false, detail: `HTTP ${resp.status}` });
      statusText.innerHTML = `<span class="err">GitHub returned HTTP ${resp.status}:</span> ${errBody}`;
      return;
    }
    const repoJson = await resp.json();
    if (repoJson.permissions && repoJson.permissions.push === false) {
      setStep("step-auth", { ok: false, detail: "Read-only token" });
      statusText.innerHTML = `<span class="err">Token has read-only access. Grant 'Contents: Read and write'.</span>`;
      return;
    }

    const branchResp = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
        },
      }
    );
    if (!branchResp.ok) {
      setStep("step-auth", { ok: false, detail: `Branch '${branch}' not found` });
      statusText.innerHTML = `<span class="err">Branch '${branch}' not found (HTTP ${branchResp.status}).</span>`;
      return;
    }

    setStep("step-auth", { ok: true, detail: `Connected to ${owner}/${repo} (${branch})` });
    statusText.innerHTML = `<span class="ok">GitHub auth, write access, and branch '${branch}' verified.</span>`;
  } catch (err) {
    setStep("step-auth", { ok: false, detail: err.message });
    statusText.innerHTML = `<span class="err">Network error: ${err.message}</span>`;
  }
});

manualBtn.addEventListener("click", () => {
  const sentAt = new Date().toISOString().slice(11, 23);
  manualBtn.disabled = true;
  manualBtn.textContent = "Syncing latest accepted submission...";
  statusText.textContent = "Sending sync request to background service worker...";
  logsPre.textContent = `[${sentAt}] Popup request sent`;
  logsDetails.open = true;

  chrome.runtime.sendMessage({ type: "SYNC_LATEST_ACCEPTED", sentAt }, (response) => {
    // IMPORTANT: Read chrome.runtime.lastError synchronously BEFORE any async call.
    const runtimeErr = chrome.runtime.lastError ? chrome.runtime.lastError.message : null;

    manualBtn.disabled = false;
    manualBtn.textContent = "Sync Latest Accepted Submission";

    chrome.storage.local.get("syncPipeline", ({ syncPipeline }) => {
      if (syncPipeline) renderPipeline(syncPipeline);

      if (runtimeErr) {
        appendPopupLog(`Runtime messaging error: ${runtimeErr}`);
        statusText.innerHTML = `<span class="err">Extension messaging error:</span> ${runtimeErr}`;
        return;
      }
      if (!response) {
        const fallback =
          syncPipeline?.error ||
          "Background service worker closed without returning a response (check chrome://extensions service worker console).";
        appendPopupLog(`No response object: ${fallback}`);
        statusText.innerHTML = `<span class="err">Sync failed:</span> ${fallback}`;
        return;
      }
      if (!response.ok) {
        const stageTag = response.stage ? ` [${response.stage}]` : "";
        const errText = response.error || syncPipeline?.error || "Background handler returned ok: false without details.";
        statusText.innerHTML = `<span class="err">Sync failed${stageTag}:</span> ${errText}`;
        return;
      }
      if (response.result?.status === "skipped") {
        statusText.innerHTML = `<span class="ok">Already synced:</span> <code>${response.result.path}</code>`;
      } else {
        statusText.innerHTML = `<span class="ok">Uploaded:</span> <code>${response.result.path}</code>`;
      }
    });
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.syncPipeline?.newValue) {
    renderPipeline(changes.syncPipeline.newValue);
  }
});

loadState();
