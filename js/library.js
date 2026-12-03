// =========================================================================
// Library Grid, Card Rendering, Numbered Pagination & Filter Controls
// =========================================================================
let libraryAbortController = null;
let libraryRequestToken = 0;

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
  if (typeof currentView !== "undefined" && currentView === "random") {
    if (typeof loadRandomRecommendations === "function") loadRandomRecommendations(true);
    return;
  }
  if (typeof currentView !== "undefined" && currentView !== "library" && typeof switchMainView === "function") {
    switchMainView("library", { pushHistory: false });
  }
  goToPage(1);
}

function clearSearch() {
  if (!searchInput) searchInput = document.getElementById("search-input");
  if (!clearBtn) clearBtn = document.getElementById("clear-search-btn");
  if (searchInput) searchInput.value = "";
  if (clearBtn) clearBtn.classList.remove("visible");
  currentSearch = "";
  currentLanguage = "";
  currentReadFilter = "";
  if (typeof syncReadControls === "function") syncReadControls();
  if (typeof syncLanguageChips === "function") syncLanguageChips();
  updateFilterBadge();
  goToPage(1);
}

function applyLanguageFilter(langTag) {
  currentLanguage = langTag || "";
  if (typeof syncLanguageChips === "function") syncLanguageChips();
  updateFilterBadge();
  if (typeof currentView !== "undefined" && currentView === "random") {
    if (typeof loadRandomRecommendations === "function") loadRandomRecommendations(true);
    return;
  }
  goToPage(1);
}

