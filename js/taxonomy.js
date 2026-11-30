// =========================================================================
// Dedicated Taxonomy / Browse Page Logic
// =========================================================================
let rawTaxonomyStats = [];
let currentTaxonomyNamespace = "artist";
let taxonomyFilterQuery = "";

async function loadTaxonomyStats() {
  if (rawTaxonomyStats.length > 0) {
    renderTaxonomy();
    return;
  }
  try {
    const res = await fetch(API.STATS);
    const data = await res.json();
    rawTaxonomyStats = Array.isArray(data) ? data : [];
    renderTaxonomy();
  } catch (err) {
    const taxGrid = document.getElementById("taxonomy-grid");
    if (taxGrid) {
      taxGrid.innerHTML = `<div style="color: var(--muted); padding: 20px;">Failed to load tags taxonomy.</div>`;
    }
  }
}

function switchTaxonomyNamespace(ns, btnEl) {
  document.querySelectorAll(".taxonomy-tabs .badge").forEach(b => b.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  currentTaxonomyNamespace = ns;
  const taxInput = document.getElementById("taxonomy-search-input");
  if (taxInput) taxInput.value = "";
  taxonomyFilterQuery = "";
  renderTaxonomy();
}

function filterTaxonomyList(query) {
  taxonomyFilterQuery = query.toLowerCase().trim();
  renderTaxonomy();
}

function renderTaxonomy() {
  const container = document.getElementById("taxonomy-grid");
  const sortSelect = document.getElementById("taxonomy-sort-select");
  if (!container || !sortSelect) return;
  const sortType = sortSelect.value;

  // Filter by current namespace (excluding date_added and source URLs)
  let filtered = rawTaxonomyStats.filter(item => {
    const ns = item.namespace || "";
    if (ns === "date_added" || ns === "source") return false;
    return ns === currentTaxonomyNamespace;
  });

  // Filter by user input
  if (taxonomyFilterQuery) {
    filtered = filtered.filter(item => (item.text || "").toLowerCase().includes(taxonomyFilterQuery));
  }

  // Sort
  if (sortType === "count") {
    filtered.sort((a, b) => (b.weight || 0) - (a.weight || 0));
  } else {
    filtered.sort((a, b) => (a.text || "").localeCompare(b.text || ""));
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div style="color: var(--muted); padding: 30px; width: 100%; text-align: center;">No items found.</div>`;
    return;
  }

  // Limit to 400 for snappy DOM rendering
  const displayItems = filtered.slice(0, 400);
  container.innerHTML = displayItems.map(item => {
    const fullTag = item.namespace ? `${item.namespace}:${item.text}` : item.text;
    const queryTag = (item.namespace === "artist" || item.namespace === "group") ? `${item.namespace}:${item.text}$` : fullTag;
    const weight = Number(item.weight) || 0;
    const tagHref = escapeHtml(typeof buildAppUrl === "function" ? buildAppUrl({ view: "library", page: 1, q: queryTag }) : `?q=${encodeURIComponent(queryTag)}`);
    return `
      <a class="tag-pill" href="${tagHref}" onclick="return handleSpaLinkClick(event, () => selectTaxonomyTag('${escapeJs(queryTag)}'))">
        <span>${escapeHtml(item.text)}</span>
        <span class="count">${weight}</span>
      </a>
    `;
  }).join("");
}

function selectTaxonomyTag(tagQuery) {
  const sInput = document.getElementById("search-input");
  const cBtn = document.getElementById("clear-search-btn");
  if (sInput) sInput.value = tagQuery;
  if (cBtn) cBtn.classList.toggle("visible", true);
  if (typeof switchMainView === "function") switchMainView("library", { pushHistory: false });
  if (typeof executeSearch === "function") executeSearch(tagQuery);
}
