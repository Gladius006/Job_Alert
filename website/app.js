const STORAGE_APPLIED_KEY = "job_cc_applied_overrides_v1";
const STORAGE_THEME_KEY = "job_cc_theme_v1";

let appData = null;
let currentTab = "all";
let appliedOverrides = JSON.parse(localStorage.getItem(STORAGE_APPLIED_KEY) || "{}");

const els = {
  kpiGrid: document.getElementById("kpiGrid"),
  radarSection: document.getElementById("radarSection"),
  radarGrid: document.getElementById("radarGrid"),
  tabBar: document.getElementById("tabBar"),
  filterBar: document.getElementById("filterBar"),
  searchInput: document.getElementById("searchInput"),
  statusFilter: document.getElementById("statusFilter"),
  accountFilter: document.getElementById("accountFilter"),
  hideExpired: document.getElementById("hideExpired"),
  contentArea: document.getElementById("contentArea"),
  syncStatus: document.getElementById("syncStatus"),
  syncBtn: document.getElementById("syncBtn"),
  notifyBtn: document.getElementById("notifyBtn"),
  sheetLinkBtn: document.getElementById("sheetLinkBtn"),
  themeToggle: document.getElementById("themeToggle"),
  drawerBackdrop: document.getElementById("drawerBackdrop"),
  drawerCategory: document.getElementById("drawerCategory"),
  drawerTitle: document.getElementById("drawerTitle"),
  drawerSubtitle: document.getElementById("drawerSubtitle"),
  drawerBody: document.getElementById("drawerBody"),
  closeDrawer: document.getElementById("closeDrawer"),
  toast: document.getElementById("toast"),
};

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.add("hidden"), 2600);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function linkify(text) {
  const escaped = escapeHtml(text);
  return escaped.replace(
    /(https?:\/\/[^\s)]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
  );
}

function getItemId(item) {
  return `${item._category}::${item.company}::${item.role}`;
}

function getStatusBucket(item) {
  const id = getItemId(item);
  if (appliedOverrides[id]) return "applied";
  const s = (item.status || "").toLowerCase();
  if (s.includes("urgent") || s.includes("action needed") || s.includes("test dec 14")) return "urgent";
  if (s.includes("expired") || s.includes("passed") || s.includes("closed")) return "expired";
  if (s.includes("applied")) return "applied";
  if (s.includes("watching")) return "watch";
  return "open";
}

function getStatusBadge(item) {
  const id = getItemId(item);
  const label = appliedOverrides[id] ? "Applied (Local)" : item.status || "Open";
  const bucket = getStatusBucket(item);
  const cls =
    bucket === "urgent"
      ? "badge-urgent"
      : bucket === "applied"
      ? "badge-applied"
      : bucket === "expired"
      ? "badge-expired"
      : bucket === "watch"
      ? "badge-watch"
      : "badge-open";
  return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
}

function buildResumeMap(docs) {
  const map = {};
  (docs || []).forEach((d) => {
    if (d.category === "Resume" && d.name && d.link) {
      map[d.name.trim()] = d.link.trim();
    }
  });
  return map;
}

function normalizeOpportunities(data) {
  const tag = (arr, catKey, catLabel) =>
    (arr || []).map((item) => ({
      ...item,
      _catKey: catKey,
      _category: catLabel,
    }));

  return [
    ...tag(data.campusPlacement, "campus", "Campus Placement"),
    ...tag(data.offCampusPlacements, "offcampus", "Off-Campus"),
    ...tag(data.internships, "internships", "Internship"),
    ...tag(data.permanentJobs, "permanent", "Permanent Job"),
  ];
}

function renderKPIs(opps, docs) {
  const openCount = opps.filter((o) => ["open", "urgent"].includes(getStatusBucket(o))).length;
  const urgentCount = opps.filter((o) => getStatusBucket(o) === "urgent").length;
  const appliedCount = opps.filter((o) => getStatusBucket(o) === "applied").length;
  const resumeCount = (docs || []).filter((d) => d.category === "Resume").length;

  const cards = [
    { label: "Total Tracked", value: opps.length, sub: "Across all 4 placement tabs" },
    { label: "Open / Actionable", value: openCount, sub: "Ready to apply or review" },
    { label: "Urgent Deadlines", value: urgentCount, sub: "Immediate attention needed" },
    { label: "Applied", value: appliedCount, sub: "Submitted / pending update" },
    { label: "Resumes & Portals", value: (docs || []).length, sub: `${resumeCount} tailored PDFs on Drive` },
  ];

  els.kpiGrid.innerHTML = cards
    .map(
      (c) => `
      <div class="kpi-card">
        <span class="kpi-label">${escapeHtml(c.label)}</span>
        <span class="kpi-value">${c.value}</span>
        <span class="kpi-sub">${escapeHtml(c.sub)}</span>
      </div>`
    )
    .join("");
}

