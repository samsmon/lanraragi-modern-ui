// =========================================================================
// Shared search query, read-status filter and mobile filter panel
// =========================================================================
const READ_FILTERS = { new: "Unread", continue: "Continue" };
const readParam = new URLSearchParams(window.location.search).get("read");
let currentReadFilter = READ_FILTERS[readParam] ? readParam : "";

// One query builder so the grid and Random always agree on the active filters.
function buildSearchUrl(start) {
  const parts = [];
  if (currentSearch) parts.push(currentSearch);
  if (currentLanguage && !currentSearch.toLowerCase().includes("language:")) parts.push(currentLanguage);
  const filter = normalizeQuery(parts.join(", "));

  const resume = currentReadFilter === "continue";
  const sortBy = resume ? "lastread" : currentSortBy;
  const order = resume ? "desc" : currentSortOrder;
  let url = `${API.SEARCH}?start=${start}&length=${PAGE_SIZE}&sortby=${sortBy}&order=${order}`;
  if (filter) url += `&filter=${encodeURIComponent(filter)}`;
  if (currentFolder) url += `&category=${encodeURIComponent(currentFolder)}`;
  if (currentReadFilter === "new") url += "&newonly=true";
  if (resume) url += "&hidecompleted=true";
  return url;
}

function syncReadControls() {
  const select = document.getElementById("read-filter-select");
  if (select) select.value = currentReadFilter;
  const sort = document.getElementById("sort-select");
  if (sort) sort.disabled = currentReadFilter === "continue";
}

function updateFilterToggle() {
  const sortChanged = currentSortBy !== "date_added" || currentSortOrder !== "desc";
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

window.addEventListener("popstate", () => {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("read") || "";
  if (params.has("id") || value === currentReadFilter) return;
  currentReadFilter = value;
  syncReadControls();
  updateFilterBadge();
  fetchArchives(parseInt(params.get("page"), 10) || 1);
});

window.addEventListener("DOMContentLoaded", () => {
  syncReadControls();
  updateFilterBadge();
});
