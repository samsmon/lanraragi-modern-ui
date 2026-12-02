// =========================================================================
// Unified Saved Archives & Cross-Device Server Sync (LANraragi "Saved" Category)
// =========================================================================
var SavedArchives = {
  STORAGE_KEY: "lrr_saved_archives",
  SYNCED_IDS_KEY: "lrr_saved_synced_ids",
  CATEGORY_NAME: "Saved",
  _catId: null,
  _catPromise: null,
  _syncStatus: "idle",

  _request(url, options) {
    if (typeof authFetch === "function") return authFetch(url, options);
    return fetch(url, options);
  },

  _getSyncedIds() {
    try {
      const raw = localStorage.getItem(this.SYNCED_IDS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  },

  _setSyncedIds(ids) {
    try {
      const unique = [...new Set([...(ids || [])].map(String).filter(Boolean))].sort();
      localStorage.setItem(this.SYNCED_IDS_KEY, JSON.stringify(unique));
    } catch (e) {
      console.warn("Failed to persist synced IDs:", e);
    }
  },

  _setSyncStatus(status) {
    this._syncStatus = status;
    if (typeof syncSavedSyncStatus === "function") syncSavedSyncStatus();
  },

  getAll() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      console.warn("Failed to read saved archives:", e);
      return {};
    }
  },

  has(arcid) {
    if (!arcid) return false;
    return Boolean(this.getAll()[arcid]);
  },

  toggle(item) {
    if (!item || !item.arcid) return false;
    const all = this.getAll();
    let isSaved = false;
    if (all[item.arcid]) {
      delete all[item.arcid];
    } else {
      all[item.arcid] = {
        arcid: item.arcid,
        title: item.title || "Untitled Manga",
        tags: item.tags || "",
        pagecount: Number(item.pagecount) || 0,
        arcsize: Number(item.arcsize || item.size) || 0,
        addedAt: Date.now()
      };
      isSaved = true;
    }
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Failed to persist saved archives:", e);
    }
    if (typeof syncSavedUI === "function") syncSavedUI(item.arcid);
    this._syncItem(item.arcid, isSaved);
    return isSaved;
  },

  remove(arcid) {
    if (!arcid) return;
    const all = this.getAll();
    if (!all[arcid]) return;
    delete all[arcid];
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
    } catch (e) {
      console.warn("Failed to remove saved archive:", e);
    }
    if (typeof syncSavedUI === "function") syncSavedUI(arcid);
    this._syncItem(arcid, false);
  },

  async _fetchOrCreateCategory() {
    if (this._catPromise) return this._catPromise;
    this._catPromise = (async () => {
      const res = await this._request(API.CATEGORIES);
      if (res.status === 401 || res.status === 403) {
        this._setSyncStatus("auth-required");
        return null;
      }
      if (!res.ok) {
        this._setSyncStatus("error");
        return null;
      }
      const categories = await res.json();
      let cat = Array.isArray(categories) ? categories.find((c) => c.name === this.CATEGORY_NAME) : null;
      if (!cat) {
        const createRes = await this._request(API.categoryCreate(this.CATEGORY_NAME), { method: "PUT" });
        if (createRes.status === 401 || createRes.status === 403) {
          this._setSyncStatus("auth-required");
          return null;
        }
        if (!createRes.ok) {
          this._setSyncStatus("error");
          return null;
        }
        const created = await createRes.json();
        const catId = created?.category_id || created?.id;
        cat = catId ? { id: catId, name: this.CATEGORY_NAME, archives: [] } : null;
      }
      if (cat?.id) this._catId = cat.id;
      return cat;
    })();
    try {
      return await this._catPromise;
    } finally {
      this._catPromise = null;
    }
  },

  async _syncItem(arcid, isSaved) {
    if (!arcid || typeof fetch !== "function" || typeof API === "undefined") return;
    try {
      const catId = this._catId || (await this._fetchOrCreateCategory())?.id;
      if (!catId) return;
      const res = await this._request(API.categoryArchive(catId, arcid), { method: isSaved ? "PUT" : "DELETE" });
      if (res.status === 401 || res.status === 403) {
        this._setSyncStatus("auth-required");
        return;
      }
      if (!res.ok) {
        this._setSyncStatus("error");
        return;
      }
      const synced = new Set(this._getSyncedIds());
      if (isSaved) synced.add(String(arcid));
      else synced.delete(String(arcid));
      this._setSyncedIds([...synced]);
      this._setSyncStatus("synced");
    } catch (err) {
      console.debug("Saved archive sync failed:", err);
      this._setSyncStatus("error");
    }
  },

  async syncFromServer() {
    if (typeof fetch !== "function" || typeof API === "undefined") return;
    try {
      const cat = await this._fetchOrCreateCategory();
      if (!cat?.id) return;
      const localMap = this.getAll();
      const serverIds = (cat.archives || []).map(String);
      const { toFetchFromServer, toPushToServer, toDeleteFromServer, toRemoveFromLocal } =
        diffSavedSync(localMap, serverIds, this._getSyncedIds());

      let changed = false;
      toRemoveFromLocal.forEach((id) => {
        if (localMap[id]) {
          delete localMap[id];
          changed = true;
        }
      });

      let authFailed = false;
      let writeFailed = false;
      const finalServerSet = new Set(serverIds);

      if (toPushToServer.length || toDeleteFromServer.length) {
        await Promise.all([
          ...toPushToServer.map(async (id) => {
            try {
              const res = await this._request(API.categoryArchive(cat.id, id), { method: "PUT" });
              if (res.status === 401 || res.status === 403) authFailed = true;
              else if (!res.ok) writeFailed = true;
              else finalServerSet.add(id);
            } catch {
              writeFailed = true;
            }
          }),
          ...toDeleteFromServer.map(async (id) => {
            try {
              const res = await this._request(API.categoryArchive(cat.id, id), { method: "DELETE" });
              if (res.status === 401 || res.status === 403) authFailed = true;
              else if (!res.ok) writeFailed = true;
              else finalServerSet.delete(id);
            } catch {
              writeFailed = true;
            }
          })
        ]);
      }

      if (toFetchFromServer.length) {
        const fetched = await Promise.all(
          toFetchFromServer.map(async (id) => {
            try {
              const res = await this._request(API.archiveMetadata(id));
              return res.ok ? await res.json() : null;
            } catch {
              return null;
            }
          })
        );
        fetched.forEach((m) => {
          if (!m?.arcid) return;
          localMap[m.arcid] = {
            arcid: m.arcid,
            title: m.title || "Untitled Manga",
            tags: m.tags || "",
            pagecount: Number(m.pagecount) || 0,
            arcsize: Number(m.arcsize || m.size) || 0,
            addedAt: Date.now()
          };
          changed = true;
        });
      }

      if (changed) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(localMap));
        if (typeof syncSavedUI === "function") syncSavedUI();
      }

      if (authFailed) {
        this._setSyncStatus("auth-required");
      } else if (writeFailed) {
        this._setSyncStatus("error");
      } else {
        this._setSyncedIds([...finalServerSet]);
        this._setSyncStatus("synced");
      }
    } catch (err) {
      console.debug("Saved archives server sync unavailable:", err);
      this._setSyncStatus("error");
    }
  },

  clearAll() {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
      localStorage.removeItem(this.SYNCED_IDS_KEY);
    } catch (e) {
      console.warn("Failed to clear saved archives:", e);
    }
    if (typeof syncSavedUI === "function") syncSavedUI();
  },

  getList() {
    return Object.values(this.getAll()).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  },

  exportJson() {
    return JSON.stringify(this.getAll(), null, 2);
  },

  importJson(raw) {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const entries = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
      const all = this.getAll();
      let imported = 0;
      entries.forEach((entry) => {
        if (!entry || !entry.arcid) return;
        all[entry.arcid] = {
          arcid: String(entry.arcid),
          title: entry.title || all[entry.arcid]?.title || "Untitled Manga",
          tags: entry.tags || all[entry.arcid]?.tags || "",
          pagecount: Number(entry.pagecount) || all[entry.arcid]?.pagecount || 0,
          arcsize: Number(entry.arcsize || entry.size) || all[entry.arcid]?.arcsize || 0,
          addedAt: Number(entry.addedAt) || Date.now()
        };
        imported++;
      });
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
      if (typeof syncSavedUI === "function") syncSavedUI();
      if (imported > 0 && typeof this.syncFromServer === "function") {
        this.syncFromServer();
      }
      return imported;
    } catch (e) {
      console.warn("Failed to import saved archives JSON:", e);
      return 0;
    }
  }
};

