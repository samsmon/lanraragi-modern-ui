// =========================================================================
// Reader Overlay Controls, Pages Overview Grid, Next Archive & Gestures
// =========================================================================
let gridObserver = null;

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

function toggleReaderSave() {
  if (!currentReaderArcId || typeof SavedArchives === "undefined") return;
  const item = (typeof currentArchive !== "undefined" && currentArchive?.arcid === currentReaderArcId)
    ? currentArchive
    : { arcid: currentReaderArcId, title: document.getElementById("reader-title")?.innerText || "Untitled Manga", pagecount: currentPages.length };
  SavedArchives.toggle(item);
}

function showNextArchiveBanner() {
  const banner = document.getElementById("reader-next-banner");
  if (!banner) return;
  const nextArc = typeof getNextArchiveInList === "function" ? getNextArchiveInList(currentReaderArcId) : null;
  if (!nextArc) {
    banner.innerHTML = `<div style="min-width:0;"><div class="reader-next-label">End of Archive</div><div class="reader-next-title">No next archive in list</div></div><div style="display:flex;gap:6px;flex-shrink:0;"><button type="button" class="btn btn-secondary btn-compact" onclick="closeReader()">Library</button><button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;" onclick="hideNextArchiveBanner()" aria-label="Dismiss">✕</button></div>`;
  } else {
    const href = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: nextArc.arcid, rp: 1 }) : `?id=${encodeURIComponent(nextArc.arcid)}&rp=1`);
    const safeId = escapeJs(nextArc.arcid), safeTitle = escapeJs(nextArc.title || "");
    banner.innerHTML = `<div style="min-width:0;"><div class="reader-next-label">Up Next</div><div class="reader-next-title">${escapeHtml(nextArc.title)}</div></div><div style="display:flex;gap:6px;flex-shrink:0;"><a class="btn btn-default btn-compact" href="${href}" onclick="return handleSpaLinkClick(event, () => openReader('${safeId}', 1, '${safeTitle}'))">Next</a><button type="button" class="btn btn-ghost btn-icon" style="width:28px;height:28px;" onclick="hideNextArchiveBanner()" aria-label="Dismiss">✕</button></div>`;
  }
  banner.classList.add("open");
}

function hideNextArchiveBanner() {
  document.getElementById("reader-next-banner")?.classList.remove("open");
}

function updateSpreadButton() {
  const btn = document.getElementById("reader-spread-btn");
  if (!btn) return;
  btn.title = isDoublePage ? "Double Page Spread" : "Single Page";
  btn.innerHTML = isDoublePage
    ? '<svg aria-hidden="true" style="width: 16px; height: 16px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/></svg>'
    : '<svg aria-hidden="true" style="width: 15px; height: 15px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/></svg>';
}

function toggleReaderSettings() {
  if (window.innerWidth >= 1024) return;
  const dlg = document.getElementById("reader-settings-dialog");
  const bd = document.getElementById("reader-settings-backdrop");
  if (!dlg) return;
  const isOpen = dlg.classList.toggle("open");
  if (bd) bd.classList.toggle("open", isOpen);
  document.getElementById("reader-modal")?.classList.toggle("settings-open", isOpen);
}

function updateReaderSettingsUI() {
  const isRtl = (readingDirection === "RTL");
  document.getElementById("setting-dir-rtl")?.classList.toggle("active", isRtl);
  document.getElementById("setting-dir-ltr")?.classList.toggle("active", !isRtl);
  document.getElementById("setting-spread-single")?.classList.toggle("active", !isDoublePage);
  document.getElementById("setting-spread-double")?.classList.toggle("active", isDoublePage);
  document.getElementById("setting-mode-paged")?.classList.toggle("active", !isWebtoonMode);
  document.getElementById("setting-mode-webtoon")?.classList.toggle("active", isWebtoonMode);
}

function updateProgressDirection() {
  document.getElementById("reader-screen-progress")?.classList.toggle("rtl", readingDirection === "RTL");
}

function toggleReaderOverlay() { setOverlayVisibility(!isOverlayVisible); }

function setOverlayVisibility(visible) {
  isOverlayVisible = visible;
  document.getElementById("reader-bottom")?.classList.toggle("hidden", !visible);
  document.getElementById("reader-modal")?.classList.toggle("sidebar-hidden", !visible);
}

function handleTouchLeft() { readingDirection === "RTL" ? nextPage() : prevPage(); }
function handleTouchRight() { readingDirection === "RTL" ? prevPage() : nextPage(); }

