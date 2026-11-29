// =========================================================================
// Fullscreen Modern Reader Core Logic & State
// =========================================================================
let currentReaderArcId = null, currentPages = [], currentPageIndex = 0;
let isWebtoonMode = false, isOverlayVisible = true, readingDirection = "RTL", isDoublePage = false;
let readerOpenToken = 0, webtoonSaveTimer = null;

async function openCurrentReaderInfo() {
  if (!currentReaderArcId) return;
  if (typeof currentArchive !== "undefined" && currentArchive?.arcid === currentReaderArcId && currentArchive.tags) {
    if (typeof openDrawer === "function") openDrawer(currentArchive);
    return;
  }
  try {
    const res = await fetch(API.archiveMetadata(currentReaderArcId));
    const data = res.ok ? await res.json() : null;
    if (data) {
      data.arcid = data.arcid || currentReaderArcId;
      currentArchive = data;
      if (typeof openDrawer === "function") openDrawer(data);
    }
  } catch (err) {
    console.debug("Failed to load metadata for reader info:", err);
  }
}

function setReadingDirection(dir) {
  readingDirection = dir;
  if (typeof updateReaderSettingsUI === "function") updateReaderSettingsUI();
  if (typeof updateProgressDirection === "function") updateProgressDirection();
  if (!isWebtoonMode) loadPagedPage(currentPageIndex);
}

function toggleReadingDirection() { setReadingDirection(readingDirection === "RTL" ? "LTR" : "RTL"); }

function setSpreadMode(isDouble) {
  isDoublePage = Boolean(isDouble);
  if (typeof updateSpreadButton === "function") updateSpreadButton();
  if (typeof updateReaderSettingsUI === "function") updateReaderSettingsUI();
  loadPagedPage(currentPageIndex);
}

function toggleSpreadMode() { setSpreadMode(!isDoublePage); }

function setReaderMode(mode) {
  isWebtoonMode = (mode === "webtoon");
  if (typeof updateReaderSettingsUI === "function") updateReaderSettingsUI();
  switchReaderView();
}

function toggleReaderMode() { setReaderMode(isWebtoonMode ? "paged" : "webtoon"); }

function switchReaderView() {
  const readerSpreadBtn = document.getElementById("reader-spread-btn");
  const pagedView = document.getElementById("paged-view");
  const webtoonView = document.getElementById("webtoon-view");
  const canvas = document.getElementById("reader-canvas");
  if (canvas) canvas.classList.toggle("webtoon-mode", isWebtoonMode);
  if (readerSpreadBtn) readerSpreadBtn.style.display = isWebtoonMode ? "none" : "inline-flex";

  if (isWebtoonMode) {
    if (pagedView) pagedView.style.display = "none";
    if (webtoonView) { webtoonView.style.display = "flex"; renderWebtoonView(); }
    document.getElementById("reader-screen-progress")?.classList.remove("rtl");
    jumpToPage(currentPageIndex + 1);
  } else {
    if (webtoonView) { webtoonView.style.display = "none"; webtoonView.innerHTML = ""; }
    if (pagedView) { pagedView.style.display = "flex"; loadPagedPage(currentPageIndex); }
    if (typeof updateProgressDirection === "function") updateProgressDirection();
  }
}

function renderPagedSpread(idx = currentPageIndex) { loadPagedPage(idx); }

async function fetchArchivePages(arcid, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(API.archiveFiles(arcid), { priority: "high" });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.pages)) return data.pages;
      }
    } catch (e) { console.warn(`[Reader] Fetch pages attempt ${attempt}/${maxRetries} failed:`, e); }
    if (attempt < maxRetries) await new Promise(r => setTimeout(r, 600 * attempt));
  }
  return null;
}

