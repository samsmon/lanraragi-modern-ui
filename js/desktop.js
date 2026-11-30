// =========================================================================
// LANraragi Desktop Ergonomics, Deep-Link Hydration & PWA Service Worker Sync
// =========================================================================

function syncSidebarActive(viewName) {
  if (typeof syncNavActiveState === "function") {
    syncNavActiveState(viewName);
    return;
  }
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

function placePagination() {
  // Pagination sits under the grid on every screen size.
  const paginationWrap = document.getElementById("footer-pagination-wrap");
  const viewLibrary = document.getElementById("view-library");
  if (paginationWrap && viewLibrary) viewLibrary.appendChild(paginationWrap);
}

async function handleUrlSearchParam() {
  const params = new URLSearchParams(window.location.search);
  const arcId = params.get("id");
  if (!arcId) return;

  const rpParam = parseInt(params.get("rp"), 10);
  try {
    const res = await fetch(API.archiveMetadata(arcId));
    if (!res.ok) return;
    const data = await res.json();
    if (!data) return;
    if (!data.arcid) data.arcid = arcId;

    if (!isNaN(rpParam) && rpParam >= 1) {
      if (typeof openReader === "function") openReader(arcId, rpParam, data.title, false);
    } else {
      if (typeof openDrawer === "function") openDrawer(data, false);
    }
  } catch (err) {
    console.debug("Failed to load archive from URL id param:", err);
  }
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
  placePagination();
  const initialView = typeof currentView !== "undefined" ? currentView : "library";
  syncSidebarActive(initialView);
  syncSidebarHistoryCount();
  if (typeof syncSavedCounts === "function") syncSavedCounts();
  registerServiceWorker();
  handleUrlSearchParam();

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
