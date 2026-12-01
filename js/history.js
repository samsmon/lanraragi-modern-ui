// =========================================================================
// Reading History, Local Storage Manager & Server Continue Merge
// =========================================================================
let historySourceFilter = "all";
let serverContinueCache = [];

var ReadingHistory = {
  STORAGE_KEY: "lrr_reading_history",

  getAll() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      console.warn("Failed to read reading history:", e);
      return {};
    }
  },

  getProgress(arcid, fallbackItem = null) {
    if (!arcid) return null;
    const all = this.getAll();
    if (all[arcid]) return all[arcid];
    if (fallbackItem && fallbackItem.progress && fallbackItem.progress > 0) {
      return {
        arcid: fallbackItem.arcid,
        lastPage: fallbackItem.progress,
        pagecount: fallbackItem.pagecount || 0,
        title: fallbackItem.title || "",
        tags: fallbackItem.tags || "",
        updatedAt: fallbackItem.lastreadtime ? fallbackItem.lastreadtime * 1000 : Date.now()
      };
    }
    return null;
  },

  saveProgress(arcid, page, pagecount, meta = {}) {
    if (!arcid || !page) return;
    try {
      const all = this.getAll();
      const existing = all[arcid] || {};
      const activeArchive = (typeof currentArchive !== "undefined" && currentArchive && currentArchive.arcid === arcid) ? currentArchive : null;
      let title = meta.title || existing.title || (activeArchive ? activeArchive.title : "");
      let tags = meta.tags !== undefined ? meta.tags : (existing.tags !== undefined ? existing.tags : (activeArchive ? activeArchive.tags : ""));
      const totalPages = pagecount || existing.pagecount || (activeArchive ? activeArchive.pagecount : 0) || 0;

      all[arcid] = {
        arcid,
        lastPage: page,
        pagecount: totalPages,
        title: title || "Untitled Manga",
        tags: tags || "",
        updatedAt: Date.now()
      };
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
      this.syncBackend(arcid, page);
    } catch (e) {
      console.warn("Failed to save reading history:", e);
    }
  },

  async syncBackend(arcid, page) {
    try {
      await fetch(API.archiveProgress(arcid, Number(page) || 1), { method: "PUT" });
    } catch (err) {
      console.debug("Backend progress sync failed:", err);
    }
  },

  removeProgress(arcid) {
    if (!arcid) return;
    try {
      const all = this.getAll();
      if (all[arcid]) {
        delete all[arcid];
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
      }
      if (typeof fetch === "function" && typeof API !== "undefined") {
        fetch(API.archiveProgress(arcid, 0), { method: "PUT" }).catch((err) => {
          console.debug("Backend progress clear failed:", err);
        });
      }
    } catch (e) {
      console.warn("Failed to remove progress:", e);
    }
  },

  async syncFromServer() {
    try {
      const res = await fetch(`${API.SEARCH}?sortby=lastread&order=desc&length=200&start=0`);
      if (!res.ok) return;
      const data = await res.json();
      if (!Array.isArray(data?.data)) return;
      const serverItems = data.data.filter((d) => (Number(d.lastreadtime) || 0) > 0 || (Number(d.progress) || 0) > 0);
      serverContinueCache = serverItems.filter((d) => (Number(d.progress) || 0) > 0);
      const { merged, changed, updatedIds } = mergeServerHistoryIntoLocal(this.getAll(), serverItems);
      if (changed) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(merged));
        if (typeof drawHistoryList === "function") drawHistoryList();
        if (typeof updateCardProgressUI === "function") {
          updatedIds.forEach((id) => updateCardProgressUI(id));
        }
      }
    } catch (err) {
      console.debug("Server history sync unavailable:", err);
    }
  },

  clearAll() {
    try { localStorage.removeItem(this.STORAGE_KEY); } catch (e) {}
  },

  getList() {
    return Object.values(this.getAll()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
};

function mergeServerHistoryIntoLocal(localMap, serverItems) {
  const merged = { ...(localMap || {}) };
  const updatedIds = [];
  let changed = false;
  (serverItems || []).forEach((srv) => {
    if (!srv?.arcid) return;
    const srvTs = srv.lastreadtime ? Number(srv.lastreadtime) * 1000 : 0;
    const srvPage = Number(srv.progress) || 0;
    if (srvTs <= 0 && srvPage <= 0) return;
    const existing = merged[srv.arcid];
    if (!existing || srvTs > (existing.updatedAt || 0)) {
      merged[srv.arcid] = {
        arcid: srv.arcid,
        lastPage: srvPage || 1,
        pagecount: Number(srv.pagecount) || existing?.pagecount || 0,
        title: srv.title || existing?.title || "Untitled Manga",
        tags: srv.tags !== undefined ? srv.tags : (existing?.tags || ""),
        updatedAt: srvTs || Date.now()
      };
      updatedIds.push(srv.arcid);
      changed = true;
    } else if (!existing.pagecount && srv.pagecount) {
      merged[srv.arcid] = { ...existing, pagecount: Number(srv.pagecount) };
      changed = true;
    }
  });
  return { merged, changed, updatedIds };
}

function mergeHistoryItems(localItems, serverItems) {
  const byId = new Map();
  localItems.forEach((item) => {
    if (item?.arcid) byId.set(item.arcid, { ...item, source: "local" });
  });
  serverItems.forEach((srv) => {
    if (!srv?.arcid) return;
    const srvEntry = {
      arcid: srv.arcid,
      lastPage: Number(srv.progress) || 1,
      pagecount: Number(srv.pagecount) || 0,
      title: srv.title || "Untitled Manga",
      tags: srv.tags || "",
      updatedAt: srv.lastreadtime ? Number(srv.lastreadtime) * 1000 : 0,
      source: "server"
    };
    const existing = byId.get(srv.arcid);
    if (!existing) {
      byId.set(srv.arcid, srvEntry);
    } else {
      const pickServer = srvEntry.updatedAt > (existing.updatedAt || 0);
      byId.set(srv.arcid, {
        arcid: srv.arcid,
        lastPage: pickServer ? srvEntry.lastPage : existing.lastPage,
        pagecount: existing.pagecount || srvEntry.pagecount,
        title: existing.title || srvEntry.title,
        tags: existing.tags || srvEntry.tags,
        updatedAt: Math.max(existing.updatedAt || 0, srvEntry.updatedAt || 0),
        source: "both"
      });
    }
  });
  return Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function setHistorySourceFilter(src) {
  historySourceFilter = src || "all";
  drawHistoryList();
}

function drawHistoryList() {
  const container = document.getElementById("history-list");
  const badge = document.getElementById("history-count-badge");
  const sidebarBadge = document.getElementById("sidebar-history-count");
  if (!container) return;

  const localItems = ReadingHistory.getList();
  const merged = mergeHistoryItems(localItems, serverContinueCache);
  const filtered = merged.filter((item) => {
    if (historySourceFilter === "local") return item.source === "local" || item.source === "both";
    if (historySourceFilter === "server") return item.source === "server" || item.source === "both";
    return true;
  });

  if (badge) badge.innerText = `${filtered.length} ${filtered.length === 1 ? "item" : "items"}`;
  if (sidebarBadge) sidebarBadge.innerText = localItems.length;
  if (typeof currentArchiveList !== "undefined" && document.getElementById("view-history")?.classList.contains("active")) {
    currentArchiveList = filtered;
  }

  const pillsHtml = `
    <div class="history-filter-pills">
      <button type="button" class="badge${historySourceFilter === "all" ? " active" : ""}" aria-pressed="${historySourceFilter === "all"}" onclick="setHistorySourceFilter('all')">All (${merged.length})</button>
      <button type="button" class="badge${historySourceFilter === "local" ? " active" : ""}" aria-pressed="${historySourceFilter === "local"}" onclick="setHistorySourceFilter('local')">This Device</button>
      <button type="button" class="badge${historySourceFilter === "server" ? " active" : ""}" aria-pressed="${historySourceFilter === "server"}" onclick="setHistorySourceFilter('server')">Server Continue</button>
    </div>`;

  if (filtered.length === 0) {
    container.innerHTML = pillsHtml + `
      <div class="history-empty-state">
        <svg aria-hidden="true" style="width: 48px; height: 48px; color: var(--muted);" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <div style="font-size: 15px; font-weight: 600; color: var(--foreground);">No reading history yet</div>
        <div style="font-size: 13px; max-width: 320px; line-height: 1.4;">Manga you read on this device or server will appear here with your progress.</div>
        <a class="btn btn-secondary" href="?page=1" onclick="return handleSpaLinkClick(event, () => switchMainView('library'))">Browse Library</a>
      </div>`;
    return;
  }

  const cardsHtml = filtered.map(item => {
    const thumbUrl = escapeHtml(API.archiveThumbnail(item.arcid));
    const safeArcIdAttr = escapeHtml(item.arcid);
    const safeArcIdJs = escapeJs(item.arcid);
    const totalP = Number(item.pagecount) || 0;
    const curP = Number(item.lastPage) || 1;
    const percent = totalP > 0 ? Math.min(100, Math.round((curP / totalP) * 100)) : 0;
    const timeAgo = escapeHtml(formatRelativeTime(item.updatedAt));
    const detailHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: item.arcid, rp: null }) : `?id=${encodeURIComponent(item.arcid)}`);
    const resumeHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: item.arcid, rp: curP }) : `?id=${encodeURIComponent(item.arcid)}&rp=${curP}`);
    const startHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: item.arcid, rp: 1 }) : `?id=${encodeURIComponent(item.arcid)}&rp=1`);
    const sourceLabel = item.source === "server" ? "Server" : (item.source === "both" ? "Synced" : "Local");

    return `
      <div class="history-card" data-arcid="${safeArcIdAttr}">
        <a class="history-thumb-wrap" href="${detailHref}" onclick="return handleSpaLinkClick(event, () => openDrawerFromHistory('${safeArcIdJs}'))" title="View details">
          <img class="history-thumb" src="${thumbUrl}" loading="lazy" alt="${escapeHtml(item.title)}">
        </a>
        <div class="history-details">
          <a class="history-title" href="${detailHref}" onclick="return handleSpaLinkClick(event, () => openDrawerFromHistory('${safeArcIdJs}'))" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</a>
          <div class="history-meta-row">
            <span style="font-weight: 500; color: var(--foreground);">Page ${curP} of ${totalP || "?"} (${percent}%)</span>
            <span>&bull;</span>
            <span>${timeAgo || "Saved"}</span>
            <span class="history-source-tag">${sourceLabel}</span>
          </div>
          <div class="history-progress-track"><div class="history-progress-fill" style="width: ${percent}%;"></div></div>
          <div class="history-actions">
            <a class="btn btn-default btn-compact" href="${resumeHref}" onclick="return handleSpaLinkClick(event, () => openReader('${safeArcIdJs}', ${curP}))">
              <svg aria-hidden="true" style="width: 12px; height: 12px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              Resume (p. ${curP})
            </a>
            <a class="btn btn-outline btn-compact" href="${startHref}" onclick="return handleSpaLinkClick(event, () => openReader('${safeArcIdJs}', 1))">
              <svg aria-hidden="true" style="width: 12px; height: 12px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>
              From Start
            </a>
            ${item.source !== "server" ? `<button type="button" class="btn btn-ghost btn-icon" style="height: 28px; width: 28px; margin-left: auto; color: var(--muted);" title="Remove from local history" onclick="removeHistoryItem('${safeArcIdJs}')"><svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>` : ""}
          </div>
        </div>
      </div>`;
  }).join("");

  container.innerHTML = pillsHtml + cardsHtml;
}

