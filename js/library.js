// =========================================================================
// Library Grid, Card Rendering, Pagination & Filter Controls
// =========================================================================
function toggleDensity() {
  if (!mangaGrid) mangaGrid = document.getElementById("manga-grid");
  isDense = !isDense;
  mangaGrid.classList.toggle("grid-dense", isDense);
  mangaGrid.classList.toggle("grid-comfortable", !isDense);
}

function handleSearchInput(val) {
  if (!clearBtn) clearBtn = document.getElementById("clear-search-btn");
  if (clearBtn) clearBtn.classList.toggle("visible", val.length > 0);
  if (typeof getActiveSearchToken === "function" && typeof renderTagSuggestions === "function") {
    const { token } = getActiveSearchToken(val);
    renderTagSuggestions(token);
  }
  clearTimeout(searchDebounceTimeout);
  searchDebounceTimeout = setTimeout(() => executeSearch(val.trim()), 400);
}

function handleSearchKeyDown(e) {
  if (e.key === "Enter") {
    clearTimeout(searchDebounceTimeout);
    if (!searchInput) searchInput = document.getElementById("search-input");
    executeSearch(searchInput ? searchInput.value.trim() : "");
  }
}

function executeSearch(query) {
  currentSearch = query;
  updateFilterBadge();
  goToPage(1);
}

function clearSearch() {
  if (!searchInput) searchInput = document.getElementById("search-input");
  if (!clearBtn) clearBtn = document.getElementById("clear-search-btn");
  if (searchInput) searchInput.value = "";
  if (clearBtn) clearBtn.classList.remove("visible");
  currentSearch = "";
  currentLanguage = "";
  document.querySelectorAll(".filter-row .badge").forEach(c => c.classList.remove("active"));
  document.getElementById("filter-chip-all")?.classList.add("active");
  updateFilterBadge();
  goToPage(1);
}

function applyLanguageFilter(langTag, chipEl) {
  document.querySelectorAll(".filter-row .badge").forEach(c => c.classList.remove("active"));
  if (chipEl) chipEl.classList.add("active");
  else {
    const defaultChip = document.getElementById(langTag ? (langTag === "language:en" ? "filter-chip-en" : "filter-chip-ja") : "filter-chip-all");
    if (defaultChip) defaultChip.classList.add("active");
  }
  currentLanguage = langTag;
  updateFilterBadge();
  goToPage(1);
}

function updateFilterBadge() {
  if (!currentFilterBadge) currentFilterBadge = document.getElementById("current-filter-badge");
  if (!currentFilterText) currentFilterText = document.getElementById("current-filter-text");
  const activeParts = [];
  if (currentSearch) activeParts.push(`"${currentSearch}"`);
  if (currentLanguage) activeParts.push(currentLanguage === "language:en" ? "English" : (currentLanguage === "language:ja" ? "Japanese" : currentLanguage));
  if (activeParts.length > 0) {
    if (currentFilterText) currentFilterText.innerText = activeParts.join(" + ");
    if (currentFilterBadge) currentFilterBadge.style.display = "inline-flex";
  } else if (currentFilterBadge) {
    currentFilterBadge.style.display = "none";
  }
}

function changeSort(val) {
  const parts = val.split(":");
  currentSortBy = parts[0];
  currentSortOrder = parts[1];
  goToPage(1);
}

function renderGridSkeletons(count = 10) {
  if (!mangaGrid) mangaGrid = document.getElementById("manga-grid");
  if (!mangaGrid) return;
  mangaGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const card = document.createElement("div");
    card.className = "manga-card manga-card-skeleton";
    card.innerHTML = `
      <div class="card-thumb-wrap skeleton"></div>
      <div class="card-info" style="display: flex; flex-direction: column; gap: 6px; padding: 10px;">
        <div class="skeleton" style="height: 13px; width: 85%; border-radius: 4px;"></div>
        <div class="skeleton" style="height: 11px; width: 55%; border-radius: 4px;"></div>
        <div class="card-meta" style="margin-top: 4px; display: flex; justify-content: space-between; align-items: center;">
          <div class="skeleton" style="height: 14px; width: 52px; border-radius: 4px;"></div>
          <div class="skeleton" style="height: 11px; width: 26px; border-radius: 4px;"></div>
        </div>
      </div>
    `;
    fragment.appendChild(card);
  }
  mangaGrid.appendChild(fragment);
}

