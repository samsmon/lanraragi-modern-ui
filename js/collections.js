// =========================================================================
// Saved Collections UI, Shared Card Renderer & Export/Import Helpers
// =========================================================================
function getBookmarkSvg(filled) {
  return `<svg aria-hidden="true" style="width: 14px; height: 14px;" viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`;
}

function createMangaCardElement(item) {
  const card = document.createElement("div");
  card.className = "manga-card";
  card.dataset.arcid = item.arcid;

  const tags = (item.tags || "").split(",").map(t => t.trim());
  let artist = "", lang = "";
  tags.forEach(t => {
    if (t.startsWith("artist:")) artist = t.replace("artist:", "");
    if (t === "language:english" || t === "language:en") lang = "EN";
    if (t === "language:japanese" || t === "language:ja") lang = "JA";
  });

  const thumbUrl = escapeHtml(API.archiveThumbnail(item.arcid));
  const detailHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: item.arcid, rp: null }) : `?id=${encodeURIComponent(item.arcid)}`);
  const prog = typeof ReadingHistory !== "undefined" ? ReadingHistory.getProgress(item.arcid, item) : null;
  const hasProgress = prog && prog.lastPage > 1;
  const totalP = Number(item.pagecount) || (prog ? Number(prog.pagecount) : 0) || 0;
  const percent = (hasProgress && totalP > 0) ? Math.min(100, Math.round((prog.lastPage / totalP) * 100)) : 0;
  const isSaved = SavedArchives.has(item.arcid);

  card.innerHTML = `
    <div class="card-thumb-wrap">
      <a class="card-cover-link" href="${detailHref}">
        <img class="card-thumb" src="${thumbUrl}" loading="lazy" onload="this.closest('.card-thumb-wrap')?.classList.add('loaded')" onerror="this.classList.add('failed')" alt="${escapeHtml(item.title)}">
      </a>
      <button type="button" class="card-save-btn${isSaved ? " saved" : ""}" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from Saved" : "Save for later"}" title="${isSaved ? "Saved" : "Save for later"}">${getBookmarkSvg(isSaved)}</button>
      ${lang ? `<span class="card-badge-top">${lang}</span>` : ""}
      ${hasProgress ? `<div class="card-progress-bar"><div class="card-progress-fill" style="width: ${percent}%;"></div></div>` : ""}
    </div>
    <div class="card-info">
      <a class="card-title" href="${detailHref}" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</a>
      <div class="card-meta">
        <span class="artist-badge">${escapeHtml(artist || "Unknown")}</span>
        ${hasProgress ? `<span class="progress-badge">p. ${Number(prog.lastPage) || 1}/${totalP || "?"}</span>` : `<span>${totalP || "?"}p</span>`}
      </div>
    </div>
  `;

  const saveBtn = card.querySelector(".card-save-btn");
  if (saveBtn) {
    saveBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      SavedArchives.toggle(item);
    });
  }
  const openFn = (e) => handleSpaLinkClick(e, () => {
    if (typeof openDrawer === "function") openDrawer(item);
  });
  card.querySelector(".card-cover-link")?.addEventListener("click", openFn);
  card.querySelector(".card-title")?.addEventListener("click", openFn);
  return card;
}

function syncSavedCounts() {
  const count = SavedArchives.getList().length;
  const sidebarBadge = document.getElementById("sidebar-saved-count");
  if (sidebarBadge) sidebarBadge.innerText = count;
  const viewBadge = document.getElementById("saved-count-badge");
  if (viewBadge) viewBadge.innerText = `${count} ${count === 1 ? "item" : "items"}`;
}

function syncSavedButtons(arcid = null) {
  const selector = arcid ? `.manga-card[data-arcid="${escapeSelector(arcid)}"] .card-save-btn` : ".manga-card .card-save-btn";
  document.querySelectorAll(selector).forEach((btn) => {
    const card = btn.closest(".manga-card");
    const id = card?.dataset?.arcid;
    if (!id) return;
    const saved = SavedArchives.has(id);
    btn.classList.toggle("saved", saved);
    btn.setAttribute("aria-pressed", String(saved));
    btn.setAttribute("aria-label", saved ? "Remove from Saved" : "Save for later");
    btn.innerHTML = getBookmarkSvg(saved);
  });

  const drawerBtn = document.getElementById("drawer-save-btn");
  if (drawerBtn && typeof currentArchive !== "undefined" && currentArchive?.arcid) {
    const saved = SavedArchives.has(currentArchive.arcid);
    drawerBtn.classList.toggle("active", saved);
    drawerBtn.setAttribute("aria-pressed", String(saved));
    drawerBtn.innerHTML = `${getBookmarkSvg(saved)} ${saved ? "Saved" : "Save for Later"}`;
  }

  const readerBtn = document.getElementById("reader-save-btn");
  if (readerBtn && typeof currentReaderArcId !== "undefined" && currentReaderArcId) {
    const saved = SavedArchives.has(currentReaderArcId);
    readerBtn.classList.toggle("active", saved);
    readerBtn.setAttribute("aria-pressed", String(saved));
    readerBtn.title = saved ? "Remove from Saved" : "Save for later";
    readerBtn.innerHTML = getBookmarkSvg(saved);
  }
}

function syncSavedUI(arcid = null) {
  syncSavedCounts();
  syncSavedButtons(arcid);
  if (document.getElementById("view-saved")?.classList.contains("active")) {
    renderSavedView();
  }
}

function renderSavedView() {
  const grid = document.getElementById("saved-grid");
  syncSavedCounts();
  if (!grid) return;
  const items = SavedArchives.getList();
  if (typeof currentArchiveList !== "undefined" && document.getElementById("view-saved")?.classList.contains("active")) {
    currentArchiveList = items;
  }
  grid.innerHTML = "";
  if (items.length === 0) {
    grid.innerHTML = `
      <div class="history-empty-state" style="grid-column: 1/-1;">
        ${getBookmarkSvg(false)}
        <div style="font-size: 15px; font-weight: 600; color: var(--foreground);">No saved archives yet</div>
        <div style="font-size: 13px; max-width: 320px; line-height: 1.4;">Bookmark any archive from a card, drawer, or reader to find it here later.</div>
        <a class="btn btn-secondary" href="?page=1" onclick="return handleSpaLinkClick(event, () => switchMainView('library'))">Browse Library</a>
      </div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  items.forEach(item => frag.appendChild(createMangaCardElement(item)));
  grid.appendChild(frag);
}

function exportSavedArchives() {
  const data = SavedArchives.exportJson();
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lanraragi-saved-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function triggerImportSaved() {
  document.getElementById("saved-import-input")?.click();
}

function handleImportSavedFile(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    SavedArchives.importJson(String(reader.result || ""));
    inputEl.value = "";
  };
  reader.readAsText(file);
}

function clearSavedPrompt() {
  if (typeof confirm !== "function" || confirm("Clear all saved archives on this device?")) {
    SavedArchives.clearAll();
  }
}

function toggleDrawerSave() {
  if (typeof currentArchive !== "undefined" && currentArchive) {
    SavedArchives.toggle(currentArchive);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  syncSavedCounts();
  if (typeof syncSavedSyncStatus === "function") syncSavedSyncStatus();
});
