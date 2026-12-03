// =========================================================================
// Centralized URL Router, History Synchronization & SPA Link Handling
// =========================================================================
const VALID_VIEWS = new Set(["library", "explore", "artists", "saved", "history", "random"]);
let currentView = "library";

function getActiveSortParam() {
  const by = typeof currentSortBy !== "undefined" ? currentSortBy : "smart_title";
  const order = typeof currentSortOrder !== "undefined" ? currentSortOrder : "asc";
  return `${by}:${order}`;
}

function buildAppUrl(overrides = {}) {
  const curParams = new URLSearchParams(window.location.search);
  const view = overrides.view !== undefined ? overrides.view : currentView;
  const targetView = VALID_VIEWS.has(view) ? view : "library";

  const params = new URLSearchParams();
  if (targetView !== "library") params.set("view", targetView);

  const hasIdOverride = Object.prototype.hasOwnProperty.call(overrides, "id");
  const arcId = hasIdOverride ? overrides.id : null;
  const rp = Object.prototype.hasOwnProperty.call(overrides, "rp") ? overrides.rp : null;

  const pageVal = overrides.page !== undefined
    ? overrides.page
    : (targetView === "library" || arcId ? (typeof currentPageNum !== "undefined" ? currentPageNum : parseInt(curParams.get("page"), 10) || 1) : null);
  if (pageVal && Number(pageVal) >= 1) params.set("page", String(Number(pageVal)));

  const qVal = overrides.q !== undefined ? overrides.q : (typeof currentSearch !== "undefined" ? currentSearch : "");
  if (qVal && String(qVal).trim()) params.set("q", String(qVal).trim());

  const folderVal = overrides.folder !== undefined ? overrides.folder : (typeof currentFolder !== "undefined" ? currentFolder : "");
  if (folderVal) params.set("folder", folderVal);

  const langVal = overrides.lang !== undefined ? overrides.lang : (typeof currentLanguage !== "undefined" ? currentLanguage : "");
  if (langVal) params.set("lang", langVal);

  const readVal = overrides.read !== undefined ? overrides.read : (typeof currentReadFilter !== "undefined" ? currentReadFilter : "");
  if (readVal) params.set("read", readVal);

  const sortVal = overrides.sort !== undefined ? overrides.sort : getActiveSortParam();
  if (sortVal && sortVal !== "smart_title:asc") params.set("sort", sortVal);

  if (arcId) params.set("id", arcId);
  if (arcId && rp && Number(rp) >= 1) params.set("rp", String(Number(rp)));

  const qs = params.toString();
  return window.location.pathname + (qs ? `?${qs}` : "");
}

function pushAppUrl(overrides = {}, state = {}) {
  if (!window.history?.pushState) return;
  const nextUrl = buildAppUrl(overrides);
  window.history.pushState(state, "", nextUrl);
  syncDocumentTitle();
}

function replaceAppUrl(overrides = {}, state = {}) {
  if (!window.history?.replaceState) return;
  const nextUrl = buildAppUrl(overrides);
  window.history.replaceState(state, "", nextUrl);
  syncDocumentTitle();
}

function handleSpaLinkClick(e, fn) {
  if (!e) { fn(); return false; }
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) {
    return true;
  }
  e.preventDefault();
  fn();
  return false;
}

function syncDocumentTitle(archiveTitle = null) {
  const readerOpen = document.getElementById("reader-modal")?.classList.contains("active");
  const drawerOpen = document.getElementById("sheet")?.classList.contains("open");
  const titleText = archiveTitle || (typeof currentArchive !== "undefined" && currentArchive?.title ? currentArchive.title : null);
  if ((readerOpen || drawerOpen) && titleText) {
    document.title = `${titleText} — LANraragi`;
    return;
  }
  const viewNames = {
    explore: "Browse Tags",
    artists: "Artists",
    saved: "Saved",
    history: "History",
    random: "Random"
  };
  if (currentView !== "library" && viewNames[currentView]) {
    document.title = `${viewNames[currentView]} — LANraragi`;
  } else if (typeof currentSearch !== "undefined" && currentSearch) {
    document.title = `${currentSearch} — LANraragi`;
  } else if (typeof currentPageNum !== "undefined" && currentPageNum > 1) {
    document.title = `Page ${currentPageNum} — LANraragi`;
  } else {
    document.title = "LANraragi";
  }
}

function closeDeepLinkedOverlay() {
  const url = new URL(window.location.href);
  const hadPage = url.searchParams.has("page");
  const targetPage = (typeof currentPageNum !== "undefined" && currentPageNum >= 1) ? currentPageNum : 1;
  const pageOverride = currentView === "library" ? (hadPage ? targetPage : 1) : null;
  replaceAppUrl({ view: currentView, page: pageOverride, id: null, rp: null }, { type: currentView, page: targetPage });
  if (currentView === "library" && typeof mangaGrid !== "undefined" && mangaGrid && mangaGrid.children.length === 0 && typeof fetchArchives === "function") {
    fetchArchives(targetPage);
  }
}