async function openReader(arcid, targetPage = 1, title = null, pushHistory = true) {
  if (typeof targetPage === "string" && isNaN(Number(targetPage))) { title = targetPage; targetPage = 1; }
  targetPage = parseInt(targetPage, 10) || 1;
  const activeToken = ++readerOpenToken;
  currentReaderArcId = arcid;

  if (!title) {
    title = (typeof currentArchive !== "undefined" && currentArchive?.arcid === arcid && currentArchive.title)
      ? currentArchive.title
      : ((typeof ReadingHistory !== "undefined" ? ReadingHistory.getProgress(arcid)?.title : null) || "Manga Reader");
  }

  const readerTitle = document.getElementById("reader-title");
  if (readerTitle) readerTitle.innerText = title || "Manga Reader";
  if (typeof closeDrawer === "function") closeDrawer(false);

  document.getElementById("reader-modal")?.classList.add("active");
  document.body.classList.add("modal-open");
  currentPageIndex = 0;
  isOverlayVisible = true;
  if (typeof setOverlayVisibility === "function") setOverlayVisibility(true);

  isWebtoonMode = false;
  switchReaderView();
  if (typeof updateSpreadButton === "function") updateSpreadButton();
  if (typeof updateReaderSettingsUI === "function") updateReaderSettingsUI();
  if (typeof updateProgressDirection === "function") updateProgressDirection();

  document.getElementById("reader-settings-dialog")?.classList.remove("open");
  document.getElementById("reader-settings-backdrop")?.classList.remove("open");

  const readerSkeleton = document.getElementById("reader-skeleton");
  const pagedSpreadWrap = document.getElementById("paged-spread-wrap");
  if (readerSkeleton) readerSkeleton.style.display = "flex";
  if (pagedSpreadWrap) pagedSpreadWrap.style.opacity = "0";

  const pages = await fetchArchivePages(arcid);
  if (activeToken !== readerOpenToken) return;

  if (!pages || pages.length === 0) {
    if (readerSkeleton) readerSkeleton.style.display = "none";
    if (pagedSpreadWrap) pagedSpreadWrap.style.opacity = "1";
    alert("Failed to load archive pages from server. Please check your connection or try again.");
    closeReader();
    return;
  }
  // LANraragi keeps the "new" flag until a client clears it.
  fetch(API.archiveIsNew(arcid), { method: "DELETE" }).catch(() => {});

  currentPages = pages;
  if (readerSkeleton) readerSkeleton.style.display = "none";
  if (pagedSpreadWrap) pagedSpreadWrap.style.opacity = "1";

  const startIdx = (targetPage > 1 && currentPages.length > 0) ? Math.min(targetPage - 1, currentPages.length - 1) : 0;
  currentPageIndex = startIdx;
  if (pushHistory && window.history?.pushState) {
    const url = new URL(window.location);
    url.searchParams.set("id", arcid);
    url.searchParams.set("page", startIdx + 1);
    window.history.pushState({ type: "reader", id: arcid, page: startIdx + 1 }, "", url.pathname + url.search);
  }
  loadPagedPage(currentPageIndex);
}

function closeReader(pushHistory = true) {
  readerOpenToken++;
  clearTimeout(webtoonSaveTimer);
  const spb = document.getElementById("reader-screen-progress-bar");
  if (spb) spb.style.width = "0%";

  const readerModal = document.getElementById("reader-modal");
  const wasActive = readerModal?.classList.contains("active");
  if (readerModal) readerModal.classList.remove("active", "sidebar-hidden", "settings-open");

  if (wasActive && pushHistory && window.history?.pushState) {
    const url = new URL(window.location);
    url.searchParams.delete("id");
    if (typeof currentPageNum !== "undefined" && currentPageNum > 1) url.searchParams.set("page", currentPageNum);
    else url.searchParams.delete("page");
    window.history.pushState({ type: "library", page: currentPageNum || 1 }, "", url.pathname + (url.search || ""));
  }
  if (typeof closeReaderGrid === "function") closeReaderGrid(true);
  document.getElementById("reader-settings-dialog")?.classList.remove("open");
  document.getElementById("reader-settings-backdrop")?.classList.remove("open");
  document.body.classList.remove("modal-open");

  ["paged-img-left", "paged-img-right"].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.src = ""; el.classList.remove("skeleton-loading"); }
  });

  const readerSkeleton = document.getElementById("reader-skeleton");
  if (readerSkeleton) readerSkeleton.style.display = "none";
  const webtoonView = document.getElementById("webtoon-view");
  if (webtoonView) webtoonView.innerHTML = "";

  const activePane = document.querySelector(".view-pane.active");
  if (activePane?.id === "view-history") {
    if (typeof renderHistoryView === "function") renderHistoryView();
  } else if (currentReaderArcId && typeof updateCardProgressUI === "function") {
    updateCardProgressUI(currentReaderArcId);
  }
}

