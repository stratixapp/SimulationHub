/* Uploaded e-Sanchit files live in IndexedDB; the saved state keeps only their fileId. */
function fileStoreRun(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('tcos_uploads', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('files', mode);
      const req = work(tx.objectStore('files'));
      tx.oncomplete = () => { db.close(); resolve(req && req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
function fileStorePut(id, dataUrl) { return fileStoreRun('readwrite', s => s.put(dataUrl, id)); }
function fileStoreGet(id) { return fileStoreRun('readonly', s => s.get(id)); }
function fileStoreClear(owner) {
  fileStoreRun('readwrite', s => s.delete(IDBKeyRange.bound(owner + '|', owner + '|\uffff'))).catch(e => console.error(e));
}
/* moves files that older versions saved inside the state; a file is removed from the state only after it is stored */
function fileStoreMigrate(state, owner) {
  let n = 0;
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (typeof o.fileDataUrl === 'string' && o.fileDataUrl) {
      const id = owner + '|' + Date.now() + '-' + (n++) + '-' + Math.random().toString(36).slice(2, 8);
      fileStorePut(id, o.fileDataUrl).then(() => { o.fileId = id; delete o.fileDataUrl; saveState(); }).catch(e => console.error('File move failed', e));
    }
    Object.values(o).forEach(walk);
  })(state);
}