async function renderHistoryView() {
  drawHistoryList();
  try {
    const res = await fetch(`${API.SEARCH}?sortby=lastread&order=desc&hidecompleted=true&length=24`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.data)) {
        serverContinueCache = data.data.filter(d => (Number(d.progress) || 0) > 0);
        drawHistoryList();
      }
    }
  } catch (err) {
    console.debug("Server continue fetch unavailable:", err);
  }
}

function openDrawerFromHistory(arcid, pushHistory = true) {
  const prog = ReadingHistory.getProgress(arcid) || serverContinueCache.find(s => s.arcid === arcid);
  if (!prog || typeof openDrawer !== "function") return;
  openDrawer({
    arcid: prog.arcid,
    title: prog.title,
    tags: prog.tags || "",
    pagecount: prog.pagecount || 0,
    progress: prog.progress || prog.lastPage
  }, pushHistory);
}

function removeHistoryItem(arcid) {
  ReadingHistory.removeProgress(arcid);
  drawHistoryList();
  updateCardProgressUI(arcid);
}

function clearReadingHistoryPrompt() {
  if (confirm("Are you sure you want to clear your local reading history?")) {
    ReadingHistory.clearAll();
    drawHistoryList();
    document.querySelectorAll(".card-progress-bar").forEach(b => b.remove());
    document.querySelectorAll(".progress-badge").forEach(b => { b.className = ""; });
  }
}

