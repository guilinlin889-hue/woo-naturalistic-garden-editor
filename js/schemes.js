/**
 * Local scheme archive — save / load planting schemes in localStorage
 */
const SchemeStore = (() => {
  const KEY = "woo_schemes_v1";
  const DRAFT_KEY = "woo_scheme_draft_v1";

  function blank() {
    return { version: 1, updatedAt: new Date().toISOString(), schemes: [] };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      const data = JSON.parse(raw);
      return {
        version: 1,
        updatedAt: data.updatedAt || new Date().toISOString(),
        schemes: Array.isArray(data.schemes) ? data.schemes : []
      };
    } catch {
      return blank();
    }
  }

  function saveAll(data) {
    data.updatedAt = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(data));
    return data;
  }

  function uid() {
    return "sch_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  }

  function list() {
    return load().schemes.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  function get(id) {
    return load().schemes.find((s) => s.id === id) || null;
  }

  function upsert(entry) {
    const data = load();
    const id = entry.id || uid();
    const row = {
      id,
      title: entry.title || "未命名方案",
      updatedAt: new Date().toISOString(),
      createdAt: entry.createdAt || new Date().toISOString(),
      snapshot: entry.snapshot
    };
    const idx = data.schemes.findIndex((s) => s.id === id);
    if (idx >= 0) data.schemes[idx] = { ...data.schemes[idx], ...row };
    else data.schemes.unshift(row);
    saveAll(data);
    return row;
  }

  function remove(id) {
    const data = load();
    data.schemes = data.schemes.filter((s) => s.id !== id);
    saveAll(data);
    return data;
  }

  function saveDraft(snapshot) {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      savedAt: new Date().toISOString(),
      snapshot
    }));
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearDraft() {
    localStorage.removeItem(DRAFT_KEY);
  }

  return { KEY, DRAFT_KEY, list, get, upsert, remove, saveDraft, loadDraft, clearDraft, uid };
})();
