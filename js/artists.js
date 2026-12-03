// =========================================================================
// Dedicated Group-by-Artists Page (#view-artists: List & Random-Cover Cards)
// =========================================================================
const ARTISTS_MODE_KEY = "lrr_artists_view_mode";
const ARTISTS_PAGE_SIZE = 24;

let artistsFilterQuery = "";
let artistsViewMode = readArtistsViewMode();
let artistsCurrentPage = 1;
let artistWorksMap = new Map();
let artistPickedWork = new Map();
let artistWorksPromise = null;

function readArtistsViewMode() {
  try {
    return localStorage.getItem(ARTISTS_MODE_KEY) === "cards" ? "cards" : "list";
  } catch {
    return "list";
  }
}

function syncArtistsModeControls() {
  const listBtn = document.getElementById("artists-mode-list");
  const cardsBtn = document.getElementById("artists-mode-cards");
  const shuffleBtn = document.getElementById("btn-artists-shuffle");
  if (listBtn) listBtn.classList.toggle("active", artistsViewMode === "list");
  if (cardsBtn) cardsBtn.classList.toggle("active", artistsViewMode === "cards");
  if (shuffleBtn) shuffleBtn.hidden = artistsViewMode !== "cards";
}

function setArtistsViewMode(mode) {
  artistsViewMode = mode === "cards" ? "cards" : "list";
  artistsCurrentPage = 1;
  try {
    localStorage.setItem(ARTISTS_MODE_KEY, artistsViewMode);
  } catch (e) {
    console.warn("Failed to persist artists view mode:", e);
  }
  syncArtistsModeControls();
  if (artistsViewMode === "cards" && artistWorksMap.size === 0) {
    const listEl = document.getElementById("artists-list");
    if (listEl) listEl.innerHTML = `<div class="spinner"></div>`;
    ensureArtistWorksMap().then(() => renderArtistsView());
    return;
  }
  renderArtistsView();
}

function buildArtistWorksMap(archives) {
  const map = new Map();
  (archives || []).forEach((arc) => {
    if (!arc || !arc.arcid) return;
    const tags = String(arc.tags || "").split(",");
    tags.forEach((rawTag) => {
      const t = rawTag.trim();
      if (!t.toLowerCase().startsWith("artist:")) return;
      const name = t.slice(7).trim().toLowerCase();
      if (!name) return;
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(arc);
    });
  });
  return map;
}

async function ensureArtistWorksMap() {
  if (artistWorksMap.size > 0) return artistWorksMap;
  if (artistWorksPromise) return artistWorksPromise;
  artistWorksPromise = (async () => {
    try {
      const res = await fetch(API.ARCHIVES);
      if (!res.ok) return artistWorksMap;
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data?.data || []);
      artistWorksMap = buildArtistWorksMap(list);
    } catch (err) {
      console.warn("Failed to load artist works for cards:", err);
    }
    return artistWorksMap;
  })();
  try {
    return await artistWorksPromise;
  } finally {
    artistWorksPromise = null;
  }
}

function pickRandomArtistWork(artistName) {
  const key = String(artistName || "").trim().toLowerCase();
  if (artistPickedWork.has(key)) return artistPickedWork.get(key);
  const works = artistWorksMap.get(key);
  if (!works || works.length === 0) return null;
  const picked = works[Math.floor(Math.random() * works.length)];
  artistPickedWork.set(key, picked);
  return picked;
}

function shuffleArtistCovers() {
  artistPickedWork.clear();
  renderArtistsView();
}

