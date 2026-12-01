// =========================================================================
// Unified Saved Archives (Flag / Bookmark / Read Later), Shared Card & Storage Sync
// =========================================================================
var SavedArchives = {
  STORAGE_KEY: "lrr_saved_archives",
  CATEGORY_NAME: "Saved",
  _catId: null,
  _catPromise: null,

  getAll() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      console.warn("Failed to read saved archives:", e);
      return {};
    }
  },

  has(arcid) {
    if (!arcid) return false;
    return Boolean(this.getAll()[arcid]);
  },

  toggle(item) {
    if (!item || !item.arcid) return false;
    const all = this.getAll();
    let isSaved = false;
    if (all[item.arcid]) {
      delete all[item.arcid];
    } else {
      all[item.arcid] = {
        arcid: item.arcid,
        title: item.title || "Untitled Manga",
        tags: item.tags || "",
        pagecount: Number(item.pagecount) || 0,
        arcsize: Number(item.arcsize || item.size) || 0,
        addedAt: Date.now()
      };
      isSaved = true;
    }
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Failed to persist saved archives:", e);
    }
    syncSavedUI(item.arcid);
    this._syncItem(item.arcid, isSaved);
    return isSaved;
  },

  remove(arcid) {
    if (!arcid) return;
    const all = this.getAll();
    if (!all[arcid]) return;
    delete all[arcid];
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Failed to remove saved archive:", e);
    }
    syncSavedUI(arcid);
    this._syncItem(arcid, false);
  },

  async _fetchOrCreateCategory() {
    if (this._catPromise) return this._catPromise;
    this._catPromise = (async () => {
      const res = await fetch(API.CATEGORIES);
      if (!res.ok) return null;
      const categories = await res.json();
      let cat = Array.isArray(categories) ? categories.find((c) => c.name === this.CATEGORY_NAME) : null;
      if (!cat) {
        const createRes = await fetch(API.categoryCreate(this.CATEGORY_NAME), { method: "PUT" });
        if (!createRes.ok) return null;
        const created = await createRes.json();
        const catId = created?.category_id || created?.id;
        cat = catId ? { id: catId, name: this.CATEGORY_NAME, archives: [] } : null;
      }
      if (cat?.id) this._catId = cat.id;
      return cat;
    })();
    try {
      return await this._catPromise;
    } finally {
      this._catPromise = null;
    }
  },

  async _syncItem(arcid, isSaved) {
    if (!arcid || typeof fetch !== "function" || typeof API === "undefined") return;
    try {
      const catId = this._catId || (await this._fetchOrCreateCategory())?.id;
      if (!catId) return;
      await fetch(API.categoryArchive(catId, arcid), { method: isSaved ? "PUT" : "DELETE" });
    } catch (err) {
      console.debug("Saved archive sync failed:", err);
    }
  },

  async syncFromServer() {
    if (typeof fetch !== "function" || typeof API === "undefined") return;
    try {
      const cat = await this._fetchOrCreateCategory();
      if (!cat?.id) return;
      const localMap = this.getAll();
      const { toFetchFromServer, toPushToServer } = diffSavedSync(localMap, cat.archives || []);

      if (toPushToServer.length) {
        Promise.all(
          toPushToServer.map((id) => fetch(API.categoryArchive(cat.id, id), { method: "PUT" }).catch(() => {}))
        );
      }

      if (toFetchFromServer.length) {
        const fetched = await Promise.all(
          toFetchFromServer.map(async (id) => {
            try {
              const res = await fetch(API.archiveMetadata(id));
              return res.ok ? await res.json() : null;
            } catch {
              return null;
            }
          })
        );
        let added = false;
        fetched.forEach((m) => {
          if (!m?.arcid) return;
          localMap[m.arcid] = {
            arcid: m.arcid,
            title: m.title || "Untitled Manga",
            tags: m.tags || "",
            pagecount: Number(m.pagecount) || 0,
            arcsize: Number(m.arcsize || m.size) || 0,
            addedAt: Date.now()
          };
          added = true;
        });
        if (added) {
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(localMap));
          syncSavedUI();
        }
      }
    } catch (err) {
      console.debug("Saved archives server sync unavailable:", err);
    }
  },

  clearAll() {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch (e) {
      console.warn("Failed to clear saved archives:", e);
    }
    syncSavedUI();
  },

  getList() {
    return Object.values(this.getAll()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  },

  exportJson() {
    return JSON.stringify(this.getAll(), null, 2);
  },

  importJson(raw) {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const entries = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
      const all = this.getAll();
      let imported = 0;
      entries.forEach((entry) => {
        if (!entry || !entry.arcid) return;
        all[entry.arcid] = {
          arcid: String(entry.arcid),
          title: entry.title || all[entry.arcid]?.title || "Untitled Manga",
          tags: entry.tags || all[entry.arcid]?.tags || "",
          pagecount: Number(entry.pagecount) || all[entry.arcid]?.pagecount || 0,
          arcsize: Number(entry.arcsize || entry.size) || all[entry.arcid]?.arcsize || 0,
          addedAt: Number(entry.addedAt) || Date.now()
        };
        imported++;
      });
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
      syncSavedUI();
      return imported;
    } catch (e) {
      console.warn("Failed to import saved archives JSON:", e);
      return 0;
    }
  }
};

function diffSavedSync(localMap, serverArchiveIds) {
  const localIds = Object.keys(localMap || {});
  const localSet = new Set(localIds);
  const serverSet = new Set((serverArchiveIds || []).map(String));
  return {
    toFetchFromServer: [...serverSet].filter((id) => id && !localSet.has(id)),
    toPushToServer: localIds.filter((id) => id && !serverSet.has(id))
  };
}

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

document.addEventListener("DOMContentLoaded", syncSavedCounts);
