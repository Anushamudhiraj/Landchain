const API = "http://localhost:3001/api";

// --- Load stats cards on page load ---
async function loadStats() {
  const ids = ["stat-total", "stat-verified", "stat-pending", "stat-users"];
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.textContent = "…";
  });

  try {
    const res = await fetch(`${API}/land/stats`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    document.getElementById("stat-total").textContent = data.total ?? 0;
    document.getElementById("stat-verified").textContent = data.verified ?? 0;
    document.getElementById("stat-pending").textContent = data.pending ?? 0;
    document.getElementById("stat-users").textContent = data.users ?? 0;
  } catch (err) {
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = "—";
    });
    console.warn("Stats unavailable:", err.message);
  }
}

// --- Load all land IDs ---
async function loadAllLands() {
  showTab("search", null);
  const resultEl = document.getElementById("searchResult");
  const badge = document.getElementById("filterBadge");
  badge.classList.add("hidden");
  showResult(resultEl, "loading", "<p>Fetching all land records…</p>");

  try {
    const res = await fetch(`${API}/land/`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    if (!data.landIds || data.landIds.length === 0) {
      showResult(resultEl, "success", "<p>No land records found on chain.</p>");
      return;
    }

    const rows = data.landIds
      .map(
        (id) =>
          `<li class="land-id-item" onclick="document.getElementById('searchId').value='${id}'; searchLand();">${id}</li>`
      )
      .join("");

    showResult(
      resultEl,
      "success",
      `<p><strong>${data.total} land records</strong> registered on chain:</p>
       <ul class="land-id-list">${rows}</ul>`
    );
  } catch (err) {
    showResult(resultEl, "error", `<p>Failed to load records: ${err.message}</p>`);
  }
}

// --- Filter by verification status (called from stat cards) ---
async function filterByStatus(status) {
  showTab("search", null);
  const resultEl = document.getElementById("searchResult");
  const badge = document.getElementById("filterBadge");

  badge.textContent = `Showing: ${status === "verified" ? "✅ Verified" : "⏳ Pending"} records`;
  badge.className = `filter-badge filter-${status}`;

  showResult(resultEl, "loading", "<p>Fetching land IDs…</p>");

  try {
    const listRes = await fetch(`${API}/land/`);
    if (!listRes.ok) throw new Error(`HTTP ${listRes.status}`);
    const listData = await listRes.json();

    if (!listData.landIds || listData.landIds.length === 0) {
      showResult(resultEl, "success", "<p>No land records found on chain.</p>");
      return;
    }

    showResult(resultEl, "loading", `<p>Checking ${listData.landIds.length} records…</p>`);

    const records = await Promise.all(
      listData.landIds.map(async (id) => {
        try {
          const r = await fetch(`${API}/land/${encodeURIComponent(id)}`);
          return r.ok ? await r.json() : null;
        } catch {
          return null;
        }
      })
    );

    const filtered = records.filter(
      (r) => r && (status === "verified" ? r.verified : !r.verified)
    );

    if (filtered.length === 0) {
      showResult(resultEl, "success", `<p>No ${status} records found.</p>`);
      return;
    }

    const rows = filtered
      .map(
        (r) =>
          `<li class="land-id-item" onclick="document.getElementById('searchId').value='${r.landId}'; searchLand();">
            ${r.landId} — <em>${r.ownerName}</em>
            ${r.verified ? '<span class="badge verified">✓ Verified</span>' : '<span class="badge unverified">⚠ Pending</span>'}
          </li>`
      )
      .join("");

    showResult(
      resultEl,
      "success",
      `<p><strong>${filtered.length}</strong> ${status} record(s):</p>
       <ul class="land-id-list">${rows}</ul>`
    );
  } catch (err) {
    showResult(resultEl, "error", `<p>Failed: ${err.message}</p>`);
  }
}

// --- Tab navigation ---
function showTab(name, clickedBtn) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById(`tab-${name}`).classList.add("active");
  if (clickedBtn) {
    clickedBtn.classList.add("active");
  } else {
    // highlight matching nav button
    document.querySelectorAll(".nav-btn").forEach((b) => {
      if (b.getAttribute("onclick") && b.getAttribute("onclick").includes(`'${name}'`)) {
        b.classList.add("active");
      }
    });
  }
}

