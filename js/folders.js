// =========================================================================
// Folder Menu: static categories mirroring the server's content folders
// =========================================================================
const FOLDER_NAMES = ["Official", "English Fan TL", "Japanese"];
let currentFolder = new URLSearchParams(window.location.search).get("folder") || "";
let folderList = [];

function folderButton(folder, className, countClass) {
  const active = folder.id === currentFolder ? " active" : "";
  const count = folder.count === null ? "" : `<span class="${countClass}">${folder.count}</span>`;
  return `<button class="${className}${active}" data-folder="${escapeHtml(folder.id)}">` +
    `<span>${escapeHtml(folder.name)}</span>${count}</button>`;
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
  currentFolder = folderId;
  renderFolderMenus();
  switchMainView("library");
  goToPage(1);
}

// Registered before desktop.js so currentPageNum is updated before its handler runs.
window.addEventListener("popstate", () => {
  const params = new URLSearchParams(window.location.search);
  const folderId = params.get("folder") || "";
  if (params.has("id") || folderId === currentFolder) return;
  currentFolder = folderId;
  renderFolderMenus();
  fetchArchives(parseInt(params.get("page"), 10) || 1);
});

document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-folder]");
  if (button) selectFolder(button.dataset.folder);
});

window.addEventListener("DOMContentLoaded", loadFolders);