async function openArchiveById(arcId, pushHistory = false) {
  if (!arcId) return;
  const listMatch = typeof currentArchiveList !== "undefined" && Array.isArray(currentArchiveList)
    ? currentArchiveList.find(a => a.arcid === arcId)
    : null;
  if (listMatch && typeof openDrawer === "function") {
    openDrawer(listMatch, pushHistory);
    return;
  }
  if (typeof currentArchive !== "undefined" && currentArchive?.arcid === arcId && typeof openDrawer === "function") {
    openDrawer(currentArchive, pushHistory);
    return;
  }
  const savedItem = typeof SavedArchives !== "undefined" ? SavedArchives.getAll()[arcId] : null;
  if (savedItem && typeof openDrawer === "function") {
    openDrawer(savedItem, pushHistory);
    return;
  }
  const histProg = typeof ReadingHistory !== "undefined" ? ReadingHistory.getProgress(arcId) : null;
  if (histProg && typeof openDrawerFromHistory === "function") {
    openDrawerFromHistory(arcId, pushHistory);
    return;
  }
  try {
    const res = await fetch(API.archiveMetadata(arcId));
    if (!res.ok) return;
    const data = await res.json();
    if (data) {
      data.arcid = data.arcid || arcId;
      if (typeof openDrawer === "function") openDrawer(data, pushHistory);
    }
  } catch (err) {
    console.debug("Failed to load archive from URL id param:", err);
  }
}

function syncFiltersFromParams(params) {
  let changed = false;
  const q = params.get("q") || "";
  if (typeof currentSearch !== "undefined" && q !== currentSearch) {
    currentSearch = q;
    if (searchInput) searchInput.value = q;
    if (clearBtn) clearBtn.classList.toggle("visible", q.length > 0);
    changed = true;
  }
  const folder = params.get("folder") || "";
  if (typeof currentFolder !== "undefined" && folder !== currentFolder) {
    currentFolder = folder;
    if (typeof renderFolderMenus === "function") renderFolderMenus();
    changed = true;
  }
  const lang = params.get("lang") || "";
  if (typeof currentLanguage !== "undefined" && lang !== currentLanguage) {
    currentLanguage = lang;
    if (typeof syncLanguageChips === "function") syncLanguageChips();
    changed = true;
  }
  const readRaw = params.get("read") || "";
  const read = (typeof READ_FILTERS !== "undefined" && READ_FILTERS[readRaw]) ? readRaw : "";
  if (typeof currentReadFilter !== "undefined" && read !== currentReadFilter) {
    currentReadFilter = read;
    if (typeof syncReadControls === "function") syncReadControls();
    changed = true;
  }
  const sort = params.get("sort") || "date_added:desc";
  if (sort !== getActiveSortParam()) {
    const [by, order] = sort.split(":");
    if (by && order && typeof currentSortBy !== "undefined") {
      currentSortBy = by;
      currentSortOrder = order;
      const sortEl = document.getElementById("sort-select");
      if (sortEl) sortEl.value = sort;
      changed = true;
    }
  }
  if (changed && typeof updateFilterBadge === "function") updateFilterBadge();
  return changed;
}

function handleCentralPopState() {
  const readerSettings = document.getElementById("reader-settings-dialog");
  if (readerSettings?.classList.contains("open") && window.innerWidth < 1024) {
    if (typeof toggleReaderSettings === "function") toggleReaderSettings();
    return;
  }
  const readerGridSheet = document.getElementById("reader-grid-sheet");
  if (readerGridSheet?.classList.contains("open")) {
    if (typeof closeReaderGrid === "function") closeReaderGrid(true);
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get("view");
  const targetView = VALID_VIEWS.has(viewParam) ? viewParam : "library";
  const filtersChanged = syncFiltersFromParams(params);
  const pageParam = parseInt(params.get("page"), 10);
  const targetPage = (!isNaN(pageParam) && pageParam >= 1) ? pageParam : 1;
  const arcId = params.get("id");
  const rpParam = parseInt(params.get("rp"), 10);
  const targetRp = (!isNaN(rpParam) && rpParam >= 1) ? rpParam : null;

  if (targetView !== currentView && typeof switchMainView === "function") {
    switchMainView(targetView, { pushHistory: false });
  }

  const readerModal = document.getElementById("reader-modal");
  const isReaderOpen = Boolean(readerModal?.classList.contains("active"));
  const sheetEl = document.getElementById("sheet");
  const isDrawerOpen = Boolean(sheetEl?.classList.contains("open"));

  if (arcId) {
    if (targetRp !== null) {
      if (isDrawerOpen && typeof closeDrawer === "function") closeDrawer(false);
      if (isReaderOpen && typeof currentReaderArcId !== "undefined" && currentReaderArcId === arcId) {
        if (typeof isWebtoonMode !== "undefined" && isWebtoonMode && typeof jumpToPage === "function") jumpToPage(targetRp);
        else if (typeof loadPagedPage === "function") loadPagedPage(targetRp - 1, false);
      } else if (typeof openReader === "function") {
        openReader(arcId, targetRp, null, false);
      }
    } else {
      if (isReaderOpen && typeof closeReader === "function") closeReader(false);
      if (!isDrawerOpen || (typeof currentArchive !== "undefined" && currentArchive?.arcid !== arcId)) {
        openArchiveById(arcId, false);
      }
    }
  } else {
    if (isReaderOpen && typeof closeReader === "function") closeReader(false);
    if (isDrawerOpen && typeof closeDrawer === "function") closeDrawer(false);
    if (targetView === "library" && (filtersChanged || (typeof currentPageNum !== "undefined" && currentPageNum !== targetPage))) {
      if (typeof fetchArchives === "function") fetchArchives(targetPage);
    }
  }
  syncDocumentTitle();
}

let routerInitialized = false;
function initRouter() {
  if (routerInitialized) return;
  routerInitialized = true;
  window.addEventListener("popstate", handleCentralPopState);
}
initRouter();