// --- Register Land ---
document.getElementById("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const resultEl = document.getElementById("registerResult");
  const btn = form.querySelector("button[type=submit]");

  btn.disabled = true;
  btn.textContent = "Processing...";
  showResult(resultEl, "loading", buildPipelineHTML("extraction"));

  const formData = new FormData(form);
  const privateKey = document.getElementById("regPrivKey").value;

  try {
    const res = await fetch(`${API}/land/register`, {
      method: "POST",
      headers: { "x-private-key": privateKey },
      body: formData,
    });

    const data = await res.json();

    if (data.success) {
      showResult(
        resultEl,
        "success",
        `${buildPipelineHTML("complete")}
        <p><strong>Land registered successfully!</strong></p>
        <p>Land ID: <code>${data.landId}</code></p>
        <p>IPFS Hash: <code>${data.ipfsHash}</code></p>
        <p>Merkle Root: <code>${data.merkleRoot}</code></p>
        <p>Tx Hash: <code>${data.blockchain?.txHash || "N/A"}</code></p>
        <p>Block: ${data.blockchain?.blockNumber || "N/A"}</p>`
      );
      loadStats(); // refresh cards
    } else {
      showResult(
        resultEl,
        "error",
        `<p>Error at stage: <strong>${data.stage}</strong></p>
        <p>${data.error || JSON.stringify(data.errors)}</p>`
      );
    }
  } catch (err) {
    showResult(resultEl, "error", `<p>Request failed: ${err.message}</p>`);
  }

  btn.disabled = false;
  btn.textContent = "Submit via Fog Node";
});

// --- Search Land ---
async function searchLand() {
  const landId = document.getElementById("searchId").value.trim();
  const resultEl = document.getElementById("searchResult");

  if (!landId) return;

  showResult(resultEl, "loading", "<p>Fetching from blockchain...</p>");

  try {
    const res = await fetch(`${API}/land/${encodeURIComponent(landId)}`);
    const data = await res.json();

    if (res.ok) {
      const verifiedBadge = data.verified
        ? '<span class="badge verified">✓ Verified</span>'
        : '<span class="badge unverified">⚠ Unverified</span>';
      const leasedBadge = data.isLeased
        ? '<span class="badge leased">Leased</span>'
        : "";

      showResult(
        resultEl,
        "success",
        `<p><strong>${data.landId}</strong> ${verifiedBadge} ${leasedBadge}</p>
        <pre>${JSON.stringify(data, null, 2)}</pre>`
      );
    } else {
      showResult(resultEl, "error", `<p>${data.error}</p>`);
    }
  } catch (err) {
    showResult(resultEl, "error", `<p>${err.message}</p>`);
  }
}

// Allow Enter key in search
document.getElementById("searchId").addEventListener("keydown", (e) => {
  if (e.key === "Enter") searchLand();
});

// --- Transfer Land ---
document.getElementById("transferForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const resultEl = document.getElementById("transferResult");
  const btn = form.querySelector("button[type=submit]");
  const privateKey = document.getElementById("txPrivKey").value;

  btn.disabled = true;
  btn.textContent = "Processing...";

  const body = {
    newOwnerWallet: form.newOwnerWallet.value,
    newOwnerName: form.newOwnerName.value,
    newOwnerAddress: form.newOwnerAddress.value,
    txNote: form.txNote.value,
  };

  try {
    const res = await fetch(`${API}/land/${encodeURIComponent(form.landId.value)}/transfer`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-private-key": privateKey,
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();

    if (data.success) {
      showResult(
        resultEl,
        "success",
        `<p>Transfer successful!</p>
        <p>Tx Hash: <code>${data.txHash}</code></p>
        <p>Block: ${data.blockNumber}</p>`
      );
      loadStats(); // refresh cards
    } else {
      showResult(resultEl, "error", `<p>${data.error}</p>`);
    }
  } catch (err) {
    showResult(resultEl, "error", `<p>${err.message}</p>`);
  }

  btn.disabled = false;
  btn.textContent = "Transfer Ownership";
});

// --- Fog Node Status ---
async function checkFogStatus() {
  const resultEl = document.getElementById("statusResult");
  showResult(resultEl, "loading", "<p>Pinging fog node...</p>");

  try {
    const res = await fetch(`${API}/land/status`);
    const data = await res.json();
    showResult(
      resultEl,
      "success",
      `<p>Fog Node: <strong>${data.nodeId}</strong> — <span style="color:#68d391">${data.status}</span></p>
      <p>Region: ${data.region}</p>
      <p>Timestamp: ${data.timestamp}</p>`
    );
  } catch (err) {
    showResult(resultEl, "error", `<p>Fog node unreachable: ${err.message}</p>`);
  }
}

// --- Helpers ---
function showResult(el, type, html) {
  el.className = `result ${type === "loading" ? "" : type}`;
  el.innerHTML = html;
  el.classList.remove("hidden");
}

function buildPipelineHTML(activeStage) {
  const stages = ["extraction", "hashing", "ipfs_upload", "blockchain", "complete"];
  const labels = ["Extract", "Hash", "IPFS Upload", "Blockchain", "Done"];
  const activeIdx = stages.indexOf(activeStage);

  return `<div class="pipeline-steps">
    ${stages
      .map((s, i) => {
        let cls = "step";
        if (i < activeIdx) cls += " done";
        else if (i === activeIdx) cls += " active";
        return `<span class="${cls}">${labels[i]}</span>`;
      })
      .join("→")}
  </div>`;
}

// --- Init: load stats when page loads ---
document.addEventListener("DOMContentLoaded", loadStats);