function updateFilterBadge() {
  if (!currentFilterBadge) currentFilterBadge = document.getElementById("current-filter-badge");
  if (!currentFilterText) currentFilterText = document.getElementById("current-filter-text");
  const activeParts = [];
  if (currentSearch) activeParts.push(`"${currentSearch}"`);
  if (currentLanguage) activeParts.push(currentLanguage === "language:en" ? "English" : (currentLanguage === "language:ja" ? "Japanese" : currentLanguage));
  if (typeof currentReadFilter !== "undefined" && currentReadFilter) activeParts.push(READ_FILTERS[currentReadFilter]);
  if (typeof updateFilterToggle === "function") updateFilterToggle();
  if (typeof syncLanguageChips === "function") syncLanguageChips();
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
  if (typeof updateFilterToggle === "function") updateFilterToggle();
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
      </div>`;
    fragment.appendChild(card);
  }
  mangaGrid.appendChild(fragment);
}

const SMART_ROMAN = { II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };

function getSmartTitleParts(rawTitle) {
  const raw = String(rawTitle || "").trim();
  let s = raw.replace(/^(?:\s*(?:\[[^\]]*\]|\([^)]*\)))+\s*/, "").trim();
  if (!s) s = raw;
  s = s.replace(/\s*(?:\([^)]*\)|\[[^\]]*\])+\s*$/, "").trim() || s;

  let order = 0;
  let m;
  if ((m = s.match(/(?:^|\s)[~-]?\s*(?:side\s*story|extra|omake|epilogue|afterword)\s*[~-]?\s*$/i))) {
    order = 999999;
    s = s.slice(0, m.index);
  } else if ((m = s.match(/[\s~-]+(?:part|pt\.?|vol\.?|v\.?|ch\.?|chapter|ep\.?|episode|#)\s*(\d+(?:\.\d+)?)\s*~?\s*$/i))) {
    order = Number(m[1]) || 0;
    s = s.slice(0, m.index);
  } else if ((m = s.match(/\s+(II|III|IV|V|VI|VII|VIII|IX|X)\s*$/))) {
    order = SMART_ROMAN[m[1]] || 0;
    s = s.slice(0, m.index);
  } else if ((m = s.match(/\s+(前編|上)\s*$/))) {
    order = 1;
    s = s.slice(0, m.index);
  } else if ((m = s.match(/\s+(中編|中)\s*$/))) {
    order = 2;
    s = s.slice(0, m.index);
  } else if ((m = s.match(/\s+(後編|下)\s*$/))) {
    order = 3;
    s = s.slice(0, m.index);
  } else if ((m = s.match(/\s+(\d+(?:\.\d+)?)\s*$/))) {
    order = Number(m[1]) || 0;
    s = s.slice(0, m.index);
  }

  const base = (s.replace(/[\s\-:~.]+$/g, "").trim() || raw).toLowerCase();
  return { base, order, raw };
}

function compareSmartTitle(a, b) {
  const pa = getSmartTitleParts(a?.title);
  const pb = getSmartTitleParts(b?.title);
  const baseCmp = pa.base.localeCompare(pb.base, undefined, { numeric: true, sensitivity: "base" });
  if (baseCmp !== 0) return baseCmp;
  if (pa.order !== pb.order) return pa.order - pb.order;
  return pa.raw.localeCompare(pb.raw, undefined, { numeric: true, sensitivity: "base" });
}

async function fetchAllClientSortItems(signal) {
  const hasFilter = Boolean(
    (typeof currentSearch !== "undefined" && currentSearch) ||
    (typeof currentLanguage !== "undefined" && currentLanguage) ||
    (typeof currentFolder !== "undefined" && currentFolder) ||
    (typeof currentReadFilter !== "undefined" && currentReadFilter)
  );
  if (!hasFilter) {
    const res = await fetch(API.ARCHIVES, signal ? { signal } : undefined);
    const data = await res.json();
    return Array.isArray(data) ? data : (data?.data ?? []);
  }
  const firstRes = await fetch(buildSearchUrl(0, 100), signal ? { signal } : undefined);
  const firstData = await firstRes.json();
  const items = [...(firstData.data ?? [])];
  const total = Number(firstData.recordsFiltered ?? firstData.recordsTotal ?? items.length) || items.length;
  if (total <= items.length || items.length === 0) return items;
  const pageLen = items.length;
  const offsets = [];
  for (let s = pageLen; s < total; s += pageLen) offsets.push(s);
  const rest = await Promise.all(
    offsets.map((s) => fetch(buildSearchUrl(s, pageLen), signal ? { signal } : undefined).then((r) => r.json()))
  );
  rest.forEach((chunk) => {
    if (Array.isArray(chunk?.data)) items.push(...chunk.data);
  });
  return items;
}

async function fetchArchives(pageNum = 1) {
  if (pageNum < 1) pageNum = 1;
  currentPageNum = pageNum;
  const startRecord = (currentPageNum - 1) * PAGE_SIZE;

  if (!mangaGrid) mangaGrid = document.getElementById("manga-grid");
  if (!libraryCountText) libraryCountText = document.getElementById("library-count-text");

  if (libraryAbortController) libraryAbortController.abort();
  libraryAbortController = typeof AbortController !== "undefined" ? new AbortController() : null;
  const reqToken = ++libraryRequestToken;

  isLoading = true;
  if (mangaGrid && mangaGrid.children.length > 0 && !mangaGrid.querySelector(".manga-card-skeleton")) {
    mangaGrid.style.transition = "opacity 0.15s ease";
    mangaGrid.style.opacity = "0.35";
    mangaGrid.style.pointerEvents = "none";
  } else {
    renderGridSkeletons(10);
  }

  try {
    const isClientPageSort = currentSortBy === "pagecount" && currentReadFilter !== "continue";
    const isClientSmartSort = currentSortBy === "smart_title" && currentReadFilter !== "continue";
    const isClientSort = isClientPageSort || isClientSmartSort;
    const signal = libraryAbortController ? libraryAbortController.signal : undefined;

    let allItems = [];
    let data = null;
    if (isClientSort) {
      allItems = await fetchAllClientSortItems(signal);
    } else {
      const res = await fetch(buildSearchUrl(startRecord), signal ? { signal } : undefined);
      data = await res.json();
      allItems = data.data ?? [];
    }
    if (reqToken !== libraryRequestToken) return;

    let items;
    if (isClientSort) {
      const dir = currentSortOrder === "asc" ? 1 : -1;
      allItems = [...allItems].sort((a, b) => isClientSmartSort
        ? dir * compareSmartTitle(a, b)
        : dir * ((Number(a.pagecount) || 0) - (Number(b.pagecount) || 0))
      );
      totalRecords = allItems.length;
      totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
      items = allItems.slice(startRecord, startRecord + PAGE_SIZE);
    } else {
      totalRecords = data.recordsFiltered ?? data.recordsTotal ?? 0;
      totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));
      items = allItems.slice(0, PAGE_SIZE);
    }
    if (libraryCountText) libraryCountText.innerText = `${totalRecords.toLocaleString()} Archives`;
    updatePaginationUI();

    if (typeof currentArchiveList !== "undefined") currentArchiveList = items;
    if (items.length === 0) {
      if (mangaGrid) mangaGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; color: var(--muted);">No manga found matching your query.</div>`;
      return;
    }
    renderMangaCards(items);
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (reqToken !== libraryRequestToken) return;
    console.error("Error fetching archives:", err);
    if (libraryCountText) libraryCountText.innerText = "Error connecting to server";
    if (mangaGrid) mangaGrid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px 20px; color: var(--muted);">Failed to load page.</div>`;
  } finally {
    if (reqToken === libraryRequestToken) {
      isLoading = false;
      if (mangaGrid) { mangaGrid.style.opacity = "1"; mangaGrid.style.pointerEvents = "auto"; }
    }
  }
}

