// =========================================================================
// LANraragi API Endpoints & Request Helpers
// =========================================================================
const API = {
  SEARCH: "/api/search",
  SEARCH_RANDOM: "/api/search/random",
  ARCHIVES: "/api/archives",
  STATS: "/api/database/stats",
  CATEGORIES: "/api/categories",
  categoryCreate: (name) => `/api/categories?name=${encodeURIComponent(name)}`,
  categoryArchive: (catId, arcid) => `/api/categories/${encodeURIComponent(catId)}/${encodeURIComponent(arcid)}`,
  archiveMetadata: (arcid) => `/api/archives/${encodeURIComponent(arcid)}/metadata`,
  archiveThumbnail: (arcid) => `/api/archives/${encodeURIComponent(arcid)}/thumbnail`,
  archiveFiles: (arcid) => `/api/archives/${encodeURIComponent(arcid)}/files`,
  archivePage: (arcid, page) => `/api/archives/${encodeURIComponent(arcid)}/page?page=${page}`,
  archiveProgress: (arcid, page) => `/api/archives/${encodeURIComponent(arcid)}/progress/${page}`,
  archiveDownload: (arcid) => `/api/archives/${encodeURIComponent(arcid)}/download`,
  archiveIsNew: (arcid) => `/api/archives/${encodeURIComponent(arcid)}/isnew`,
  archiveDelete: (arcid) => `/api/archives/${encodeURIComponent(arcid)}`
};

const API_KEY_STORAGE_KEY = "lrr_api_key";

function getApiKey() {
  try {
    return (localStorage.getItem(API_KEY_STORAGE_KEY) || "").trim();
  } catch {
    return "";
  }
}

function setApiKey(key) {
  const cleaned = typeof key === "string" ? key.trim() : "";
  try {
    if (cleaned) localStorage.setItem(API_KEY_STORAGE_KEY, cleaned);
    else localStorage.removeItem(API_KEY_STORAGE_KEY);
  } catch (e) {
    console.warn("Failed to persist API key:", e);
  }
  return cleaned;
}

function encodeBase64Utf8(str) {
  if (typeof TextEncoder !== "undefined" && typeof btoa === "function") {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64");
  }
  return btoa(str);
}

function getAuthHeaders() {
  const key = getApiKey();
  if (!key) return {};
  return { Authorization: `Bearer ${encodeBase64Utf8(key)}` };
}

function authFetch(url, options = {}) {
  const headers = { ...getAuthHeaders(), ...(options.headers || {}) };
  return fetch(url, { ...options, headers });
}

// Normalize search query for LANraragi
function normalizeQuery(q) {
  if (!q) return "";
  let s = q.trim();
  // Map full names to LANraragi database tag codes
  s = s.replace(/\blanguage:english\b/gi, "language:en");
  s = s.replace(/\blanguage:japanese\b/gi, "language:ja");
  s = s.replace(/\blanguage:chinese\b/gi, "language:zh");
  // Strip parenthetical aliases on namespaced tags (e.g. artist:inu (犬) -> artist:inu)
  s = s.replace(/((?:language|artist|group|character|parody|series|publisher|source):[^,]+?)\s*\([^)]*\)/gi, "$1");
  // Auto-insert comma between namespace tokens if separated only by space (e.g. artist:alp language:en)
  s = s.replace(/([^\s,])\s+((?:language|artist|group|character|parody|series|publisher|source):)/gi, "$1, $2");
  return s;
}

// Utility Helpers
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Safe for interpolation inside single-quoted JS string literals within double-quoted HTML onclick="..." attributes
function escapeJs(str) {
  if (str === null || str === undefined) return "";
  const jsEscaped = String(str)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n");
  return escapeHtml(jsEscaped);
}

function escapeSelector(str) {
  if (!str) return "";
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(String(str));
  }
  return String(str).replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1");
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatRelativeTime(ts) {
  if (!ts) return "";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}
