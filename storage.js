'use strict';
PWA.storage = (() => {
  // Keep request callbacks synchronous so dependent work stays in the transaction.
  function synchronous(value) {
    if (value && typeof value.then === 'function') {
      Promise.resolve(value).catch(() => {});
      throw new TypeError('Storage transaction callbacks must be synchronous.');
    }
    return value;
  }

  function structured(transaction, capabilities) {
    const run = (store, mode, method, args) =>
      transaction(store, mode, tx => tx[method](store, ...args));
    return {
      capabilities: Object.freeze(capabilities),
      transaction,
      get: (store, key) => run(store, 'readonly', 'get', [key]),
      getAll: (store, ...args) => run(store, 'readonly', 'getAll', args),
      getAllByIndex: (store, index, key) => run(store, 'readonly', 'getAllByIndex', [index, key]),
      put: (store, value, ...key) => run(store, 'readwrite', 'put', [value, ...key]),
      delete: (store, key) => run(store, 'readwrite', 'delete', [key]),
      clear: store => run(store, 'readwrite', 'clear', [])
    };
  }

  function operations(request) {
    return {
      get: (store, key, done) => request(store, 'get', [key], done),
      getAll(store, ...args) {
        const done = typeof args.at(-1) === 'function' ? args.pop() : undefined;
        return request(store, 'getAll', args, done);
      },
      getAllByIndex: (store, index, key, done) => request(store, 'getAllByIndex', [index, key], done),
      put: (store, value, ...key) => request(store, 'put', [value, ...key]),
      delete: (store, key) => request(store, 'delete', [key]),
      clear: store => request(store, 'clear', [])
    };
  }

  function local(name, config) {
    if (config) return documentDatabase(name, config, true);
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
  }

  function memory(name, config) {
    if (config) return documentDatabase(name, config, false);
    const values = new Map();
    return {
      async get(key) { return values.get(key) ?? null; },
      async set(key, value) { values.set(key, value); },
      async remove(key) { values.delete(key); }
    };
  }

  function indexedDB(name, config) {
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

    async function nativeTransaction(scope, mode, run) {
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
          // The callable form and guard preserve the original native API.
          const table = key => tx.objectStore(key);
          Object.assign(table, operations((store, method, args, done) => {
            const target = table(store);
            const req = method === 'getAllByIndex'
              ? target.index(args[0]).getAll(args[1]) : target[method](...args);
            if (done) req.onsuccess = guard(value => done(value ?? null));
            return req;
          }));
          const request = synchronous(run(table, guard));
          if (request instanceof IDBRequest) {
            request.addEventListener('success', () => { result = request.result ?? null; });
          }
        } catch (error) { abort(error); }
      });
    }

    const api = structured(nativeTransaction, {
      persistent: true, nativeIndexes: true, nativeTransactions: true, crossTabWrites: true
    });
    if (config) return api;
    return {
      get: key => api.get('entries', key),
      set: (key, value) => api.put('entries', value, key),
      remove: key => api.delete('entries', key)
    };
  }

  const validKey = key => typeof key === 'string' || Number.isFinite(key);
  function requiredKey(key) {
    if (!validKey(key)) throw new DOMException('Expected a string or finite numeric key.', 'DataError');
    return key;
  }

  function indexKeys(index, settings, row) {
    const value = row?.[settings.keyPath ?? index];
    return settings.multiEntry && Array.isArray(value) ? value.filter(validKey) : [value].filter(validKey);
  }

  function checkUnique(indexes, records, primary, row) {
    for (const [index, settings] of Object.entries(indexes)) {
      if (!settings.unique) continue;
      const keys = new Set(indexKeys(index, settings, row));
      for (const [other, existing] of records) {
        if (other !== primary && indexKeys(index, settings, existing).some(k => keys.has(k))) {
          throw new DOMException('Duplicate index key.', 'ConstraintError');
        }
      }
    }
  }

  function selectRows(records, indexes, byIndex, field, match) {
    if (byIndex && !Object.hasOwn(indexes, field)) throw new DOMException('Unknown index.', 'NotFoundError');
    if (byIndex) requiredKey(match);
    else if (field != null) requiredKey(field);
    // IndexedDB sorts numbers before strings, then by ascending primary key.
    const keys = [...records.keys()].sort((a,b) => typeof a === typeof b
      ? (a < b ? -1 : a > b ? 1 : 0) : typeof a === 'number' ? -1 : 1);
    const rows = keys.filter(key => byIndex
      ? indexKeys(field, indexes[field], records.get(key)).includes(match)
      : field == null || key === field).map(key => records.get(key));
    return !byIndex && match ? rows.slice(0, match) : rows;
  }

  // Reject values that JSON would silently discard or coerce on disk.
  function serialize(document) {
    return JSON.stringify(document, function(key, value) {
      const source = this[key];
      if (source !== value || !['object','boolean','number','string'].includes(typeof value) ||
          (typeof value === 'number' && !Number.isFinite(value)) ||
          (value && typeof value === 'object' && !Array.isArray(value) &&
           ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) {
        throw new TypeError('Local records must contain JSON-compatible values.');
      }
      return value;
    });
  }

  function documentDatabase(name, {version = 1, stores, upgrade}, persistent) {
    if (upgrade || !Number.isSafeInteger(version) || version < 1) throw new TypeError('Unsupported document schema.');
    for (const {keyPath, autoIncrement, indexes = {}} of Object.values(stores)) {
      for (const path of [keyPath, ...Object.values(indexes).map(index => index.keyPath)]) {
        if (autoIncrement || (path != null && (typeof path !== 'string' || !path || path.includes('.')))) {
          throw new TypeError('Use simple key paths and explicit keys for portable storage.');
        }
      }
    }
    const storageKey = 'pwa:records:' + name;
    const locks = persistent && globalThis.navigator?.locks;
    let memorySnapshot;

    function execute(scope, mode, run) {
      const names = new Set(Array.isArray(scope) ? scope : [scope]);
      if (!names.size || !['readonly','readwrite'].includes(mode)) throw new TypeError('Invalid transaction.');
      for (const key of names) {
        if (!Object.hasOwn(stores, key)) throw new DOMException('Unknown store.', 'NotFoundError');
      }
      const raw = persistent ? localStorage.getItem(storageKey) : null;
      const previous = persistent ? (raw === null ? undefined : JSON.parse(raw)) : memorySnapshot;
      if (previous !== undefined && (!Number.isSafeInteger(previous?.version) || previous.version < 1 ||
          previous.version > version || !Array.isArray(previous.stores))) {
        throw new DOMException('Invalid or newer database.', 'VersionError');
      }
      // Each transaction works on private maps. Publish only after every request succeeds.
      const data = new Map(previous?.stores);
      for (const [key, definition] of Object.entries(stores)) {
        if (!data.has(key) && previous?.version === version) {
          throw new DOMException('Missing store. Increase the schema version to add stores.', 'VersionError');
        }
        const entries = data.get(key) ?? [];
        const records = new Map(entries);
        if (records.size !== entries.length) throw new DOMException('Invalid stored records.', 'DataError');
        if (previous?.version !== version) {
          for (const [primary,row] of records) {
            if (definition.keyPath != null && row?.[definition.keyPath] !== primary) {
              throw new DOMException('Existing key path cannot change.', 'DataError');
            }
            checkUnique(definition.indexes ?? {}, records, primary, row);
          }
        }
        data.set(key, records);
      }
      const queue = [];
      let changed = false;
      function request(store, method, args, done) {
        if (!names.has(store)) throw new DOMException('Store outside transaction.', 'NotFoundError');
        const result = {};
        const records = data.get(store);
        const {keyPath, indexes = {}} = stores[store];
        const write = ['put','delete','clear'].includes(method);
        if (write && mode !== 'readwrite') throw new DOMException('Read-only transaction.', 'ReadOnlyError');
        if (method === 'put') args[0] = structuredClone(args[0]);
        queue.push(() => {
          changed ||= write;
          let value = null;
          if (method === 'get') value = records.get(requiredKey(args[0])) ?? null;
          if (method === 'delete') records.delete(requiredKey(args[0]));
          if (method === 'clear') records.clear();
          if (method === 'put') {
            const [row, explicit] = args;
            if (keyPath != null && explicit !== undefined) throw new DOMException('Inline key expected.', 'DataError');
            value = requiredKey(keyPath == null ? explicit : row?.[keyPath]);
            checkUnique(indexes, records, value, row);
            records.set(value, row);
          }
          if (method === 'getAll' || method === 'getAllByIndex') {
            value = selectRows(records, indexes, method === 'getAllByIndex', ...args);
          }
          result.value = structuredClone(value);
          if (done) synchronous(done(result.value));
        });
        return result;
      }
      const result = synchronous(run(operations(request)));
      for (const step of queue) step();
      if (changed || previous?.version !== version) {
        const next = {version, stores: Array.from(data, ([key, rows]) => [key, [...rows]])};
        if (persistent) localStorage.setItem(storageKey, serialize(next));
        else memorySnapshot = next;
      }
      return result?.value;
    }

    async function documentTransaction(scope, mode, run) {
      const work = () => execute(scope, mode, run);
      return locks ? locks.request(storageKey, work) : work();
    }
    return structured(documentTransaction, {
      persistent, nativeIndexes: false, nativeTransactions: false, crossTabWrites: !!locks
    });
  }

  return {local, memory, indexedDB};
})();