function renderRadar(opps, resumeMap) {
  const urgentItems = opps.filter((o) => getStatusBucket(o) === "urgent");
  if (!urgentItems.length) {
    els.radarSection.style.display = "none";
    return;
  }
  els.radarSection.style.display = "flex";
  els.radarGrid.innerHTML = urgentItems
    .map((item) => {
      const resumeUrl = resumeMap[item.recommendedResume];
      return `
      <article class="radar-card">
        <div class="card-top">
          <div class="badges-row">
            <span class="badge badge-cat">${escapeHtml(item._category)}</span>
            ${getStatusBadge(item)}
          </div>
          <span class="meta-val" style="font-size:12px;color:var(--rose)">Due: ${escapeHtml(item.deadline)}</span>
        </div>
        <div>
          <h3 class="card-company">${escapeHtml(item.company)}</h3>
          <p class="card-role">${escapeHtml(item.role)}</p>
        </div>
        <p class="card-notes">${escapeHtml(item.notes)}</p>
        <div class="card-actions">
          ${
            item.portalLink
              ? `<a class="btn btn-primary" href="${escapeHtml(item.portalLink)}" target="_blank" rel="noopener noreferrer">Open Portal ↗</a>`
              : ""
          }
          ${
            resumeUrl
              ? `<a class="btn btn-secondary" href="${escapeHtml(resumeUrl)}" target="_blank" rel="noopener noreferrer">Resume ↗</a>`
              : ""
          }
          <button class="btn btn-ghost" data-detail-id="${escapeHtml(getItemId(item))}">Details</button>
        </div>
      </article>`;
    })
    .join("");
}

function renderDocuments(docs) {
  const groups = {};
  (docs || []).forEach((d) => {
    const cat = d.category || "Other";
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(d);
  });

  const q = els.searchInput.value.trim().toLowerCase();

  const html = Object.entries(groups)
    .map(([cat, items]) => {
      const filtered = items.filter(
        (d) =>
          !q ||
          [d.name, d.whenToUse, d.source, d.link].some((v) =>
            (v || "").toLowerCase().includes(q)
          )
      );
      if (!filtered.length) return "";
      return `
      <div class="docs-group">
        <h3 class="docs-group-title">${escapeHtml(cat)}s (${filtered.length})</h3>
        <div class="cards-grid">
          ${filtered
            .map((d) => {
              const isUrl = (d.link || "").startsWith("http");
              return `
              <article class="doc-card">
                <div class="badges-row">
                  <span class="badge badge-cat">${escapeHtml(d.category)}</span>
                  <span class="badge badge-open">${escapeHtml(d.source)}</span>
                </div>
                <div>
                  <h4 class="card-company">${escapeHtml(d.name)}</h4>
                  <p class="card-role">${escapeHtml(d.whenToUse)}</p>
                </div>
                <div class="card-actions">
                  ${
                    isUrl
                      ? `<a class="btn btn-primary" href="${escapeHtml(d.link)}" target="_blank" rel="noopener noreferrer">Open Link ↗</a>`
                      : ""
                  }
                  <button class="btn btn-secondary" data-copy="${escapeHtml(d.link)}">Copy ${isUrl ? "URL" : "Value"}</button>
                </div>
              </article>`;
            })
            .join("")}
        </div>
      </div>`;
    })
    .join("");

  els.contentArea.innerHTML =
    html || `<div class="empty-state">No documents or portals match your search.</div>`;
}

