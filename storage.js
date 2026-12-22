'use strict';
// Adapters store strings. The application owns serialization and schema changes.
PWA.storage = {
  local() {
    return {
      async get(key) { return localStorage.getItem(key); },
      async set(key, value) { localStorage.setItem(key, value); },
      async remove(key) { localStorage.removeItem(key); },
      subscribe(key, changed) {
        const listener = event => {
          if (event.storageArea === localStorage && (event.key === key || event.key === null)) changed();
        };
        window.addEventListener('storage', listener);
        return () => window.removeEventListener('storage', listener);
      }
    };
  },

  memory() {
    const values = new Map();
    return {
      async get(key) { return values.get(key) ?? null; },
      async set(key, value) { values.set(key, value); },
      async remove(key) { values.delete(key); }
    };
  },

  indexedDB(name) {
    let connection;
    function open() {
      if (!connection) connection = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('entries');
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); connection = null; };
          resolve(db);
        };
        request.onerror = () => { connection = null; reject(request.error); };
      });
      return connection;
    }
    async function transact(mode, operation) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('entries', mode);
        const request = operation(tx.objectStore('entries'));
        tx.oncomplete = () => resolve(request.result ?? null);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      });
    }
    return {
      get: key => transact('readonly', store => store.get(key)),
      set: (key, value) => transact('readwrite', store => store.put(value, key)),
      remove: key => transact('readwrite', store => store.delete(key))
    };
  }
};
