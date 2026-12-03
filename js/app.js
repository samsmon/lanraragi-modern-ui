// =========================================================================
// Application State, View Switching, Keyboard & Scroll Orchestration
// =========================================================================
let currentSearch = "";
let currentLanguage = "";
let currentPageNum = 1;
const PAGE_SIZE = 24;
let totalRecords = 0;
let totalPages = 1;
let isLoading = false;
let isDense = false;
let currentSortBy = "smart_title";
let currentSortOrder = "asc";
let currentArchive = null;
let currentArchiveList = [];
let searchDebounceTimeout = null;
let lastScrollY = window.scrollY;
let scrollTicking = false;

let mangaGrid = null;
let searchInput = null;
let clearBtn = null;
let libraryCountText = null;
let currentFilterBadge = null;
let currentFilterText = null;
let appFooter = null;

function initDOMElements() {
  mangaGrid = document.getElementById("manga-grid");
  searchInput = document.getElementById("search-input");
  clearBtn = document.getElementById("clear-search-btn");
  libraryCountText = document.getElementById("library-count-text");
  currentFilterBadge = document.getElementById("current-filter-badge");
  currentFilterText = document.getElementById("current-filter-text");
  appFooter = document.getElementById("app-footer");
}

let appInitialized = false;
function initApp() {
  if (appInitialized) return;
  appInitialized = true;
  initDOMElements();
  if (typeof preloadDatabaseTags === "function") preloadDatabaseTags();
  if (typeof updateSpreadButton === "function") updateSpreadButton();

  const urlParams = new URLSearchParams(window.location.search);
  const p = parseInt(urlParams.get("page"), 10);
  const initialPage = (!isNaN(p) && p >= 1) ? p : 1;
  currentPageNum = initialPage;

  const q = urlParams.get("q") || "";
  if (q) {
    currentSearch = q;
    if (searchInput) searchInput.value = q;
    if (clearBtn) clearBtn.classList.toggle("visible", q.length > 0);
  }
  currentLanguage = urlParams.get("lang") || "";
  if (typeof syncLanguageChips === "function") syncLanguageChips();

  const sortParam = urlParams.get("sort");
  if (sortParam && sortParam.includes(":")) {
    const [by, order] = sortParam.split(":");
    if (by && order) {
      currentSortBy = by;
      currentSortOrder = order;
      const sortEl = document.getElementById("sort-select");
      if (sortEl) sortEl.value = sortParam;
    }
  }
  if (typeof updateFilterBadge === "function") updateFilterBadge();

  const viewParam = urlParams.get("view");
  const initialView = (typeof VALID_VIEWS !== "undefined" && VALID_VIEWS.has(viewParam)) ? viewParam : "library";
  if (initialView !== "library") {
    switchMainView(initialView, { pushHistory: false });
  } else {
    syncNavActiveState("library");
    if (typeof fetchArchives === "function") fetchArchives(initialPage);
  }
  if (typeof syncDocumentTitle === "function") syncDocumentTitle();

  setupKeyboardControls();
  setupMobileKeyboardHandler();
  if (typeof setupSwipeGestures === "function") setupSwipeGestures();
  if (typeof setupSheetGestures === "function") setupSheetGestures();
  if (typeof ReadingHistory !== "undefined" && typeof ReadingHistory.syncFromServer === "function") {
    ReadingHistory.syncFromServer();
  }
  if (typeof SavedArchives !== "undefined" && typeof SavedArchives.syncFromServer === "function") {
    SavedArchives.syncFromServer();
  }
}

window.addEventListener("DOMContentLoaded", initApp);
if (document.readyState === "interactive" || document.readyState === "complete") {
  initApp();
}

function syncNavActiveState(viewName) {
  const map = {
    library: ["nav-tab-library", "sidebar-nav-library"],
    explore: ["nav-tab-explore", "sidebar-nav-explore"],
    artists: ["nav-tab-artists", "sidebar-nav-artists"],
    saved: ["nav-tab-saved", "sidebar-nav-saved"],
    history: ["nav-tab-history", "sidebar-nav-history"],
    random: ["nav-tab-random", "sidebar-nav-random"]
  };
  document.querySelectorAll(".nav-tab, .sidebar-nav-item").forEach(el => {
    el.classList.remove("active");
    el.removeAttribute("aria-current");
  });
  (map[viewName] || []).forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add("active");
      el.setAttribute("aria-current", "page");
    }
  });
}

