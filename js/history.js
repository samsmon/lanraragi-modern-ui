// =========================================================================
// Reading History & Local Storage Manager
// =========================================================================
const ReadingHistory = {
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
      let title = meta.title || existing.title;
      if (!title && activeArchive) title = activeArchive.title;
      let tags = meta.tags !== undefined ? meta.tags : existing.tags;
      if (tags === undefined && activeArchive) tags = activeArchive.tags;
      const totalPages = pagecount || existing.pagecount || (activeArchive ? activeArchive.pagecount : 0) || 0;

      all[arcid] = {
        arcid: arcid,
        lastPage: page,
        pagecount: totalPages,
        title: title || "Untitled Manga",
        tags: tags || "",
        updatedAt: Date.now()
      };
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));

      // Asynchronously sync with LANraragi backend without blocking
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
    } catch (e) {
      console.warn("Failed to remove progress:", e);
    }
  },

  clearAll() {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch (e) {
      console.warn("Failed to clear reading history:", e);
    }
  },

  getList() {
    const all = this.getAll();
    return Object.values(all).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
};

// =========================================================================
// History View & Progress UI Helpers
// =========================================================================
function renderHistoryView() {
  const container = document.getElementById("history-list");
  const badge = document.getElementById("history-count-badge");
  const sidebarBadge = document.getElementById("sidebar-history-count");
  if (!container) return;

  const items = ReadingHistory.getList();
  if (badge) badge.innerText = `${items.length} ${items.length === 1 ? "item" : "items"}`;
  if (sidebarBadge) sidebarBadge.innerText = items.length;

  if (items.length === 0) {
    container.innerHTML = `
      <div class="history-empty-state">
        <svg style="width: 48px; height: 48px; color: var(--muted);" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
        <div style="font-size: 15px; font-weight: 600; color: var(--foreground);">No reading history yet</div>
        <div style="font-size: 13px; max-width: 320px; line-height: 1.4;">
          Manga you read will automatically be recorded here with your current progress.
        </div>
        <button class="btn btn-secondary" onclick="switchMainView('library')" style="margin-top: 8px;">
          Browse Library
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = items.map(item => {
    const thumbUrl = escapeHtml(API.archiveThumbnail(item.arcid));
    const safeArcIdAttr = escapeHtml(item.arcid);
    const safeArcIdJs = escapeJs(item.arcid);
    const totalP = Number(item.pagecount) || 0;
    const curP = Number(item.lastPage) || 1;
    const percent = totalP > 0 ? Math.min(100, Math.round((curP / totalP) * 100)) : 0;
    const timeAgo = escapeHtml(formatRelativeTime(item.updatedAt));

    return `
      <div class="history-card" data-arcid="${safeArcIdAttr}">
        <div class="history-thumb-wrap" onclick="openDrawerFromHistory('${safeArcIdJs}')" title="View details">
          <img class="history-thumb" src="${thumbUrl}" loading="lazy" alt="${escapeHtml(item.title)}">
        </div>
        <div class="history-details">
          <div class="history-title" onclick="openDrawerFromHistory('${safeArcIdJs}')" title="${escapeHtml(item.title)}">
            ${escapeHtml(item.title)}
          </div>
          <div class="history-meta-row">
            <span style="font-weight: 500; color: var(--foreground);">Page ${curP} of ${totalP || "?"} (${percent}%)</span>
            <span>&bull;</span>
            <span>${timeAgo}</span>
          </div>
          <div class="history-progress-track">
            <div class="history-progress-fill" style="width: ${percent}%;"></div>
          </div>
          <div class="history-actions">
            <button class="btn btn-default" style="height: 28px; font-size: 11.5px; padding: 0 12px; gap: 5px;" onclick="openReader('${safeArcIdJs}', ${curP})">
              <svg style="width: 12px; height: 12px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              Resume (p. ${curP})
            </button>
            <button class="btn btn-outline" style="height: 28px; font-size: 11.5px; padding: 0 10px; gap: 4px;" onclick="openReader('${safeArcIdJs}', 1)">
              <svg style="width: 12px; height: 12px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>
              From Start
            </button>
            <button class="btn btn-ghost btn-icon" style="height: 28px; width: 28px; margin-left: auto; color: var(--muted);" title="Remove from history" onclick="removeHistoryItem('${safeArcIdJs}')">
              <svg style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function openDrawerFromHistory(arcid, pushHistory = true) {
  const prog = ReadingHistory.getProgress(arcid);
  if (!prog) return;
  if (typeof openDrawer === "function") {
    openDrawer({
      arcid: prog.arcid,
      title: prog.title,
      tags: prog.tags || "",
      pagecount: prog.pagecount || 0
    }, pushHistory);
  }
}

function removeHistoryItem(arcid) {
  ReadingHistory.removeProgress(arcid);
  renderHistoryView();
  updateCardProgressUI(arcid);
}

function clearReadingHistoryPrompt() {
  if (confirm("Are you sure you want to clear your entire reading history?")) {
    ReadingHistory.clearAll();
    renderHistoryView();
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