async function fetchArchives(pageNum = 1) {
  if (isLoading) return;
  if (pageNum < 1) pageNum = 1;
  currentPageNum = pageNum;
  const startRecord = (currentPageNum - 1) * PAGE_SIZE;

  if (!mangaGrid) mangaGrid = document.getElementById("manga-grid");
  if (!libraryCountText) libraryCountText = document.getElementById("library-count-text");

  isLoading = true;
  if (mangaGrid && mangaGrid.children.length > 0 && !mangaGrid.querySelector(".manga-card-skeleton")) {
    mangaGrid.style.transition = "opacity 0.15s ease";
    mangaGrid.style.opacity = "0.35";
    mangaGrid.style.pointerEvents = "none";
  } else {
    renderGridSkeletons(10);
  }

  try {
    const filterComponents = [];
    if (currentSearch) filterComponents.push(currentSearch);
    if (currentLanguage && !currentSearch.toLowerCase().includes("language:")) filterComponents.push(currentLanguage);
    const finalFilter = typeof normalizeQuery === "function" ? normalizeQuery(filterComponents.join(", ")) : filterComponents.join(", ");

    let url = `${API.SEARCH}?start=${startRecord}&length=${PAGE_SIZE}&sortby=${currentSortBy}&order=${currentSortOrder}`;
    if (finalFilter) url += `&filter=${encodeURIComponent(finalFilter)}`;
    if (currentFolder) url += `&category=${encodeURIComponent(currentFolder)}`;

    const res = await fetch(url);
    const data = await res.json();

    totalRecords = data.recordsFiltered ?? data.recordsTotal ?? 0;
    totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
    if (libraryCountText) libraryCountText.innerText = `${totalRecords.toLocaleString()} Archives`;
    updatePaginationUI();

    const items = (data.data ?? []).slice(0, PAGE_SIZE);
    if (items.length === 0) {
      if (mangaGrid) mangaGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; color: var(--muted);">No manga found matching your query.</div>`;
      return;
    }
    renderMangaCards(items);
  } catch (err) {
    console.error("Error fetching archives:", err);
    if (libraryCountText) libraryCountText.innerText = "Error connecting to server";
    if (mangaGrid) mangaGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px 20px; color: var(--muted);">Failed to load page.</div>`;
  } finally {
    isLoading = false;
    if (mangaGrid) { mangaGrid.style.opacity = "1"; mangaGrid.style.pointerEvents = "auto"; }
  }
}

function goToPage(pageNum, pushHistory = true) {
  if (isNaN(pageNum) || pageNum < 1) pageNum = 1;
  if (totalPages > 0 && pageNum > totalPages) pageNum = totalPages;
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (pushHistory && window.history?.pushState) {
    const url = new URL(window.location);
    url.searchParams.set("page", pageNum);
    if (currentSearch && currentSearch.trim()) url.searchParams.set("q", currentSearch.trim());
    else url.searchParams.delete("q");
    if (currentFolder) url.searchParams.set("folder", currentFolder);
    else url.searchParams.delete("folder");
    url.searchParams.delete("id");
    window.history.pushState({ type: "library", page: pageNum }, "", url.pathname + url.search);
  }
  fetchArchives(pageNum);
}

function handlePageInputBlur(val) {
  const parsed = parseInt(val, 10);
  if (!isNaN(parsed) && parsed !== currentPageNum) goToPage(parsed);
  else {
    const pageInput = document.getElementById("page-input");
    if (pageInput) pageInput.value = currentPageNum;
  }
}

function updatePaginationUI() {
  const pageInput = document.getElementById("page-input");
  const pageTotalText = document.getElementById("page-total-text");
  if (pageInput) pageInput.value = currentPageNum;
  if (pageTotalText) pageTotalText.innerText = totalPages;
  const atStart = (currentPageNum <= 1);
  const atEnd = (currentPageNum >= totalPages);
  ["page-prev-btn", "page-first-btn"].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = atStart; });
  ["page-next-btn", "page-last-btn"].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = atEnd; });
}

function renderMangaCards(items) {
  if (!mangaGrid) mangaGrid = document.getElementById("manga-grid");
  if (!mangaGrid) return;
  mangaGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();
  items.forEach(item => {
    const card = document.createElement("a");
    card.className = "manga-card";
    card.dataset.arcid = item.arcid;
    card.href = `?id=${encodeURIComponent(item.arcid)}`;

    const tags = (item.tags || "").split(",").map(t => t.trim());
    let artist = "", lang = "";
    tags.forEach(t => {
      if (t.startsWith("artist:")) artist = t.replace("artist:", "");
      if (t === "language:english" || t === "language:en") lang = "EN";
      if (t === "language:japanese" || t === "language:ja") lang = "JA";
    });

    const thumbUrl = escapeHtml(API.archiveThumbnail(item.arcid));
    const prog = typeof ReadingHistory !== "undefined" ? ReadingHistory.getProgress(item.arcid, item) : null;
    const hasProgress = prog && prog.lastPage > 1;
    const totalP = Number(item.pagecount) || (prog ? Number(prog.pagecount) : 0) || 0;
    const percent = (hasProgress && totalP > 0) ? Math.min(100, Math.round((prog.lastPage / totalP) * 100)) : 0;

    card.innerHTML = `
      <div class="card-thumb-wrap">
        <img class="card-thumb" src="${thumbUrl}" loading="lazy" alt="${escapeHtml(item.title)}">
        ${lang ? `<span class="card-badge-top">${lang}</span>` : ""}
        ${hasProgress ? `<div class="card-progress-bar"><div class="card-progress-fill" style="width: ${percent}%;"></div></div>` : ""}
      </div>
      <div class="card-info">
        <div class="card-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
        <div class="card-meta">
          <span class="artist-badge">${escapeHtml(artist || "Unknown")}</span>
          ${hasProgress ? `<span class="progress-badge">p. ${Number(prog.lastPage) || 1}/${totalP || "?"}</span>` : `<span>${totalP || "?"}p</span>`}
        </div>
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey || e.button === 1) return;
      e.preventDefault();
      if (typeof openDrawer === "function") openDrawer(item);
    });
    fragment.appendChild(card);
  });
  mangaGrid.appendChild(fragment);
}