function diffSavedSync(localMap, serverArchiveIds, lastSyncedIds = []) {
  const localIds = Object.keys(localMap || {});
  const localSet = new Set(localIds);
  const serverSet = new Set((serverArchiveIds || []).map(String));
  const syncedSet = new Set((lastSyncedIds || []).map(String));
  return {
    toFetchFromServer: [...serverSet].filter((id) => id && !localSet.has(id) && !syncedSet.has(id)),
    toDeleteFromServer: [...serverSet].filter((id) => id && !localSet.has(id) && syncedSet.has(id)),
    toPushToServer: localIds.filter((id) => id && !serverSet.has(id) && !syncedSet.has(id)),
    toRemoveFromLocal: localIds.filter((id) => id && !serverSet.has(id) && syncedSet.has(id))
  };
}

function syncSavedSyncStatus() {
  const badge = document.getElementById("saved-sync-status");
  const banner = document.getElementById("saved-sync-banner");
  const keyBtn = document.getElementById("btn-saved-sync-key");
  const status = SavedArchives._syncStatus;
  if (keyBtn && typeof getApiKey === "function") {
    keyBtn.textContent = getApiKey() ? "Sync Key ✓" : "Sync Key";
  }
  if (badge) {
    badge.className = "badge sync-status-badge";
    if (status === "synced") {
      badge.textContent = "Synced";
      badge.classList.add("synced");
      badge.hidden = false;
    } else if (status === "auth-required") {
      badge.textContent = "Sync Key Required";
      badge.classList.add("auth-required");
      badge.hidden = false;
    } else if (status === "error") {
      badge.textContent = "Sync Error";
      badge.classList.add("error");
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }
  if (banner) {
    banner.hidden = status !== "auth-required";
  }
}

function promptSavedSyncKey() {
  if (typeof prompt !== "function" || typeof setApiKey !== "function") return;
  const current = typeof getApiKey === "function" ? getApiKey() : "";
  const input = prompt(
    "Enter LANraragi API Key for cross-device Saved sync (leave empty to clear):",
    current
  );
  if (input === null) return;
  const saved = setApiKey(input);
  SavedArchives._catId = null;
  if (saved) {
    SavedArchives.syncFromServer();
  } else {
    SavedArchives._setSyncStatus("auth-required");
  }
}
