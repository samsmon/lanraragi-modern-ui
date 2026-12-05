// =========================================================================
// Archive Detail Sheet (Drawer) & Swipe-to-Dismiss Gestures
// =========================================================================
function buildReaderLinkHtml(arcid, pageNum, cls, innerHtml) {
  const safeIdJs = escapeJs(arcid);
  const href = escapeHtml(typeof buildAppUrl === "function"
    ? buildAppUrl({ id: arcid, rp: pageNum })
    : `?id=${encodeURIComponent(arcid)}&rp=${pageNum}`);
  return `<a class="${cls}" style="width: 100%;" href="${href}" onclick="return handleSpaLinkClick(event, () => openReader('${safeIdJs}', ${pageNum}))">${innerHtml}</a>`;
}

function openDrawer(item, pushHistory = true) {
  if (!item) return;
  currentArchive = item;
  document.body.classList.add("modal-open");
  const tags = (item.tags || "").split(",").map(t => t.trim()).filter(Boolean);
  const thumbUrl = escapeHtml(API.archiveThumbnail(item.arcid));
  const downloadUrl = escapeHtml(API.archiveDownload(item.arcid));
  const safeArcIdJs = escapeJs(item.arcid);

  const grouped = { artist: [], group: [], language: [], character: [], parody: [], general: [] };
  tags.forEach(t => {
    if (t.startsWith("artist:")) grouped.artist.push(t);
    else if (t.startsWith("group:")) grouped.group.push(t);
    else if (t.startsWith("language:")) grouped.language.push(t);
    else if (t.startsWith("character:")) grouped.character.push(t);
    else if (t.startsWith("parody:")) grouped.parody.push(t);
    else if (!t.startsWith("date_added:") && !t.startsWith("source:")) grouped.general.push(t);
  });

  let tagsHtml = "";
  for (const [category, tagList] of Object.entries(grouped)) {
    if (tagList.length > 0) {
      tagsHtml += `
        <div>
          <div class="tag-category-title">${escapeHtml(category)}</div>
          <div class="tag-chips-wrap">
            ${tagList.map(t => {
              const tagHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ view: "library", page: 1, q: t }) : `?q=${encodeURIComponent(t)}`);
              return `<a class="badge" href="${tagHref}" onclick="handleTagClick(event, '${escapeJs(t)}')">${escapeHtml(t)}</a>`;
            }).join("")}
          </div>
        </div>`;
    }
  }

  const progress = typeof ReadingHistory !== "undefined" ? ReadingHistory.getProgress(item.arcid, item) : null;
  const totalPagesCount = Number(item.pagecount) || (progress ? Number(progress.pagecount) : 0) || 0;
  const lastPageNum = progress ? (Number(progress.lastPage) || 1) : 1;
  const hasProgress = Boolean(progress && lastPageNum > 1);
  const isSaved = typeof SavedArchives !== "undefined" ? SavedArchives.has(item.arcid) : false;
  const bookmarkIcon = typeof getBookmarkSvg === "function" ? getBookmarkSvg(isSaved) : "";

  let actionButtonsHtml = "";
  let progressSummaryHtml = "";

  if (hasProgress) {
    const percent = totalPagesCount > 0 ? Math.min(100, Math.round((lastPageNum / totalPagesCount) * 100)) : 0;
    progressSummaryHtml = `
      <div class="drawer-progress-box">
        <div class="drawer-progress-header">
          <span>Reading Progress</span>
          <strong>Page ${lastPageNum} of ${totalPagesCount || "?"} (${percent}%)</strong>
        </div>
        <div class="drawer-progress-bar">
          <div class="drawer-progress-fill" style="width: ${percent}%;"></div>
        </div>
      </div>`;
    actionButtonsHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${buildReaderLinkHtml(item.arcid, lastPageNum, "btn btn-default", `<svg aria-hidden="true" style="width: 16px; height: 16px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg> Resume (Page ${lastPageNum})`)}
        ${buildReaderLinkHtml(item.arcid, 1, "btn btn-outline", `<svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg> Read from Beginning`)}
      </div>`;
  } else {
    actionButtonsHtml = buildReaderLinkHtml(item.arcid, 1, "btn btn-default", `<svg aria-hidden="true" style="width: 16px; height: 16px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg> Start Reading`);
  }

  const newTabHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ id: item.arcid, rp: lastPageNum }) : `?id=${encodeURIComponent(item.arcid)}&rp=${lastPageNum}`);
  const sheetContentEl = document.getElementById("sheet-content");
  const sheetEl = document.getElementById("sheet");
  const sheetBackdropEl = document.getElementById("sheet-backdrop");

  if (sheetContentEl) {
    sheetContentEl.innerHTML = `
      <div class="detail-header" style="position: relative;">
        <button class="sheet-close-btn" onclick="closeDrawer()" title="Close details" aria-label="Close">✕</button>
        <img class="detail-thumb" src="${thumbUrl}" alt="Cover">
        <div class="detail-info" style="padding-right: 28px;">
          <div class="detail-title">${escapeHtml(item.title)}</div>
          <div style="font-size: 12px; color: var(--muted-foreground);">
            ${totalPagesCount || "?"} pages &bull; ${escapeHtml(formatBytes(item.arcsize || item.size))}
          </div>
          ${progressSummaryHtml}
          ${actionButtonsHtml}
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <button type="button" id="drawer-save-btn" class="btn btn-outline btn-save-toggle${isSaved ? " active" : ""}" style="width: 100%;" aria-pressed="${isSaved}" onclick="toggleDrawerSave()">
              ${bookmarkIcon} ${isSaved ? "Saved" : "Save for Later"}
            </button>
            <a href="${newTabHref}" target="_blank" rel="opener" class="btn btn-outline" style="width: 100%;">
              <svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              Open in New Tab
            </a>
            <a href="${downloadUrl}" download class="btn btn-secondary" style="width: 100%;">
              <svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Download CBZ
            </a>
          </div>
        </div>
      </div>
      <div style="border-top: 1px solid var(--border); padding-top: 14px; display: flex; flex-direction: column; gap: 12px;">
        ${tagsHtml}
      </div>`;
  }

  if (sheetEl) sheetEl.classList.add("open");
  if (sheetBackdropEl) sheetBackdropEl.classList.add("open");
  if (pushHistory && item.arcid && typeof pushAppUrl === "function") {
    const curParams = new URLSearchParams(window.location.search);
    if (curParams.get("id") !== item.arcid || curParams.has("rp")) {
      pushAppUrl({ id: item.arcid, rp: null }, { type: "drawer", id: item.arcid, page: currentPageNum || 1 });
    }
  } else if (typeof syncDocumentTitle === "function") {
    syncDocumentTitle(item.title);
  }
}

