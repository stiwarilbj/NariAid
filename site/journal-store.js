/* Browser database with migration from the original localStorage journal. */
(() => {
  'use strict';
  const legacyKey = 'nariaid-pages-private-v1';
  const databaseName = 'nariaid-journal-v1';
  let connection;
  function openDatabase() {
    if (connection) return connection;
    connection = new Promise(resolve => {
      if (!window.indexedDB) { resolve(null); return; }
      let request;
      let finished = false;
      const finish = db => {
        if (finished) { db?.close(); return; }
        finished = true; clearTimeout(timer); resolve(db);
      };
      const timer = setTimeout(() => finish(null), 4000);
      try {
        request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('journal');
        request.onsuccess = () => finish(request.result);
        request.onerror = () => finish(null);
        request.onblocked = () => finish(null);
      } catch (_) { finish(null); }
    });
    return connection;
  }
  function transact(db, mode, action) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('journal', mode);
      let result;
      const request = action(transaction.objectStore('journal'));
      request.onsuccess = () => { result = request.result; };
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || Error('Browser database failed.'));
      transaction.onabort = () => reject(transaction.error || Error('Browser database was interrupted.'));
    });
  }
  async function read() {
    const db = await openDatabase();
    let legacy;
    try { legacy = localStorage.getItem(legacyKey); } catch (error) { if (!db) throw error; }
    if (!db) return legacy ? JSON.parse(legacy) : null;
    if (legacy) {
      const value = JSON.parse(legacy);
      await transact(db, 'readwrite', store => store.put(value, 'current'));
      try { localStorage.removeItem(legacyKey); } catch (_) {}
      return value;
    }
    return (await transact(db, 'readonly', store => store.get('current'))) || null;
  }
  async function write(value) {
    const snapshot = JSON.parse(JSON.stringify(value));
    const db = await openDatabase();
    if (!db) { localStorage.setItem(legacyKey, JSON.stringify(snapshot)); return; }
    await transact(db, 'readwrite', store => store.put(snapshot, 'current'));
    try { localStorage.removeItem(legacyKey); } catch (_) {}
  }
  async function clear() {
    const db = await openDatabase();
    if (db) await transact(db, 'readwrite', store => store.delete('current'));
    try { localStorage.removeItem(legacyKey); } catch (error) { if (!db) throw error; }
  }
  window.NariAidStore = { read, write, clear };
})();
