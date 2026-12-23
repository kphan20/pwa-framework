'use strict';
// String adapters share get/set/remove. Configured IndexedDB stores native records.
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

  indexedDB(name, config) {
    const {version = 1, stores, upgrade} = config ?? {stores: {entries: {}}};
    let connection;

    function open() {
      if (connection) return connection;
      connection = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(name, version);
        let failure;
        request.onupgradeneeded = event => {
          const db = request.result;
          const tx = request.transaction;
          try {
            for (const [key, {indexes = {}, ...options}] of Object.entries(stores)) {
              const store = db.objectStoreNames.contains(key)
                ? tx.objectStore(key) : db.createObjectStore(key, options);
              for (const [index, {keyPath = index, ...settings}] of Object.entries(indexes)) {
                if (!store.indexNames.contains(index)) store.createIndex(index, keyPath, settings);
              }
            }
            if (upgrade) synchronous(upgrade(db, tx, event.oldVersion, event.newVersion));
          } catch (error) {
            failure = error;
            tx.abort();
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); connection = null; };
          db.onclose = () => { connection = null; };
          resolve(db);
        };
        request.onerror = () => reject(failure || request.error);
      }).catch(error => { connection = null; throw error; });
      return connection;
    }

    // Awaiting unrelated work can let IndexedDB commit an incomplete transaction.
    function synchronous(value) {
      if (value && typeof value.then === 'function') {
        Promise.resolve(value).catch(() => {});
        throw new TypeError('Use synchronous callbacks and guard dependent IndexedDB requests.');
      }
      return value;
    }

    async function transaction(scope, mode, run) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(scope, mode);
        let result, failure;
        function abort(error) {
          failure = error;
          tx.abort();
        }
        function guard(callback) {
          return event => {
            try { synchronous(callback(event.target.result)); }
            catch (error) { abort(error); }
          };
        }
        tx.onabort = () => reject(failure || tx.error || new Error('Transaction aborted'));
        tx.oncomplete = () => resolve(result);
        try {
          const request = synchronous(run(key => tx.objectStore(key), guard));
          if (request instanceof IDBRequest) {
            request.addEventListener('success', () => { result = request.result ?? null; });
          }
        } catch (error) { abort(error); }
      });
    }

    const get = (store, key) => transaction(store, 'readonly', table => table(store).get(key));
    const put = (store, value, ...key) => transaction(store, 'readwrite', table => table(store).put(value, ...key));
    const remove = (store, key) => transaction(store, 'readwrite', table => table(store).delete(key));
    if (!config) return {
      get: key => get('entries', key),
      set: (key, value) => put('entries', value, key),
      remove: key => remove('entries', key)
    };
    return {
      get, put, delete: remove, transaction,
      getAll: (store, ...args) => transaction(store, 'readonly', table => table(store).getAll(...args))
    };
  }
};
