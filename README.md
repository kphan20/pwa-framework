# PWA framework

Serve a static app with this repository checked out at framework/. The app owns its HTML, manifest, icons, styles, storage choice, data model and sw.js. Load framework/pwa.css, then app styles. Load deferred framework/pwa.js and framework/storage.js before your app scripts.

## Create an app

Use Git and Node.js 20 or newer with npm. Chrome is required for browser tests. Run these commands from the standalone framework checkout.

```sh
npm ci
npm test
npm run create -- ../my-notes
cd ../my-notes
npm ci
npm test
npm run dev
```

Creation works offline with `node kit.mjs create ../my-notes` too. The generator creates a local Git repository pinned to the framework's committed HEAD. When the framework origin is GitHub, the generator writes an absolute HTTPS submodule URL for other machines and Actions. Otherwise set the URL yourself before publishing. Customize the Notes example and placeholder icons.

In the standalone checkout, `npm test` tests the framework, generates a temporary app, runs that app's suite and checks the starter packaging. Commit framework changes before testing the generated checkout so its submodule contains those changes. The original `node kit.cjs` command still checks generation without installing browser dependencies.

## Commands in apps

Generated apps and Repbook use the same commands. The [starter guide](starter/README.md) covers setup, development, testing and publishing. Use `npm run build` for the release manifest, `npm run dev` for a loopback server, `npm run test:framework` or `npm run test:app` for focused tests, and `npm test` for both. Use `npm run deploy -- --dry-run` before publishing. The setup and deploy commands require an app checkout with a GitHub origin.

The submodule owns the server, Chrome checks, test runner and push logic. The app owns the npm entry points, dependency lockfile, workflows and its extra browser scenarios. A new framework pin updates the shared implementations. New command names, dependency changes and workflow edits require updating those app files separately.

For an existing app, merge the scripts and development dependencies from [starter/package.json](starter/package.json), update the lockfile with `npm install`, and ignore `node_modules/`. Adapt the [browser entry point](starter/tests/smoke.cjs) to keep your scenarios, then update the app's test action to use `npm ci` and `npm test`. Keep existing custom scripts as needed. The generator does not rewrite existing projects.

## GitHub automation

Each generated app includes scheduled and manual framework update checks, draft PRs, automatic release generation, browser tests and an optional Pages deployment on main. After pushing the app, follow the [generated setup guide](starter/README.md). The generator never creates or publishes remote repositories by itself.

The workflows are copied into the new repository when it is created. Framework updates change the submodule pin only. Existing apps keep their own workflows and tests unless you explicitly port starter changes to them.

## Local dates

Use `PWA.localDay()` for today or pass a JavaScript Date to get the device's local calendar date in the format expected by an HTML date input. For example, `PWA.localDay(new Date(2028, 1, 29))` returns `2028-02-29`. Invalid dates throw a RangeError. Run `node --test local-day.test.cjs` to check time zone boundaries.

## Storage

Choose `PWA.storage.local()`, `PWA.storage.indexedDB('app-db')` or `PWA.storage.memory()`. Memory lasts for one page load. Supply your own object with async get(key), set(key, string) and remove(key). Return null for a missing key. Optional subscribe(key, callback) can notify other windows of external writes. Only the local adapter currently supplies this. The app handles JSON, migrations, write ordering and errors. Switching stores does not move existing records.

### Portable records and transactions

Pass a database name and schema to `PWA.storage.indexedDB`, `PWA.storage.local` or `PWA.storage.memory`. All three support the same record operations. The original `local()`, `memory()` and `indexedDB(name)` string adapters still work. The latter keeps its version 1 `entries` store. Use a separate name for a structured database unless you plan an explicit upgrade.

```js
const db = PWA.storage.indexedDB(PWA.storageKey('notes'), {
  version: 1,
  stores: {
    notes: {keyPath: 'id', indexes: {tags: {multiEntry: true}}},
    settings: {}
  }
});
await db.put('notes', {id: 1, tags: ['home'], text: 'Water plants'});
await db.put('settings', 'dark', 'theme'); // explicit key for a store without a key path
const note = await db.get('notes', 1);
const notes = await db.getAll('notes');
const home = await db.getAllByIndex('notes', 'tags', 'home');
```

Use `db.delete(store, key)` to remove a record and `db.clear(store)` to empty a store. Missing records return null. Supply a string or finite number for an explicit key, or use a top-level property as the store's key path. Index names default to the indexed property name. Specify `keyPath` for a different property. Use `unique` for uniqueness or `multiEntry` for matching individual array elements. Increase the schema version from its default of 1 when adding stores or indexes.

Use `transaction(scope, mode, run)` for atomic operations across one store or an array of stores. Keep callbacks synchronous. Queue dependent operations in the final callback of `tx.get`, `tx.getAll` or `tx.getAllByIndex`. A thrown error aborts all writes. The transaction promise resolves on commit and returns the result of a single returned request, if supplied.

```js
await db.transaction(['notes', 'settings'], 'readwrite', tx => {
  tx.get('notes', 1, note => {
    if (!note) throw Error('Missing note');
    tx.put('notes', {...note, pinned: true});
    tx.put('settings', note.id, 'pinnedNote');
  });
});
```

Check `db.capabilities` for `persistent`, `nativeIndexes`, `nativeTransactions` and `crossTabWrites`.

- IndexedDB stores native records. The original native transaction form `(table, guard) => table('notes').get(1)` and synchronous `upgrade(db, tx, oldVersion, newVersion)` hook remain available on this adapter. The hook runs after missing stores and indexes are created.
- Local storage commits a single JSON document at `pwa:records:<name>`. Keep records JSON-compatible. It scans records for indexes and coordinates writes through Web Locks where available. Without Web Locks, use one tab for writes.
- Memory starts fresh for each adapter instance. Reuse the same instance to share records. Transactions work on private copies and publish them on success.

Run `node --test storage.test.cjs` with Playwright and Chrome installed to verify the portable API and legacy behavior.

## Worker

Call `PWA.install('./sw.js')` once to enable registration and the update banner. Omit it to manage registration yourself. Removing registration code alone does not unregister an installed worker. The starter imports pwa-release.js and framework/pwa-worker.js and calls PWAWorker.initialize. The options include id, version, assets, strategy (cache-first or network-first), offlineFallback, excludedPaths (origin-relative pathname prefixes) and handleFetch(request, fallback, event). Return a Response or promise from handleFetch, or call fallback(). Only same-origin GET requests outside excluded paths reach the handler. The cache is a snapshot of the listed files at installation. Network responses are not persisted.

You can replace sw.js entirely. For the built-in Reload now button, listen for the activate message and call skipWaiting(). To use another filename pass it to PWA.install and set worker in pwa.json.

## Release

Run `node framework/kit.mjs sync` in an app after changing its assets, worker or submodule. It hashes the files in pwa.json plus the worker and only writes pwa-release.js. Include imported worker helpers in assets. The starter ignores pwa-release.js in Git. On a clean checkout, run `node framework/kit.mjs sync` before serving the app. In CI, run sync then check before testing and include the generated pwa-release.js in the deployed site. A standalone worker that ignores the release manifest controls its own versioning.

Use PWA.navigation with a nav element, PWA.toast with #toast, and an aside for updates. The starter demonstrates the expected markup.