function updateCardProgressUI(arcid) {
  if (!arcid) return;
  const card = document.querySelector(`.manga-card[data-arcid="${escapeSelector(arcid)}"]`);
  if (!card) return;
  const prog = ReadingHistory.getProgress(arcid);
  const thumbWrap = card.querySelector(".card-thumb-wrap");
  const cardMeta = card.querySelector(".card-meta");
  if (!thumbWrap || !cardMeta) return;

  const existingBar = thumbWrap.querySelector(".card-progress-bar");
  if (prog && prog.lastPage > 1) {
    const totalP = Number(prog.pagecount) || 0;
    const pct = totalP > 0 ? Math.min(100, Math.round((prog.lastPage / totalP) * 100)) : 0;
    if (existingBar) {
      const fill = existingBar.querySelector(".card-progress-fill");
      if (fill) fill.style.width = `${pct}%`;
    } else {
      const bar = document.createElement("div");
      bar.className = "card-progress-bar";
      bar.innerHTML = `<div class="card-progress-fill" style="width: ${pct}%;"></div>`;
      thumbWrap.appendChild(bar);
    }
    const pageSpan = cardMeta.querySelector("span:last-child");
    if (pageSpan) {
      pageSpan.className = "progress-badge";
      pageSpan.innerText = `p. ${prog.lastPage}/${totalP || "?"}`;
    }
  } else {
    if (existingBar) existingBar.remove();
    const pageSpan = cardMeta.querySelector(".progress-badge");
    if (pageSpan) {
      pageSpan.className = "";
      pageSpan.innerText = `${(prog && prog.pagecount) ? prog.pagecount : "?"}p`;
    }
  }
}