function handleWebtoonClick(e) {
  if (e.target.closest("#reader-next-bar")) return;
  const canvas = document.getElementById("reader-canvas");
  if (!canvas) return;
  const clientY = e.clientY, vh = window.innerHeight, scrollStep = canvas.clientHeight * 0.75;
  if (clientY < vh * 0.3) canvas.scrollBy({ top: -scrollStep, behavior: "smooth" });
  else if (clientY > vh * 0.7) canvas.scrollBy({ top: scrollStep, behavior: "smooth" });
  else toggleReaderOverlay();
}

function handleCanvasScroll() {
  if (!isWebtoonMode) return;
  const canvas = document.getElementById("reader-canvas");
  if (!canvas || !currentPages.length) return;
  const maxScroll = canvas.scrollHeight - canvas.clientHeight;
  const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (canvas.scrollTop / maxScroll) * 100)) : 0;
  document.getElementById("reader-screen-progress-bar")?.style.setProperty("width", `${pct}%`);

  const canvasMid = canvas.scrollTop + (canvas.clientHeight / 2);
  let activeIdx = 0;
  for (let i = 0; i < currentPages.length; i++) {
    const img = document.getElementById(`webtoon-page-${i}`);
    if (img && img.offsetTop <= canvasMid) activeIdx = i;
    else if (img && img.offsetTop > canvasMid) break;
  }
  currentPageIndex = activeIdx;
  const counter = document.getElementById("scrubber-counter");
  if (counter) counter.innerText = `${activeIdx + 1} / ${currentPages.length}`;
  if (currentReaderArcId && typeof replaceAppUrl === "function") {
    replaceAppUrl({ id: currentReaderArcId, rp: activeIdx + 1 }, { type: "reader", id: currentReaderArcId, rp: activeIdx + 1 });
  }
  if (currentReaderArcId && currentPages.length > 0 && typeof ReadingHistory !== "undefined") {
    const arcIdToSave = currentReaderArcId, pageToSave = activeIdx + 1, totalToSave = currentPages.length;
    clearTimeout(webtoonSaveTimer);
    webtoonSaveTimer = setTimeout(() => ReadingHistory.saveProgress(arcIdToSave, pageToSave, totalToSave), 300);
  }
}

function renderWebtoonView() {
  const webtoonView = document.getElementById("webtoon-view");
  if (!webtoonView) return;
  webtoonView.innerHTML = "";
  webtoonView.onclick = handleWebtoonClick;
  currentPages.forEach((url, i) => {
    webtoonView.appendChild(Object.assign(document.createElement("img"), { id: `webtoon-page-${i}`, src: url, loading: "lazy" }));
  });
  if (currentPages.length > 0) {
    const nextBar = document.createElement("div");
    nextBar.id = "reader-next-bar";
    nextBar.className = "reader-next-bar";
    const nextArc = typeof getNextArchiveInList === "function" ? getNextArchiveInList(currentReaderArcId) : null;
    if (nextArc) {
      const href = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: nextArc.arcid, rp: 1 }) : `?id=${encodeURIComponent(nextArc.arcid)}&rp=1`);
      const safeId = escapeJs(nextArc.arcid), safeTitle = escapeJs(nextArc.title || "");
      nextBar.innerHTML = `<div class="reader-next-label">Up Next</div><div style="font-size:14px;font-weight:600;color:var(--foreground);">${escapeHtml(nextArc.title)}</div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;"><a class="btn btn-default" href="${href}" onclick="return handleSpaLinkClick(event, () => openReader('${safeId}', 1, '${safeTitle}'))">Read Next Archive</a><button type="button" class="btn btn-secondary" onclick="closeReader()">Back to Library</button></div>`;
    } else {
      nextBar.innerHTML = `<div class="reader-next-label">End of Archive</div><button type="button" class="btn btn-secondary" onclick="closeReader()">Back to Library</button>`;
    }
    webtoonView.appendChild(nextBar);
  }
}

