# PWA framework

Serve a static app with this repository checked out at framework/. The app owns its HTML, manifest, icons, styles, storage choice, data model and sw.js. Load framework/pwa.css, then app styles. Load deferred framework/pwa.js and framework/storage.js before your app scripts.

## Create an app

From the standalone framework checkout, use Node 20 and Git to run `node kit.mjs create ../my-notes`. This creates a new local Git repository with a submodule pinned to this checkout's committed HEAD. When the framework origin is GitHub, the generator writes an absolute HTTPS submodule URL for other machines and Actions. Otherwise set the URL yourself before publishing. Customize the Notes example and placeholder icons. Run `node kit.cjs` to test creation in a temporary folder.

## GitHub automation

Each generated app includes scheduled and manual framework update checks, draft PRs, automatic release generation, browser tests and an optional Pages deployment on main. After pushing the app, follow the [generated setup guide](starter/README.md). The generator never creates or publishes remote repositories by itself.

The workflows are copied into the new repository when it is created. Framework updates change the submodule pin only. Existing apps keep their own workflows and tests unless you explicitly port starter changes to them.

## Local dates

Use `PWA.localDay()` for today or pass a JavaScript Date to get the device's local calendar date in the format expected by an HTML date input. For example, `PWA.localDay(new Date(2028, 1, 29))` returns `2028-02-29`. Invalid dates throw a RangeError. Run `node --test local-day.test.cjs` to check time zone boundaries.

## Storage

Choose `PWA.storage.local()`, `PWA.storage.indexedDB('app-db')` or `PWA.storage.memory()`. Memory lasts for one page load. Supply your own object with async get(key), set(key, string) and remove(key). Return null for a missing key. Optional subscribe(key, callback) can notify other windows of external writes. Only the local adapter currently supplies this. The app handles JSON, migrations, write ordering and errors. Switching stores does not move existing records.

## Worker

Call `PWA.install('./sw.js')` once to enable registration and the update banner. Omit it to manage registration yourself. Removing registration code alone does not unregister an installed worker. The starter imports pwa-release.js and framework/pwa-worker.js and calls PWAWorker.initialize. The options include id, version, assets, strategy (cache-first or network-first), offlineFallback, excludedPaths (origin-relative pathname prefixes) and handleFetch(request, fallback, event). Return a Response or promise from handleFetch, or call fallback(). Only same-origin GET requests outside excluded paths reach the handler. The cache is a snapshot of the listed files at installation. Network responses are not persisted.

You can replace sw.js entirely. For the built-in Reload now button, listen for the activate message and call skipWaiting(). To use another filename pass it to PWA.install and set worker in pwa.json.

## Release

Run `node framework/kit.mjs sync` in an app after changing its assets, worker or submodule. It hashes the files in pwa.json plus the worker and only writes pwa-release.js. Include imported worker helpers in assets. The starter ignores pwa-release.js in Git. On a clean checkout, run `node framework/kit.mjs sync` before serving the app. In CI, run sync then check before testing and include the generated pwa-release.js in the deployed site. A standalone worker that ignores the release manifest controls its own versioning.

Use PWA.navigation with a nav element, PWA.toast with #toast, and an aside for updates. The starter demonstrates the expected markup.
