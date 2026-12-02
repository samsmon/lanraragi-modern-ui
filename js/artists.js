// =========================================================================
// Dedicated Group-by-Artists Page (#view-artists)
// =========================================================================
let artistsFilterQuery = "";

async function loadArtistsView() {
  if (typeof rawTaxonomyStats !== "undefined" && rawTaxonomyStats.length > 0) {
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
    renderArtistsView(Array.isArray(data) ? data : []);
  } catch (err) {
    if (listEl) {
      listEl.innerHTML = `<div style="color: var(--muted); padding: 20px;">Failed to load artists.</div>`;
    }
  }
}

function filterArtistsView(query) {
  artistsFilterQuery = String(query || "").toLowerCase().trim();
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

function renderArtistsView(fallbackStats = null) {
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
    if (jumpBar) jumpBar.innerHTML = "";
    artists.sort((a, b) => (b.weight || 0) - (a.weight || 0) || a.text.localeCompare(b.text));
    listEl.innerHTML = `<div class="taxonomy-grid">${artists.map(buildArtistPillHtml).join("")}</div>`;
    return;
  }

  artists.sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: "base" }));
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
