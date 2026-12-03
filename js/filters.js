// =========================================================================
// Shared search query, read-status filter and mobile filter panel
// =========================================================================
const READ_FILTERS = { new: "Unread", continue: "Continue" };
const initFilterParams = new URLSearchParams(window.location.search);
const readParam = initFilterParams.get("read");
let currentReadFilter = READ_FILTERS[readParam] ? readParam : "";

// One query builder so the grid and Random always agree on the active filters.
function buildSearchUrl(start, limit = PAGE_SIZE) {
  const parts = [];
  if (currentSearch) parts.push(currentSearch);
  if (currentLanguage && !currentSearch.toLowerCase().includes("language:")) parts.push(currentLanguage);
  const filter = normalizeQuery(parts.join(", "));

  const resume = currentReadFilter === "continue";
  const sortBy = resume ? "lastread" : (currentSortBy === "smart_title" ? "title" : currentSortBy);
  const order = resume ? "desc" : currentSortOrder;
  let url = `${API.SEARCH}?start=${start}&length=${limit}&sortby=${sortBy}&order=${order}`;
  if (filter) url += `&filter=${encodeURIComponent(filter)}`;
  if (currentFolder) url += `&category=${encodeURIComponent(currentFolder)}`;
  if (currentReadFilter === "new") url += "&newonly=true";
  if (resume) url += "&hidecompleted=true";
  return url;
}

function syncLanguageChips() {
  const chipMap = [
    { id: "filter-chip-all", lang: "" },
    { id: "filter-chip-en", lang: "language:en" },
    { id: "filter-chip-ja", lang: "language:ja" }
  ];
  chipMap.forEach(({ id, lang }) => {
    const el = document.getElementById(id);
    if (!el) return;
    const isActive = (currentLanguage || "") === lang;
    el.classList.toggle("active", isActive);
    if (isActive) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
    if (el.tagName === "A" && typeof buildAppUrl === "function") {
      el.href = buildAppUrl({ view: "library", page: 1, lang: lang || null });
    }
  });
}

function syncReadControls() {
  const select = document.getElementById("read-filter-select");
  if (select) select.value = currentReadFilter;
  const sort = document.getElementById("sort-select");
  if (sort) sort.disabled = currentReadFilter === "continue";
}

function updateFilterToggle() {
  const sortChanged = currentSortBy !== "smart_title" || currentSortOrder !== "asc";
  const active = Boolean(currentLanguage || currentReadFilter || sortChanged);
  document.getElementById("filter-toggle-btn")?.classList.toggle("has-filter", active);
}

function applyReadFilter(value) {
  currentReadFilter = value;
  syncReadControls();
  updateFilterBadge();
  goToPage(1);
}

function toggleFilterPanel() {
  const open = document.getElementById("app-footer")?.classList.toggle("filters-open");
  document.getElementById("filter-toggle-btn")?.setAttribute("aria-expanded", String(Boolean(open)));
}

window.addEventListener("DOMContentLoaded", () => {
  syncLanguageChips();
  syncReadControls();
  updateFilterBadge();
});