function renderOpportunities(opps, resumeMap) {
  const q = els.searchInput.value.trim().toLowerCase();
  const statusVal = els.statusFilter.value;
  const accountVal = els.accountFilter.value;
  const hideExpired = els.hideExpired.checked;

  const filtered = opps.filter((item) => {
    if (currentTab !== "all" && item._catKey !== currentTab) return false;
    const bucket = getStatusBucket(item);
    if (hideExpired && bucket === "expired") return false;
    if (statusVal !== "all" && bucket !== statusVal) return false;
    if (accountVal !== "all" && (item.emailAccount || "").toLowerCase() !== accountVal.toLowerCase()) {
      return false;
    }
    if (q) {
      const haystack = [
        item.company,
        item.role,
        item.domain,
        item.type,
        item.compensation,
        item.notes,
        item.emailAccount,
        item.recommendedResume,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    els.contentArea.innerHTML = `<div class="empty-state">No opportunities match your current filters. Try clearing the search or unchecking "Hide Expired".</div>`;
    return;
  }

  els.contentArea.innerHTML = `<div class="cards-grid">${filtered
    .map((item) => {
      const bucket = getStatusBucket(item);
      const id = getItemId(item);
      const isLocalApplied = !!appliedOverrides[id];
      const resumeUrl = resumeMap[item.recommendedResume];
      return `
      <article class="opp-card ${bucket === "expired" ? "is-expired" : ""}">
        <div class="card-top">
          <div class="badges-row">
            <span class="badge badge-cat">${escapeHtml(item._category)}</span>
            ${getStatusBadge(item)}
          </div>
          <button class="btn btn-ghost" data-toggle-applied="${escapeHtml(id)}" title="Toggle local applied mark">
            ${isLocalApplied ? "✓ Applied" : "Mark Applied"}
          </button>
        </div>

        <div>
          <h3 class="card-company">${escapeHtml(item.company)}</h3>
          <p class="card-role">${escapeHtml(item.role)}</p>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">Comp / Benefit</span>
            <span class="meta-val" title="${escapeHtml(item.compensation)}">${escapeHtml(item.compensation || "-")}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Deadline</span>
            <span class="meta-val" title="${escapeHtml(item.deadline)}">${escapeHtml(item.deadline || "-")}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Account</span>
            <span class="meta-val" title="${escapeHtml(item.emailAccount)}">${escapeHtml(item.emailAccount || "-")}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Resume</span>
            <span class="meta-val" title="${escapeHtml(item.recommendedResume)}">${escapeHtml(item.recommendedResume || "-")}</span>
          </div>
        </div>

        <p class="card-notes" title="${escapeHtml(item.notes)}">${escapeHtml(item.notes || "No additional notes.")}</p>

        <div class="card-actions">
          ${
            item.portalLink
              ? `<a class="btn btn-primary" href="${escapeHtml(item.portalLink)}" target="_blank" rel="noopener noreferrer">Apply / Portal ↗</a>`
              : ""
          }
          ${
            resumeUrl
              ? `<a class="btn btn-secondary" href="${escapeHtml(resumeUrl)}" target="_blank" rel="noopener noreferrer">Open Resume ↗</a>`
              : ""
          }
          <button class="btn btn-ghost" data-detail-id="${escapeHtml(id)}">Details</button>
        </div>
      </article>`;
    })
    .join("")}</div>`;
}

function openDrawer(item, resumeMap) {
  const resumeUrl = resumeMap[item.recommendedResume];
  els.drawerCategory.className = "badge badge-cat";
  els.drawerCategory.textContent = item._category;
  els.drawerTitle.textContent = item.company;
  els.drawerSubtitle.textContent = item.role;

  const fields = [
    ["Status", item.status],
    ["Deadline", item.deadline],
    ["Compensation / Prize / Benefit", item.compensation],
    ["Eligibility / Batch", item.eligibility || item.domain || item.type],
    ["Duration / Location", item.durationLocation || item.location],
    ["Email Account", item.emailAccount],
    ["Shortlisted?", item.shortlisted],
    ["Recommended Resume", resumeUrl ? `${item.recommendedResume} — ${resumeUrl}` : item.recommendedResume],
    ["Apply / Portal Link", item.portalLink],
    ["Notes & Steps", item.notes],
  ];

  els.drawerBody.innerHTML =
    fields
      .filter(([, val]) => val && val !== "-")
      .map(
        ([label, val]) => `
        <div class="drawer-field">
          <label>${escapeHtml(label)}</label>
          <p>${linkify(val)}</p>
        </div>`
      )
      .join("") +
    `<div class="card-actions" style="padding-top:12px;border-top:1px solid var(--border)">
      ${
        item.portalLink
          ? `<a class="btn btn-primary" href="${escapeHtml(item.portalLink)}" target="_blank" rel="noopener noreferrer">Open Portal ↗</a>`
          : ""
      }
      ${
        resumeUrl
          ? `<a class="btn btn-secondary" href="${escapeHtml(resumeUrl)}" target="_blank" rel="noopener noreferrer">Open Recommended Resume ↗</a>`
          : ""
      }
    </div>`;

  els.drawerBackdrop.classList.remove("hidden");
  els.drawerBackdrop.setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  els.drawerBackdrop.classList.add("hidden");
  els.drawerBackdrop.setAttribute("aria-hidden", "true");
}

function renderAll() {
  if (!appData) return;
  const opps = normalizeOpportunities(appData);
  const resumeMap = buildResumeMap(appData.usefulDocuments);

  if (appData.sheetUrl) {
    els.sheetLinkBtn.href = appData.sheetUrl;
  }
  if (appData.lastSynced) {
    const dt = new Date(appData.lastSynced);
    els.syncStatus.textContent = isNaN(dt)
      ? `Synced: ${appData.lastSynced}`
      : `Synced: ${dt.toLocaleString()}`;
  }

  renderKPIs(opps, appData.usefulDocuments);
  renderRadar(opps, resumeMap);

  const isDocs = currentTab === "documents";
  els.statusFilter.style.display = isDocs ? "none" : "";
  els.accountFilter.style.display = isDocs ? "none" : "";
  els.hideExpired.parentElement.style.display = isDocs ? "none" : "";

  if (isDocs) {
    renderDocuments(appData.usefulDocuments);
  } else {
    renderOpportunities(opps, resumeMap);
  }
}

async function loadData() {
  try {
    const res = await fetch("/api/data");
    if (!res.ok) throw new Error("API unavailable");
    appData = await res.json();
  } catch {
    const res = await fetch("data.json");
    appData = await res.json();
  }
  renderAll();
}

async function syncSheet() {
  els.syncBtn.disabled = true;
  els.syncBtn.querySelector("span:last-child").textContent = "Syncing...";
  try {
    const res = await fetch("/api/sync", { method: "POST" });
    if (res.status === 404 || res.status === 405) {
      throw new Error("STATIC_HOST");
    }
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.error || "Sync failed");
    appData = json.data;
    renderAll();
    showToast("Synced live data from Google Sheet!");
  } catch (err) {
    if (err.message === "STATIC_HOST") {
      showToast("Live Sync requires running local server.py; showing latest committed data.");
    } else {
      showToast(`Sync unavailable on static host — run python server.py locally to sync.`);
    }
  } finally {
    els.syncBtn.disabled = false;
    els.syncBtn.querySelector("span:last-child").textContent = "Sync Sheet";
  }
}

async function sendTestNotify() {
  try {
    const res = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Job Command Center",
        message: "Test notification triggered from your website!",
        priority: "default",
      }),
    });
    if (res.status === 404 || res.status === 405) {
      throw new Error("STATIC_HOST");
    }
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json.error || "Failed");
    showToast("Push notification sent to your phone!");
  } catch (err) {
    if (err.message === "STATIC_HOST") {
      showToast("Push alerts run via local server.py or Google Apps Script.");
    } else {
      showToast("Push alerts require running local server.py.");
    }
  }
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_THEME_KEY) || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  els.themeToggle.textContent = saved === "dark" ? "☀" : "☾";
}

