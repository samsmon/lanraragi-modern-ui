// =========================================================================
// LANraragi Desktop Ergonomics, URL Routing & PWA Service Worker Sync
// =========================================================================

function syncSidebarActive(viewName) {
  document.querySelectorAll(".sidebar-nav-item").forEach(i => i.classList.remove("active"));
  const target = document.getElementById(`sidebar-nav-${viewName}`);
  if (target) target.classList.add("active");
}

function syncSidebarHistoryCount() {
  const sidebarBadge = document.getElementById("sidebar-history-count");
  if (!sidebarBadge) return;
  try {
    const items = typeof ReadingHistory !== "undefined" ? ReadingHistory.getList() : [];
    sidebarBadge.innerText = items.length;
  } catch (err) {
    console.debug("Could not sync history count:", err);
  }
}

function setupNativeBackendLink() {
  const extLink = document.getElementById("native-lrr-link");
  if (extLink && window.location.hostname) {
    extLink.href = `${window.location.protocol}//${window.location.hostname}:8123`;
  }
}

function setupDesktopPagination() {
  function repositionPagination() {
    const paginationWrap = document.getElementById("footer-pagination-wrap");
    const viewLibrary = document.getElementById("view-library");
    const mangaGridEl = document.getElementById("manga-grid");
    const appFooterEl = document.getElementById("app-footer");
    const searchWrap = document.querySelector(".footer-search-wrap");
    if (!paginationWrap) return;

    if (window.innerWidth >= 1024) {
      if (viewLibrary && paginationWrap.parentElement !== viewLibrary) {
        if (mangaGridEl && mangaGridEl.nextSibling) viewLibrary.insertBefore(paginationWrap, mangaGridEl.nextSibling);
        else viewLibrary.appendChild(paginationWrap);
      }
    } else if (appFooterEl && paginationWrap.parentElement !== appFooterEl) {
      if (searchWrap) appFooterEl.insertBefore(paginationWrap, searchWrap);
      else appFooterEl.prepend(paginationWrap);
    }
  }

  repositionPagination();
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(repositionPagination, 150);
  });
}

async function handleUrlSearchParam() {
  const params = new URLSearchParams(window.location.search);
  const arcId = params.get("id");
  if (!arcId) return;

  const pageParam = parseInt(params.get("page"), 10);
  try {
    const res = await fetch(API.archiveMetadata(arcId));
    if (!res.ok) return;
    const data = await res.json();
    if (!data) return;
    if (!data.arcid) data.arcid = arcId;

    if (!isNaN(pageParam) && pageParam >= 1) {
      if (typeof openReader === "function") openReader(arcId, pageParam, data.title, false);
    } else {
      if (typeof openDrawer === "function") openDrawer(data, false);
    }
  } catch (err) {
    console.debug("Failed to load archive from URL id param:", err);
  }
}

function hookViewSwitching() {
  if (typeof switchMainView === "function") {
    const originalSwitchMainView = switchMainView;
    window.switchMainView = function (viewName) {
      originalSwitchMainView(viewName);
      syncSidebarActive(viewName);
      syncSidebarHistoryCount();
    };
  }
}

function setupUrlRouting() {
  window.addEventListener("popstate", () => {
    const readerSettings = document.getElementById("reader-settings-dialog");
    if (readerSettings && readerSettings.classList.contains("open") && window.innerWidth < 1024) {
      if (typeof toggleReaderSettings === "function") toggleReaderSettings();
      return;
    }

    const readerGridSheet = document.getElementById("reader-grid-sheet");
    if (readerGridSheet && readerGridSheet.classList.contains("open")) {
      if (typeof closeReaderGrid === "function") closeReaderGrid(true);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const arcId = params.get("id");
    const pageParam = parseInt(params.get("page"), 10);
    const targetPage = (!isNaN(pageParam) && pageParam >= 1) ? pageParam : 1;

    const readerModal = document.getElementById("reader-modal");
    const isReaderOpen = Boolean(readerModal && readerModal.classList.contains("active"));
    const sheetEl = document.getElementById("sheet");
    const isDrawerOpen = Boolean(sheetEl && sheetEl.classList.contains("open"));

    if (arcId) {
      if (params.has("page")) {
        if (isDrawerOpen && typeof closeDrawer === "function") closeDrawer(false);
        if (isReaderOpen && typeof currentReaderArcId !== "undefined" && currentReaderArcId === arcId) {
          if (typeof isWebtoonMode !== "undefined" && isWebtoonMode && typeof jumpToPage === "function") {
            jumpToPage(targetPage);
          } else if (typeof loadPagedPage === "function") {
            loadPagedPage(targetPage - 1);
          }
        } else if (typeof openReader === "function") {
          openReader(arcId, targetPage, null, false);
        }
      } else {
        if (isReaderOpen && typeof closeReader === "function") closeReader(false);
        if (!isDrawerOpen) {
          if (typeof currentArchive !== "undefined" && currentArchive?.arcid === arcId && typeof openDrawer === "function") {
            openDrawer(currentArchive, false);
          } else if (typeof ReadingHistory !== "undefined" && ReadingHistory.getProgress(arcId) && typeof openDrawerFromHistory === "function") {
            openDrawerFromHistory(arcId, false);
          } else {
            handleUrlSearchParam();
          }
        }
      }
    } else {
      if (isReaderOpen && typeof closeReader === "function") closeReader(false);
      if (isDrawerOpen && typeof closeDrawer === "function") closeDrawer(false);
      if (typeof currentPageNum !== "undefined" && currentPageNum !== targetPage) {
        if (typeof goToPage === "function") goToPage(targetPage, false);
      }
    }
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(err => console.debug("SW skipped:", err));
    });
  }
}

function initDesktop() {
  setupNativeBackendLink();
  hookViewSwitching();
  setupDesktopPagination();
  syncSidebarActive("library");
  syncSidebarHistoryCount();
  registerServiceWorker();
  handleUrlSearchParam();
  setupUrlRouting();

  const historyBadge = document.getElementById("history-count-badge");
  if (historyBadge && window.MutationObserver) {
    const observer = new MutationObserver(() => syncSidebarHistoryCount());
    observer.observe(historyBadge, { childList: true, characterData: true, subtree: true });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDesktop);
} else {
  initDesktop();
}