function closeDrawer(updateHistory = true) {
  const sheetEl = document.getElementById("sheet");
  const sheetBackdropEl = document.getElementById("sheet-backdrop");

  if (sheetEl) {
    sheetEl.style.transform = "";
    sheetEl.style.transition = "";
    sheetEl.classList.remove("open", "dragging");
  }
  if (sheetBackdropEl) {
    sheetBackdropEl.style.opacity = "";
    sheetBackdropEl.style.transition = "";
    sheetBackdropEl.classList.remove("open", "dragging");
  }
  const readerModal = document.getElementById("reader-modal");
  const isReaderActive = readerModal && readerModal.classList.contains("active");
  if (!isReaderActive) document.body.classList.remove("modal-open");

  if (updateHistory && !isReaderActive) {
    const params = new URLSearchParams(window.location.search);
    if (params.has("id")) {
      if (window.history?.state?.type === "drawer" && typeof window.history.back === "function") {
        window.history.back();
        return;
      }
      if (typeof closeDeepLinkedOverlay === "function") closeDeepLinkedOverlay();
      else if (typeof replaceAppUrl === "function") replaceAppUrl({ id: null, rp: null }, { type: "library", page: currentPageNum || 1 });
    }
  }
  if (typeof syncDocumentTitle === "function") syncDocumentTitle();
}

