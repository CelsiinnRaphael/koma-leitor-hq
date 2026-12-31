const DB_NAME = 'koma_hq_library_v1';
const DB_VERSION = 1;
const STORE_COMICS = 'comics';
const PREFS_KEY = 'koma_reader_prefs_v1';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_COMICS)) {
        db.createObjectStore(STORE_COMICS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listComics() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COMICS, 'readonly');
    const store = tx.objectStore(STORE_COMICS);
    const req = store.getAll();
    req.onsuccess = () => {
      // Return lightweight metadata (omit heavy ArrayBuffer from shelf list)
      const items = (req.result || []).map(({ data, ...meta }) => meta);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getComic(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COMICS, 'readonly');
    const req = tx.objectStore(STORE_COMICS).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveComic(comic) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COMICS, 'readwrite');
    tx.objectStore(STORE_COMICS).put(comic);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function updateComicProgress(id, currentPage) {
  const comic = await getComic(id);
  if (!comic) return;
  comic.currentPage = currentPage;
  comic.lastReadAt = Date.now();
  await saveComic(comic);
}

export async function deleteComic(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_COMICS, 'readwrite');
    tx.objectStore(STORE_COMICS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadPrefs() {
  const defaults = {
    mode: 'single',      // 'single' | 'double' | 'vertical'
    direction: 'ltr',    // 'ltr' | 'rtl'
    fit: 'height',       // 'height' | 'width'
    zoom: 1,
    theme: 'dark',       // 'dark' | 'sepia' | 'light'
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

export function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
