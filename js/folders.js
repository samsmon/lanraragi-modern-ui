// =========================================================================
// Folder Menu: static categories mirroring the server's content folders
// =========================================================================
const FOLDER_NAMES = ["Official", "English Fan TL", "Japanese"];
let currentFolder = new URLSearchParams(window.location.search).get("folder") || "";
let folderList = [];

function folderButton(folder, className, countClass) {
  const isActive = folder.id === currentFolder;
  const active = isActive ? " active" : "";
  const ariaCurrent = isActive ? ' aria-current="page"' : "";
  const href = escapeHtml(typeof buildAppUrl === "function"
    ? buildAppUrl({ view: "library", page: 1, folder: folder.id || null })
    : (folder.id ? `?folder=${encodeURIComponent(folder.id)}` : "?page=1"));
  const count = folder.count === null ? "" : `<span class="${countClass}">${folder.count}</span>`;
  return `<a class="${className}${active}" href="${href}" data-folder="${escapeHtml(folder.id)}"${ariaCurrent}>` +
    `<span>${escapeHtml(folder.name)}</span>${count}</a>`;
}

function renderFolderMenus() {
  const sidebar = document.getElementById("sidebar-folders");
  const chips = document.getElementById("folder-chips");
  const items = folderList.length ? [{ id: "", name: "All", count: null }, ...folderList] : [];
  if (sidebar) {
    sidebar.hidden = !items.length;
    sidebar.innerHTML = `<div class="sidebar-section-title">Folders</div>` +
      items.map(f => folderButton(f, "sidebar-folder-item", "sidebar-badge")).join("");
  }
  if (chips) chips.innerHTML = items.map(f => folderButton(f, "badge", "folder-chip-count")).join("");
}

async function loadFolders() {
  try {
    const res = await fetch(API.CATEGORIES);
    if (!res.ok) return;
    const categories = await res.json();
    folderList = FOLDER_NAMES
      .map(name => categories.find(c => c.name === name))
      .filter(c => c && c.archives.length)
      .map(c => ({ id: c.id, name: c.name, count: c.archives.length }));
    renderFolderMenus();
  } catch (err) {
    console.debug("Folder menu unavailable:", err);
  }
}

function selectFolder(folderId) {
  currentFolder = folderId || "";
  renderFolderMenus();
  if (typeof switchMainView === "function") switchMainView("library", { pushHistory: false });
  if (typeof goToPage === "function") goToPage(1);
}

document.addEventListener("click", (e) => {
  const link = e.target.closest("[data-folder]");
  if (!link) return;
  if (typeof handleSpaLinkClick === "function") {
    handleSpaLinkClick(e, () => selectFolder(link.dataset.folder));
  } else {
    e.preventDefault();
    selectFolder(link.dataset.folder);
  }
});

window.addEventListener("DOMContentLoaded", loadFolders);