function openReaderGrid() {
  try {
    if (window.history?.state?.modal !== "readerGrid") {
      window.history.pushState({ modal: "readerGrid", id: currentReaderArcId, rp: currentPageIndex + 1 }, "", window.location.pathname + window.location.search);
    }
  } catch (e) {}
  const gridSheetTotal = document.getElementById("grid-sheet-total");
  const gridSheetBody = document.getElementById("grid-sheet-body");
  const readerGridSheet = document.getElementById("reader-grid-sheet");
  if (!gridSheetBody) return;
  if (gridSheetTotal) gridSheetTotal.innerText = currentPages.length;
  gridSheetBody.innerHTML = "";
  if (gridObserver) gridObserver.disconnect();
  gridObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const img = entry.target;
        if (img.dataset.src) { img.src = img.dataset.src; img.removeAttribute("data-src"); }
        gridObserver.unobserve(img);
      }
    });
  }, { root: gridSheetBody, rootMargin: "150px" });

  const fragment = document.createDocumentFragment();
  currentPages.forEach((pageUrl, idx) => {
    const card = document.createElement("div");
    const isActive = (idx === currentPageIndex || (isDoublePage && idx === currentPageIndex + 1));
    card.className = "page-thumb-card" + (isActive ? " active" : "");
    card.innerHTML = `<div class="page-thumb-img-wrap skeleton"><img data-src="${escapeHtml(pageUrl)}" alt="${idx + 1}" decoding="async" style="opacity:0;transition:opacity 0.2s ease;"></div><div class="page-num">${idx + 1}</div>`;
    const img = card.querySelector("img"), wrap = card.querySelector(".page-thumb-img-wrap");
    img.onload = () => { wrap?.classList.remove("skeleton"); img.style.opacity = "1"; };
    img.onerror = () => { wrap?.classList.remove("skeleton"); };
    gridObserver.observe(img);
    card.onclick = () => { closeReaderGrid(); jumpToPage(idx + 1); };
    fragment.appendChild(card);
  });
  gridSheetBody.appendChild(fragment);
  document.getElementById("reader-grid-backdrop")?.classList.add("open");
  readerGridSheet?.classList.add("open");
  const activeEl = gridSheetBody.querySelector(".page-thumb-card.active");
  if (activeEl) setTimeout(() => activeEl.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
}

function closeReaderGrid(fromPopState = false) {
  document.getElementById("reader-grid-backdrop")?.classList.remove("open");
  document.getElementById("reader-grid-sheet")?.classList.remove("open");
  if (gridObserver) { gridObserver.disconnect(); gridObserver = null; }
  if (!fromPopState && window.history?.replaceState && window.history.state?.modal === "readerGrid") {
    window.history.replaceState({ type: "reader", id: currentReaderArcId, rp: currentPageIndex + 1 }, "", window.location.pathname + window.location.search);
  }
}

function setupSwipeGestures() {
  const pagedView = document.getElementById("paged-view");
  if (!pagedView) return;
  let touchStartX = 0, touchStartY = 0;
  pagedView.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) { touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY; }
  }, { passive: true });
  pagedView.addEventListener("touchend", (e) => {
    if (e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - touchStartX, dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) (readingDirection === "RTL" ? dx > 0 : dx < 0) ? nextPage() : prevPage();
    }
  }, { passive: true });
}

function initReaderSettingsSwipe() {
  const dlg = document.getElementById("reader-settings-dialog"), bd = document.getElementById("reader-settings-backdrop");
  if (!dlg) return;
  if (bd) bd.addEventListener("touchmove", (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  let startY = 0, deltaY = 0, isDragging = false;
  dlg.addEventListener("touchstart", (e) => {
    if (!dlg.classList.contains("open") || e.touches.length !== 1 || window.innerWidth >= 1024 || e.target.closest("button, .tab-trigger")) return;
    startY = e.touches[0].clientY; deltaY = 0; isDragging = true;
  }, { passive: true });
  dlg.addEventListener("touchmove", (e) => {
    if (!isDragging || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 0) {
      deltaY = dy; dlg.classList.add("dragging"); bd?.classList.add("dragging");
      dlg.style.transform = `translateY(${dy}px)`;
      if (bd) bd.style.opacity = Math.max(0, 1 - dy / 250).toString();
    } else { dlg.style.transform = ""; if (bd) bd.style.opacity = ""; }
  }, { passive: true });
  const endDrag = () => {
    if (!isDragging) return;
    isDragging = false; dlg.classList.remove("dragging"); bd?.classList.remove("dragging");
    const isDismiss = deltaY > 60;
    dlg.style.transition = isDismiss ? "transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)" : "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)";
    if (bd) bd.style.transition = "opacity 0.2s ease";
    dlg.style.transform = isDismiss ? "translateY(100%)" : "translateY(0)";
    if (bd) bd.style.opacity = isDismiss ? "0" : "1";
    setTimeout(() => { if (isDismiss) toggleReaderSettings(); dlg.style.transform = dlg.style.transition = ""; if (bd) bd.style.opacity = bd.style.transition = ""; }, 220);
  };
  dlg.addEventListener("touchend", endDrag, { passive: true });
  dlg.addEventListener("touchcancel", endDrag, { passive: true });
}

function initReader() {
  document.getElementById("reader-canvas")?.addEventListener("scroll", handleCanvasScroll, { passive: true });
  initReaderSettingsSwipe();
}

if (typeof document !== "undefined") {
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", initReader) : initReader();
}
