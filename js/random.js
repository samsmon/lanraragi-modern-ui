// =========================================================================
// 6 Random Recommendations View & Session Caching
// =========================================================================
const RANDOM_CACHE_KEY = "lrr_random_cache";
let randomCacheMem = null;

function getRandomFilterSignature() {
  return JSON.stringify({
    q: typeof currentSearch !== "undefined" ? currentSearch : "",
    lang: typeof currentLanguage !== "undefined" ? currentLanguage : "",
    folder: typeof currentFolder !== "undefined" ? currentFolder : "",
    read: typeof currentReadFilter !== "undefined" ? currentReadFilter : ""
  });
}

function readRandomCache(signature) {
  if (randomCacheMem && randomCacheMem.signature === signature && Array.isArray(randomCacheMem.items)) {
    return randomCacheMem.items;
  }
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(RANDOM_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.signature === signature && Array.isArray(parsed.items)) {
      randomCacheMem = parsed;
      return parsed.items;
    }
  } catch (e) {}
  return null;
}

function writeRandomCache(signature, items) {
  randomCacheMem = { signature, items };
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(RANDOM_CACHE_KEY, JSON.stringify(randomCacheMem));
  } catch (e) {}
}

function dedupeArchiveList(items, limit = 6) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || !item.arcid || seen.has(item.arcid)) continue;
    seen.add(item.arcid);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function sampleUniqueOffsets(total, count) {
  const max = Math.min(count, total);
  const picked = new Set();
  let guard = 0;
  while (picked.size < max && guard < max * 10) {
    picked.add(Math.floor(Math.random() * total));
    guard++;
  }
  for (let i = 0; picked.size < max && i < total; i++) picked.add(i);
  return Array.from(picked);
}

async function fetchRandomByOffsets(count = 6) {
  const probeUrl = buildSearchUrl(0, 1);
  const probeRes = await fetch(probeUrl);
  if (!probeRes.ok) return [];
  const probeData = await probeRes.json();
  const total = probeData.recordsFiltered ?? probeData.recordsTotal ?? 0;
  if (total <= 0) return [];

  const offsets = sampleUniqueOffsets(total, count);
  const results = await Promise.all(
    offsets.map(async (offset) => {
      try {
        const res = await fetch(buildSearchUrl(offset, 1));
        if (!res.ok) return null;
        const data = await res.json();
        return data.data?.[0] || null;
      } catch (e) {
        return null;
      }
    })
  );
  return dedupeArchiveList(results, count);
}

function buildRandomEndpointUrl(count = 6) {
  const parts = [];
  if (typeof currentSearch !== "undefined" && currentSearch) parts.push(currentSearch);
  if (typeof currentLanguage !== "undefined" && currentLanguage && !(currentSearch || "").toLowerCase().includes("language:")) {
    parts.push(currentLanguage);
  }
  const filter = normalizeQuery(parts.join(", "));
  let url = `${API.SEARCH_RANDOM}?count=${count}`;
  if (filter) url += `&filter=${encodeURIComponent(filter)}`;
  if (typeof currentFolder !== "undefined" && currentFolder) url += `&category=${encodeURIComponent(currentFolder)}`;
  return url;
}

function renderRandomRecommendations(items) {
  const grid = document.getElementById("random-grid");
  const statusEl = document.getElementById("random-status-text");
  if (statusEl) statusEl.innerText = `${items.length} random ${items.length === 1 ? "pick" : "picks"}`;
  if (typeof currentArchiveList !== "undefined" && document.getElementById("view-random")?.classList.contains("active")) {
    currentArchiveList = items;
  }
  if (!grid) return;
  grid.innerHTML = "";
  if (items.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 60px 20px; color: var(--muted);">No random archives matched the current filters.</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  items.forEach(item => frag.appendChild(createMangaCardElement(item)));
  grid.appendChild(frag);
}

async function loadRandomRecommendations(forceReroll = false) {
  const signature = getRandomFilterSignature();
  if (!forceReroll) {
    const cached = readRandomCache(signature);
    if (cached && cached.length > 0) {
      renderRandomRecommendations(cached);
      return cached;
    }
  }

  const grid = document.getElementById("random-grid");
  if (grid) grid.innerHTML = `<div style="grid-column: 1/-1; display: flex; justify-content: center; padding: 48px;"><div class="spinner"></div></div>`;

  let picks = [];
  const readActive = typeof currentReadFilter !== "undefined" && Boolean(currentReadFilter);
  try {
    if (!readActive) {
      const res = await fetch(buildRandomEndpointUrl(6));
      if (res.ok) {
        const data = await res.json();
        picks = dedupeArchiveList(data.data || [], 6);
      }
      if (picks.length === 0) {
        picks = await fetchRandomByOffsets(6);
      }
    } else {
      picks = await fetchRandomByOffsets(6);
    }
  } catch (err) {
    console.error("Error loading random recommendations:", err);
  }

  writeRandomCache(signature, picks);
  renderRandomRecommendations(picks);
  return picks;
}

function triggerRandom() {
  if (typeof switchMainView === "function") switchMainView("random");
  else loadRandomRecommendations(false);
}