function setupImgLoad(img, src) {
  if (!img || !src) return;
  img.style.display = "block";
  if (img.src === src || img.getAttribute("src") === src) return;
  if (!img.src || img.src === window.location.href || !img.complete) {
    img.src = src;
    img.style.opacity = "1";
    return;
  }
  const pre = new Image();
  pre.src = src;
  if (img.src === pre.src) return;
  const swap = () => { img.src = src; img.style.opacity = "1"; img.classList.remove("skeleton-loading"); };
  if (typeof pre.decode === "function") pre.decode().then(swap).catch(swap);
  else pre.onload = pre.onerror = swap;
}

function loadPagedPage(idx) {
  if (!currentPages.length) return;
  idx = Math.max(0, Math.min(idx, currentPages.length - 1));
  currentPageIndex = idx;
  updateProgressBar(idx, currentPages.length);

  if (window.history?.replaceState && currentReaderArcId) {
    const url = new URL(window.location);
    url.searchParams.set("id", currentReaderArcId);
    url.searchParams.set("page", idx + 1);
    window.history.replaceState({ type: "reader", id: currentReaderArcId, page: idx + 1 }, "", url.pathname + url.search);
  }

  if (currentReaderArcId && currentPages.length > 0 && typeof ReadingHistory !== "undefined") {
    ReadingHistory.saveProgress(currentReaderArcId, idx + 1, currentPages.length);
  }

  const pagedSpreadWrap = document.getElementById("paged-spread-wrap");
  const pagedImgLeft = document.getElementById("paged-img-left");
  const pagedImgRight = document.getElementById("paged-img-right");
  const scrubberCounter = document.getElementById("scrubber-counter");

  if (!isDoublePage) {
    if (pagedSpreadWrap) pagedSpreadWrap.classList.remove("double-mode");
    if (pagedImgLeft) { pagedImgLeft.style.display = "none"; pagedImgLeft.src = ""; pagedImgLeft.classList.remove("skeleton-loading"); }
    setupImgLoad(pagedImgRight, currentPages[idx]);
    if (scrubberCounter) scrubberCounter.innerText = `${idx + 1} / ${currentPages.length}`;
    if (idx + 1 < currentPages.length) new Image().src = currentPages[idx + 1];
    if (idx - 1 >= 0) new Image().src = currentPages[idx - 1];
  } else {
    if (pagedSpreadWrap) pagedSpreadWrap.classList.add("double-mode");
    const hasSecondPage = (idx + 1 < currentPages.length);
    if (hasSecondPage) {
      const isRtl = (readingDirection === "RTL");
      setupImgLoad(isRtl ? pagedImgRight : pagedImgLeft, currentPages[idx]);
      setupImgLoad(isRtl ? pagedImgLeft : pagedImgRight, currentPages[idx + 1]);
      if (scrubberCounter) scrubberCounter.innerText = `${idx + 1}-${idx + 2} / ${currentPages.length}`;
      if (idx + 2 < currentPages.length) new Image().src = currentPages[idx + 2];
      if (idx + 3 < currentPages.length) new Image().src = currentPages[idx + 3];
    } else {
      if (pagedImgLeft) { pagedImgLeft.style.display = "none"; pagedImgLeft.src = ""; pagedImgLeft.classList.remove("skeleton-loading"); }
      setupImgLoad(pagedImgRight, currentPages[idx]);
      if (scrubberCounter) scrubberCounter.innerText = `${idx + 1} / ${currentPages.length}`;
    }
    if (idx - 1 >= 0) new Image().src = currentPages[idx - 1];
    if (idx - 2 >= 0) new Image().src = currentPages[idx - 2];
  }
}

function prevPage() {
  if (!isWebtoonMode && currentPageIndex > 0) loadPagedPage(Math.max(0, currentPageIndex - (isDoublePage ? 2 : 1)));
}

function nextPage() {
  if (isWebtoonMode) return;
  const step = isDoublePage ? 2 : 1;
  if (currentPageIndex + step < currentPages.length) loadPagedPage(currentPageIndex + step);
  else if (isDoublePage && currentPageIndex + 1 < currentPages.length) loadPagedPage(currentPageIndex + 1);
}

function updateProgressBar(pageIndex, totalPages) {
  if (!totalPages || totalPages <= 0) return;
  const pct = Math.min(100, Math.max(0, ((pageIndex + 1) / totalPages) * 100));
  document.getElementById("reader-screen-progress-bar")?.style.setProperty("width", `${pct}%`);
}

function jumpToPage(num) {
  if (isWebtoonMode) document.getElementById(`webtoon-page-${num - 1}`)?.scrollIntoView({ behavior: "smooth" });
  else loadPagedPage(num - 1);
}