function goToArtistsPage(pageNum) {
  artistsCurrentPage = Math.max(1, Number(pageNum) || 1);
  renderArtistsView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function loadArtistsView() {
  syncArtistsModeControls();
  if (typeof rawTaxonomyStats !== "undefined" && rawTaxonomyStats.length > 0) {
    if (artistsViewMode === "cards" && artistWorksMap.size === 0) {
      await ensureArtistWorksMap();
    }
    renderArtistsView();
    return;
  }
  const listEl = document.getElementById("artists-list");
  try {
    const res = await fetch(API.STATS);
    const data = await res.json();
    if (typeof rawTaxonomyStats !== "undefined") {
      rawTaxonomyStats = Array.isArray(data) ? data : [];
    }
    if (artistsViewMode === "cards" && artistWorksMap.size === 0) {
      await ensureArtistWorksMap();
    }
    renderArtistsView(Array.isArray(data) ? data : []);
  } catch (err) {
    if (listEl) {
      listEl.innerHTML = `<div style="color: var(--muted); padding: 20px;">Failed to load artists.</div>`;
    }
  }
}

function filterArtistsView(query) {
  artistsFilterQuery = String(query || "").toLowerCase().trim();
  artistsCurrentPage = 1;
  renderArtistsView();
}

function getArtistGroupKey(name) {
  const ch = String(name || "").trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(ch) ? ch : "#";
}

function scrollToArtistGroup(letter) {
  const el = document.getElementById(`artist-group-${letter}`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

function buildArtistPillHtml(item) {
  const queryTag = `artist:${item.text}$`;
  const weight = Number(item.weight) || 0;
  const href = escapeHtml(
    typeof buildAppUrl === "function"
      ? buildAppUrl({ view: "library", page: 1, q: queryTag })
      : `?q=${encodeURIComponent(queryTag)}`
  );
  return `
    <a class="tag-pill" href="${href}" onclick="return handleSpaLinkClick(event, () => selectTaxonomyTag('${escapeJs(queryTag)}'))">
      <span>${escapeHtml(item.text)}</span>
      <span class="count">${weight}</span>
    </a>
  `;
}

function buildArtistCardHtml(item) {
  const queryTag = `artist:${item.text}$`;
  const weight = Number(item.weight) || 0;
  const picked = pickRandomArtistWork(item.text);
  const href = escapeHtml(
    typeof buildAppUrl === "function"
      ? buildAppUrl({ view: "library", page: 1, q: queryTag })
      : `?q=${encodeURIComponent(queryTag)}`
  );
  const thumbHtml = picked?.arcid
    ? `<img class="card-thumb" src="${escapeHtml(API.archiveThumbnail(picked.arcid))}" loading="lazy" onload="this.closest('.card-thumb-wrap')?.classList.add('loaded')" onerror="this.classList.add('failed')" alt="${escapeHtml(item.text)}">`
    : "";
  const tags = String(picked?.tags || "").split(",").map((t) => t.trim());
  let lang = "";
  if (tags.includes("language:english") || tags.includes("language:en")) lang = "EN";
  else if (tags.includes("language:japanese") || tags.includes("language:ja")) lang = "JA";

  return `
    <div class="manga-card">
      <div class="card-thumb-wrap">
        <a class="card-cover-link" href="${href}" onclick="return handleSpaLinkClick(event, () => selectTaxonomyTag('${escapeJs(queryTag)}'))">
          ${thumbHtml}
        </a>
        ${lang ? `<span class="card-badge-top">${lang}</span>` : ""}
      </div>
      <div class="card-info">
        <a class="card-title" href="${href}" onclick="return handleSpaLinkClick(event, () => selectTaxonomyTag('${escapeJs(queryTag)}'))" title="${escapeHtml(item.text)}">${escapeHtml(item.text)}</a>
        <div class="card-meta">
          <span class="artist-badge" title="${escapeHtml(picked?.title || "")}">${escapeHtml(picked?.title || "Artist")}</span>
          <span>${weight} ${weight === 1 ? "work" : "works"}</span>
        </div>
      </div>
    </div>
  `;
}

function buildArtistsPaginationHtml(cur, total) {
  if (total <= 1) return "";
  const win = typeof getPaginationWindow === "function"
    ? getPaginationWindow(cur, total)
    : Array.from({ length: total }, (_, i) => i + 1);
  const prevBtn = `<button type="button" class="btn btn-secondary btn-icon" ${cur <= 1 ? "disabled" : ""} onclick="goToArtistsPage(${cur - 1})" aria-label="Previous page">&lsaquo;</button>`;
  const nextBtn = `<button type="button" class="btn btn-secondary btn-icon" ${cur >= total ? "disabled" : ""} onclick="goToArtistsPage(${cur + 1})" aria-label="Next page">&rsaquo;</button>`;
  const pagesHtml = win.map((p) => {
    if (p === "...") return `<span style="color: var(--muted); padding: 0 3px;">...</span>`;
    const active = p === cur ? ' aria-current="page"' : "";
    return `<button type="button" class="page-num-link"${active} onclick="goToArtistsPage(${p})">${p}</button>`;
  }).join("");
  return `<div class="artists-load-more-wrap" style="gap: 6px; flex-wrap: wrap;">${prevBtn}<div class="page-links-group">${pagesHtml}</div>${nextBtn}</div>`;
}

function renderArtistsCards(listEl, jumpBar, artists) {
  if (jumpBar) jumpBar.innerHTML = "";
  const totalPages = Math.max(1, Math.ceil(artists.length / ARTISTS_PAGE_SIZE));
  if (artistsCurrentPage > totalPages) artistsCurrentPage = totalPages;
  const start = (artistsCurrentPage - 1) * ARTISTS_PAGE_SIZE;
  const visible = artists.slice(start, start + ARTISTS_PAGE_SIZE);
  const denseClass = typeof isDense !== "undefined" && isDense ? "grid-dense" : "grid-comfortable";
  const paginationHtml = buildArtistsPaginationHtml(artistsCurrentPage, totalPages);
  listEl.innerHTML = `${paginationHtml}<div class="grid-container ${denseClass}">${visible.map(buildArtistCardHtml).join("")}</div>${paginationHtml}`;
}

function renderArtistsView(fallbackStats = null) {
  syncArtistsModeControls();
  const listEl = document.getElementById("artists-list");
  const jumpBar = document.getElementById("artists-jump-bar");
  const sortEl = document.getElementById("artists-sort-select");
  const countEl = document.getElementById("artists-count-badge");
  if (!listEl) return;

  const source = (typeof rawTaxonomyStats !== "undefined" && rawTaxonomyStats.length > 0)
    ? rawTaxonomyStats
    : (fallbackStats || []);

  let artists = source.filter((item) => item && item.namespace === "artist" && item.text);
  if (artistsFilterQuery) {
    artists = artists.filter((item) => item.text.toLowerCase().includes(artistsFilterQuery));
  }

  if (countEl) {
    countEl.textContent = `${artists.length} ${artists.length === 1 ? "artist" : "artists"}`;
  }

  if (artists.length === 0) {
    if (jumpBar) jumpBar.innerHTML = "";
    listEl.innerHTML = `<div style="color: var(--muted); padding: 30px; text-align: center;">No artists found.</div>`;
    return;
  }

  const sortMode = sortEl ? sortEl.value : "alpha";
  if (sortMode === "count") {
    artists.sort((a, b) => (b.weight || 0) - (a.weight || 0) || a.text.localeCompare(b.text));
  } else {
    artists.sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: "base" }));
  }

  if (artistsViewMode === "cards") {
    renderArtistsCards(listEl, jumpBar, artists);
    return;
  }

  if (sortMode === "count") {
    if (jumpBar) jumpBar.innerHTML = "";
    listEl.innerHTML = `<div class="taxonomy-grid">${artists.map(buildArtistPillHtml).join("")}</div>`;
    return;
  }

  const groups = new Map();
  artists.forEach((item) => {
    const key = getArtistGroupKey(item.text);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });

  const orderedKeys = [...groups.keys()].sort((a, b) => {
    if (a === "#") return 1;
    if (b === "#") return -1;
    return a.localeCompare(b);
  });

  if (jumpBar) {
    jumpBar.innerHTML = orderedKeys
      .map((k) => `<button type="button" class="badge artist-jump-btn" onclick="scrollToArtistGroup('${k}')">${k}</button>`)
      .join("");
  }

  listEl.innerHTML = orderedKeys
    .map((k) => {
      const items = groups.get(k);
      return `
        <section class="artist-group-section" id="artist-group-${k}">
          <div class="artist-group-header">
            <span class="artist-group-letter">${k}</span>
            <span class="artist-group-count">${items.length}</span>
          </div>
          <div class="taxonomy-grid">${items.map(buildArtistPillHtml).join("")}</div>
        </section>
      `;
    })
    .join("");
}
