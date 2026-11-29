// =========================================================================
// Archive Detail Sheet (Drawer) & Swipe-to-Dismiss Gestures
// =========================================================================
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
            ${tagList.map(t => `<a class="badge" href="?q=${encodeURIComponent(t)}" onclick="handleTagClick(event, '${escapeJs(t)}')">${escapeHtml(t)}</a>`).join("")}
          </div>
        </div>
      `;
    }
  }

  const progress = typeof ReadingHistory !== "undefined" ? ReadingHistory.getProgress(item.arcid, item) : null;
  const totalPagesCount = Number(item.pagecount) || (progress ? Number(progress.pagecount) : 0) || 0;
  const lastPageNum = progress ? (Number(progress.lastPage) || 1) : 1;
  const hasProgress = Boolean(progress && lastPageNum > 1);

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
      </div>
    `;
    actionButtonsHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <button class="btn btn-default" style="width: 100%;" onclick="openReader('${safeArcIdJs}', ${lastPageNum})">
          <svg style="width: 16px; height: 16px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          Resume (Page ${lastPageNum})
        </button>
        <button class="btn btn-outline" style="width: 100%;" onclick="openReader('${safeArcIdJs}', 1)">
          <svg style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>
          Read from Beginning
        </button>
      </div>
    `;
  } else {
    actionButtonsHtml = `
      <button class="btn btn-default" style="width: 100%;" onclick="openReader('${safeArcIdJs}', 1)">
        <svg style="width: 16px; height: 16px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
        Start Reading
      </button>
    `;
  }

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
          <div>
            <a href="${downloadUrl}" download class="btn btn-secondary" style="width: 100%;">
              <svg style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Download CBZ
            </a>
          </div>
        </div>
      </div>
      <div style="border-top: 1px solid var(--border); padding-top: 14px; display: flex; flex-direction: column; gap: 12px;">
        ${tagsHtml}
      </div>
    `;
  }

  if (sheetEl) sheetEl.classList.add("open");
  if (sheetBackdropEl) sheetBackdropEl.classList.add("open");
  if (pushHistory && window.history && window.history.pushState && item.arcid) {
    const url = new URL(window.location);
    if (url.searchParams.get("id") !== item.arcid || url.searchParams.has("page")) {
      url.searchParams.set("id", item.arcid);
      url.searchParams.delete("page");
      window.history.pushState({ type: "drawer", id: item.arcid }, "", url.pathname + url.search);
    }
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
  if (!isReaderActive) {
    document.body.classList.remove("modal-open");
  }
  if (updateHistory && !isReaderActive && window.history && window.history.replaceState) {
    const url = new URL(window.location);
    if (url.searchParams.has("id")) {
      url.searchParams.delete("id");
      if (typeof currentPageNum !== "undefined" && currentPageNum > 1) {
        url.searchParams.set("page", currentPageNum);
      }
      const cleanUrl = url.pathname + (url.search ? url.search : "") + url.hash;
      window.history.replaceState({ type: "library", page: typeof currentPageNum !== "undefined" ? currentPageNum : 1 }, "", cleanUrl);
    }
  }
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
  if (e.ctrlKey || e.metaKey || e.button === 1) return;
  e.preventDefault();
  searchByTag(tag);
}

function searchByTag(tag) {
  closeDrawer();
  const readerModal = document.getElementById("reader-modal");
  if (readerModal && readerModal.classList.contains("active") && typeof closeReader === "function") {
    closeReader(false);
  }
  if (typeof selectTaxonomyTag === "function") selectTaxonomyTag(tag);
}

async function triggerRandom() {
  try {
    const randomStart = (typeof totalRecords !== "undefined" && totalRecords > 0) ? Math.floor(Math.random() * totalRecords) : 0;
    let data = await (await fetch(buildSearchUrl(randomStart))).json();
    // LANraragi can report more records than it pages through.
    if (!data.data?.length && randomStart > 0) data = await (await fetch(buildSearchUrl(0))).json();
    if (data.data && data.data.length > 0) openDrawer(data.data[0]);
  } catch (e) {
    console.error("Random archive error:", e);
  }
}