function switchMainView(viewName, options = {}) {
  const targetView = (typeof VALID_VIEWS !== "undefined" && VALID_VIEWS.has(viewName)) ? viewName : "library";
  if (typeof currentView !== "undefined") currentView = targetView;

  document.querySelectorAll(".view-pane").forEach(p => p.classList.remove("active"));
  document.getElementById(`view-${targetView}`)?.classList.add("active");
  syncNavActiveState(targetView);

  const footPagination = document.getElementById("footer-pagination-wrap");
  const footSearchWrap = document.querySelector(".footer-search-wrap");
  if (footPagination) footPagination.style.display = targetView === "library" ? "flex" : "none";
  if (footSearchWrap) footSearchWrap.style.display = (targetView === "history" || targetView === "saved" || targetView === "artists") ? "none" : "flex";

  if (targetView === "library") {
    if (mangaGrid && mangaGrid.children.length === 0 && typeof fetchArchives === "function") {
      fetchArchives(currentPageNum || 1);
    }
  } else if (targetView === "explore") {
    if (typeof loadTaxonomyStats === "function") loadTaxonomyStats();
  } else if (targetView === "artists") {
    if (typeof loadArtistsView === "function") loadArtistsView();
  } else if (targetView === "saved") {
    if (typeof renderSavedView === "function") renderSavedView();
  } else if (targetView === "history") {
    if (typeof renderHistoryView === "function") renderHistoryView();
  } else if (targetView === "random") {
    if (typeof loadRandomRecommendations === "function") loadRandomRecommendations(false);
  }

  if (options.pushHistory !== false && typeof pushAppUrl === "function") {
    pushAppUrl({ view: targetView, page: targetView === "library" ? (currentPageNum || 1) : null, id: null, rp: null }, { type: "view", view: targetView });
  } else if (typeof syncDocumentTitle === "function") {
    syncDocumentTitle();
  }

  if (!appFooter) appFooter = document.getElementById("app-footer");
  if (appFooter) appFooter.classList.remove("footer-hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setupKeyboardControls() {
  window.addEventListener("keydown", (e) => {
    const readerGridSheet = document.getElementById("reader-grid-sheet");
    const readerModal = document.getElementById("reader-modal");
    const readerSettingsDialog = document.getElementById("reader-settings-dialog");
    const sheetEl = document.getElementById("sheet");

    if (e.key === "Escape") {
      if (readerSettingsDialog?.classList.contains("open") && window.innerWidth < 1024) {
        if (typeof toggleReaderSettings === "function") toggleReaderSettings();
        return;
      }
      if (readerGridSheet?.classList.contains("open")) {
        if (typeof closeReaderGrid === "function") closeReaderGrid();
        return;
      }
      if (sheetEl?.classList.contains("open")) {
        if (typeof closeDrawer === "function") closeDrawer();
        return;
      }
      if (readerModal?.classList.contains("active")) {
        if (typeof closeReader === "function") closeReader();
        return;
      }
    }
    if (!readerModal?.classList.contains("active")) return;
    if (readerGridSheet?.classList.contains("open") || sheetEl?.classList.contains("open")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (typeof readingDirection !== "undefined") {
      if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") readingDirection === "RTL" ? nextPage() : prevPage();
      else if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") readingDirection === "RTL" ? prevPage() : nextPage();
      else if (e.key === " " || e.key === "PageDown") nextPage();
      else if (e.key === "PageUp") prevPage();
    }
  });
}

function setupMobileKeyboardHandler() {
  const update = () => {
    const isMobile = window.innerWidth < 1024;
    const vv = window.visualViewport;
    let kbOffset = 0;
    let vvHeight = window.innerHeight;
    if (isMobile && vv) {
      kbOffset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      vvHeight = Math.round(vv.height);
    }
    document.documentElement.style.setProperty("--kb-offset", `${kbOffset}px`);
    document.documentElement.style.setProperty("--vv-height", `${vvHeight}px`);
    const footerFocused = Boolean(document.activeElement?.closest?.("footer.app-footer") &&
      (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA"));
    const isOpen = isMobile && (kbOffset > 80 || footerFocused);
    document.body.classList.toggle("keyboard-open", isOpen);
    if (isOpen) {
      if (!appFooter) appFooter = document.getElementById("app-footer");
      if (appFooter) appFooter.classList.remove("footer-hidden");
    }
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", update);
    window.visualViewport.addEventListener("scroll", update);
  }
  window.addEventListener("focusin", update);
  window.addEventListener("focusout", () => setTimeout(update, 60));
  window.addEventListener("resize", update);
  update();
}

function handleWindowScroll() {
  const currentScrollY = window.scrollY;
  const isAtBottom = (currentScrollY + window.innerHeight >= document.documentElement.scrollHeight - 40);
  const isAtTop = (currentScrollY <= 20);
  if (!appFooter) appFooter = document.getElementById("app-footer");
  if (!appFooter) return;
  if (window.innerWidth >= 1024 || document.body.classList.contains("keyboard-open")) {
    appFooter.classList.remove("footer-hidden");
    lastScrollY = currentScrollY;
    scrollTicking = false;
    return;
  }
  if (isAtTop || isAtBottom) appFooter.classList.remove("footer-hidden");
  else if (currentScrollY > lastScrollY + 6 && currentScrollY > 70) appFooter.classList.add("footer-hidden");
  else if (currentScrollY < lastScrollY - 6) appFooter.classList.remove("footer-hidden");
  lastScrollY = currentScrollY;
  scrollTicking = false;
}

function getNextArchiveInList(arcid) {
  if (!arcid || !Array.isArray(currentArchiveList)) return null;
  const idx = currentArchiveList.findIndex(item => item && item.arcid === arcid);
  return (idx !== -1 && idx + 1 < currentArchiveList.length) ? currentArchiveList[idx + 1] : null;
}

function handleCrossTabStorage(e) {
  const key = e?.key;
  if ((!key || key === "lrr_saved_archives") && typeof syncSavedUI === "function") syncSavedUI();
  if (!key || key === "lrr_reading_history") {
    if (typeof syncSidebarHistoryCount === "function") syncSidebarHistoryCount();
    document.querySelectorAll(".manga-card[data-arcid]").forEach(c => {
      if (typeof updateCardProgressUI === "function") updateCardProgressUI(c.dataset.arcid);
    });
    if (document.getElementById("view-history")?.classList.contains("active") && typeof renderHistoryView === "function") renderHistoryView();
  }
  if ((!key || key === "lrr_reader_prefs") && typeof applySyncedReaderPrefs === "function") applySyncedReaderPrefs();
}

window.addEventListener("storage", handleCrossTabStorage);
window.addEventListener("scroll", () => {
  if (!scrollTicking) { window.requestAnimationFrame(handleWindowScroll); scrollTicking = true; }
}, { passive: true });
