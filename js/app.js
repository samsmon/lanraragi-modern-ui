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
let currentSortBy = "date_added";
let currentSortOrder = "desc";
let currentArchive = null;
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
  const hasId = urlParams.has("id");
  const p = !hasId ? parseInt(urlParams.get("page"), 10) : 1;
  const initialPage = (!isNaN(p) && p >= 1) ? p : 1;
  const q = urlParams.get("q");
  if (q) {
    currentSearch = q;
    if (searchInput) searchInput.value = q;
    if (clearBtn) clearBtn.classList.toggle("visible", q.length > 0);
    if (typeof updateFilterBadge === "function") updateFilterBadge();
  }

  if (typeof fetchArchives === "function") fetchArchives(initialPage);
  setupKeyboardControls();
  if (typeof setupSwipeGestures === "function") setupSwipeGestures();
  if (typeof setupSheetGestures === "function") setupSheetGestures();
}

window.addEventListener("DOMContentLoaded", initApp);
if (document.readyState === "interactive" || document.readyState === "complete") {
  initApp();
}

function switchMainView(viewName) {
  document.querySelectorAll(".view-pane").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-tab").forEach(t => t.classList.remove("active"));
  document.querySelectorAll(".sidebar-nav-item").forEach(t => t.classList.remove("active"));
  const footPagination = document.getElementById("footer-pagination-wrap");
  const footSearchWrap = document.querySelector(".footer-search-wrap");

  if (viewName === "library") {
    document.getElementById("view-library")?.classList.add("active");
    document.getElementById("nav-tab-library")?.classList.add("active");
    document.getElementById("sidebar-nav-library")?.classList.add("active");
    if (footPagination) footPagination.style.display = "flex";
    if (footSearchWrap) footSearchWrap.style.display = "flex";
  } else if (viewName === "explore") {
    document.getElementById("view-explore")?.classList.add("active");
    document.getElementById("nav-tab-explore")?.classList.add("active");
    document.getElementById("sidebar-nav-explore")?.classList.add("active");
    if (footPagination) footPagination.style.display = "none";
    if (footSearchWrap) footSearchWrap.style.display = "flex";
    if (typeof loadTaxonomyStats === "function") loadTaxonomyStats();
  } else if (viewName === "history") {
    document.getElementById("view-history")?.classList.add("active");
    document.getElementById("nav-tab-history")?.classList.add("active");
    document.getElementById("sidebar-nav-history")?.classList.add("active");
    if (footPagination) footPagination.style.display = "none";
    if (footSearchWrap) footSearchWrap.style.display = "none";
    if (typeof renderHistoryView === "function") renderHistoryView();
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
      if (readerSettingsDialog && readerSettingsDialog.classList.contains("open") && window.innerWidth < 1024) {
        if (typeof toggleReaderSettings === "function") toggleReaderSettings();
        return;
      }
      if (readerGridSheet && readerGridSheet.classList.contains("open")) {
        if (typeof closeReaderGrid === "function") closeReaderGrid();
        return;
      }
      if (sheetEl && sheetEl.classList.contains("open")) {
        if (typeof closeDrawer === "function") closeDrawer();
        return;
      }
      if (readerModal && readerModal.classList.contains("active")) {
        if (typeof closeReader === "function") closeReader();
        return;
      }
    }
    if (!readerModal || !readerModal.classList.contains("active")) return;
    if (readerGridSheet && readerGridSheet.classList.contains("open")) return;
    if (sheetEl && sheetEl.classList.contains("open")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (typeof readingDirection !== "undefined") {
      if (e.key === "a" || e.key === "A" || e.key === "ArrowLeft") readingDirection === "RTL" ? nextPage() : prevPage();
      else if (e.key === "d" || e.key === "D" || e.key === "ArrowRight") readingDirection === "RTL" ? prevPage() : nextPage();
      else if (e.key === " " || e.key === "PageDown") nextPage();
      else if (e.key === "PageUp") prevPage();
    }
  });
}

function handleWindowScroll() {
  const currentScrollY = window.scrollY;
  const isAtBottom = (currentScrollY + window.innerHeight >= document.documentElement.scrollHeight - 40);
  const isAtTop = (currentScrollY <= 20);
  if (!appFooter) appFooter = document.getElementById("app-footer");
  if (!appFooter) return;
  if (window.innerWidth >= 1024) {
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

window.addEventListener("scroll", () => {
  if (!scrollTicking) { window.requestAnimationFrame(handleWindowScroll); scrollTicking = true; }
}, { passive: true });