function goToPage(pageNum, pushHistory = true) {
  if (isNaN(pageNum) || pageNum < 1) pageNum = 1;
  if (totalPages > 0 && pageNum > totalPages) pageNum = totalPages;
  if (typeof currentView !== "undefined" && currentView !== "library" && typeof switchMainView === "function") {
    switchMainView("library", { pushHistory: false });
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (pushHistory && typeof pushAppUrl === "function") {
    pushAppUrl({ view: "library", page: pageNum, id: null, rp: null }, { type: "library", page: pageNum });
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

function getPaginationWindow(current, total) {
  const cur = Math.max(1, Math.min(Number(current) || 1, Math.max(1, Number(total) || 1)));
  const max = Math.max(1, Number(total) || 1);
  if (max <= 7) return Array.from({ length: max }, (_, i) => i + 1);

  const pages = [1];
  let left = Math.max(2, cur - 2);
  let right = Math.min(max - 1, cur + 2);
  if (cur <= 4) right = Math.max(right, 5);
  if (cur >= max - 3) left = Math.min(left, max - 4);

  if (left > 3) pages.push("...");
  else if (left === 3) pages.push(2);

  for (let i = left; i <= right; i++) pages.push(i);

  if (right < max - 2) pages.push("...");
  else if (right === max - 2) pages.push(max - 1);

  pages.push(max);
  return pages;
}

function buildPageNavLink(label, page, opts = {}) {
  const href = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ view: "library", page, id: null, rp: null }) : `?page=${page}`);
  const cls = [opts.className || "page-num-link", opts.disabled ? "disabled" : ""].filter(Boolean).join(" ");
  const ariaCurrent = opts.active ? ' aria-current="page"' : "";
  const ariaDisabled = opts.disabled ? ' aria-disabled="true" tabindex="-1"' : "";
  const titleAttr = opts.title ? ` title="${escapeHtml(opts.title)}"` : "";
  const click = opts.disabled ? "event.preventDefault(); return false;" : `return handleSpaLinkClick(event, () => goToPage(${page}))`;
  return `<a class="${cls}" href="${href}"${ariaCurrent}${ariaDisabled}${titleAttr} onclick="${click}">${label}</a>`;
}

function updatePaginationUI() {
  const wrap = document.getElementById("footer-pagination-wrap");
  if (!wrap) return;
  const atStart = currentPageNum <= 1;
  const atEnd = currentPageNum >= totalPages;
  const win = getPaginationWindow(currentPageNum, totalPages);

  const firstSvg = `<svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>`;
  const prevSvg = `<svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>`;
  const nextSvg = `<svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>`;
  const lastSvg = `<svg aria-hidden="true" style="width: 14px; height: 14px;" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg>`;

  const numberedHtml = win.map(item => {
    if (item === "...") return `<span class="page-ellipsis" aria-hidden="true">…</span>`;
    return buildPageNavLink(String(item), item, { active: item === currentPageNum });
  }).join("");

  wrap.innerHTML = `
    ${buildPageNavLink(firstSvg, 1, { className: "btn btn-secondary btn-icon", disabled: atStart, title: "First Page" })}
    ${buildPageNavLink(`${prevSvg} Prev`, Math.max(1, currentPageNum - 1), { className: "btn btn-secondary", disabled: atStart, title: "Previous Page" })}
    <div class="page-links-group">${numberedHtml}</div>
    <div class="page-indicator">
      <input type="number" id="page-input" class="page-num-input" min="1" max="${totalPages}" value="${currentPageNum}" aria-label="Jump to page" onkeydown="if(event.key==='Enter') goToPage(parseInt(this.value, 10))" onblur="handlePageInputBlur(this.value)">
      <span>/ <strong id="page-total-text">${totalPages}</strong></span>
    </div>
    ${buildPageNavLink(`Next ${nextSvg}`, Math.min(totalPages, currentPageNum + 1), { className: "btn btn-secondary", disabled: atEnd, title: "Next Page" })}
    ${buildPageNavLink(lastSvg, totalPages, { className: "btn btn-secondary btn-icon", disabled: atEnd, title: "Last Page" })}
  `;
}

function renderMangaCards(items) {
  if (!mangaGrid) mangaGrid = document.getElementById("manga-grid");
  if (!mangaGrid) return;
  mangaGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();
  items.forEach(item => {
    if (typeof createMangaCardElement === "function") fragment.appendChild(createMangaCardElement(item));
  });
  mangaGrid.appendChild(fragment);
}