// Event Listeners
els.tabBar.addEventListener("click", (e) => {
  const btn = e.target.closest(".tab-btn");
  if (!btn) return;
  currentTab = btn.dataset.tab;
  els.tabBar.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b === btn);
    b.setAttribute("aria-selected", b === btn ? "true" : "false");
  });
  renderAll();
});

[els.searchInput, els.statusFilter, els.accountFilter, els.hideExpired].forEach((el) => {
  el.addEventListener("input", renderAll);
  el.addEventListener("change", renderAll);
});

document.addEventListener("click", (e) => {
  const copyBtn = e.target.closest("[data-copy]");
  if (copyBtn) {
    navigator.clipboard.writeText(copyBtn.dataset.copy).then(() => {
      showToast("Copied to clipboard!");
    });
    return;
  }

  const toggleBtn = e.target.closest("[data-toggle-applied]");
  if (toggleBtn) {
    const id = toggleBtn.dataset.toggleApplied;
    if (appliedOverrides[id]) {
      delete appliedOverrides[id];
    } else {
      appliedOverrides[id] = true;
    }
    localStorage.setItem(STORAGE_APPLIED_KEY, JSON.stringify(appliedOverrides));
    renderAll();
    return;
  }

  const detailBtn = e.target.closest("[data-detail-id]");
  if (detailBtn && appData) {
    const id = detailBtn.dataset.detailId;
    const opps = normalizeOpportunities(appData);
    const match = opps.find((o) => getItemId(o) === id);
    if (match) {
      openDrawer(match, buildResumeMap(appData.usefulDocuments));
    }
  }
});

els.closeDrawer.addEventListener("click", closeDrawer);
els.drawerBackdrop.addEventListener("click", (e) => {
  if (e.target === els.drawerBackdrop) closeDrawer();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
});

els.syncBtn.addEventListener("click", syncSheet);
els.notifyBtn.addEventListener("click", sendTestNotify);
els.themeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(STORAGE_THEME_KEY, next);
  els.themeToggle.textContent = next === "dark" ? "☀" : "☾";
});

initTheme();
loadData();