function setupSheetGestures() {
  const sheetEl = document.getElementById("sheet");
  const sheetBackdropEl = document.getElementById("sheet-backdrop");
  const sheetContentEl = document.getElementById("sheet-content");
  if (!sheetEl) return;

  let touchStartY = 0, touchStartX = 0, currentDeltaY = 0, isDragging = false, canDrag = false;

  sheetEl.addEventListener("touchstart", (e) => {
    if (!sheetEl.classList.contains("open") || e.touches.length !== 1 || window.innerWidth >= 640) return;
    touchStartY = e.touches[0].clientY;
    touchStartX = e.touches[0].clientX;
    currentDeltaY = 0;
    isDragging = false;
    const isHandle = e.target.closest(".sheet-handle-bar");
    const isAtTop = sheetContentEl ? sheetContentEl.scrollTop <= 0 : true;
    canDrag = Boolean(isHandle || isAtTop);
  }, { passive: true });

  sheetEl.addEventListener("touchmove", (e) => {
    if (!canDrag || e.touches.length !== 1 || window.innerWidth >= 640) return;
    const deltaY = e.touches[0].clientY - touchStartY;
    const deltaX = Math.abs(e.touches[0].clientX - touchStartX);
    const isAtTop = sheetContentEl ? sheetContentEl.scrollTop <= 0 : true;

    if (deltaY > 4 && deltaY > deltaX && isAtTop) {
      if (e.cancelable) e.preventDefault();
      isDragging = true;
      currentDeltaY = deltaY;
      sheetEl.classList.add("dragging");
      if (sheetBackdropEl) sheetBackdropEl.classList.add("dragging");
      sheetEl.style.transform = `translateY(${deltaY}px)`;
      if (sheetBackdropEl) sheetBackdropEl.style.opacity = Math.max(0, Math.min(1, 1 - (deltaY / 260))).toString();
    } else if (deltaY <= 0 && isDragging) {
      isDragging = false;
      sheetEl.classList.remove("dragging");
      if (sheetBackdropEl) sheetBackdropEl.classList.remove("dragging");
      sheetEl.style.transform = "";
      if (sheetBackdropEl) sheetBackdropEl.style.opacity = "";
    }
  }, { passive: false });

  const handleTouchEnd = () => {
    if (!isDragging) { canDrag = false; return; }
    isDragging = false;
    canDrag = false;
    sheetEl.classList.remove("dragging");
    if (sheetBackdropEl) sheetBackdropEl.classList.remove("dragging");

    const isDismiss = currentDeltaY > 80;
    sheetEl.style.transition = isDismiss ? "transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)" : "transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)";
    if (sheetBackdropEl) sheetBackdropEl.style.transition = "opacity 0.2s ease";
    sheetEl.style.transform = isDismiss ? "translateY(100%)" : "translateY(0)";
    if (sheetBackdropEl) sheetBackdropEl.style.opacity = isDismiss ? "0" : "1";
    setTimeout(() => {
      if (isDismiss) closeDrawer();
      else {
        sheetEl.style.transform = sheetEl.style.transition = "";
        if (sheetBackdropEl) sheetBackdropEl.style.opacity = sheetBackdropEl.style.transition = "";
      }
    }, 220);
  };

  sheetEl.addEventListener("touchend", handleTouchEnd, { passive: true });
  sheetEl.addEventListener("touchcancel", handleTouchEnd, { passive: true });
}

function handleTagClick(e, tag) {
  if (e && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0)) return;
  if (e) e.preventDefault();
  searchByTag(tag);
}

function searchByTag(tag) {
  closeDrawer(false);
  const readerModal = document.getElementById("reader-modal");
  if (readerModal && readerModal.classList.contains("active") && typeof closeReader === "function") {
    closeReader(false);
  }
  if (typeof selectTaxonomyTag === "function") selectTaxonomyTag(tag);
}
