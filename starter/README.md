# Getting started

This static app includes a Notes example. Customize index.html, manifest.webmanifest, the icons and the app files. List every additional offline file in pwa.json.

## Run locally

Use Git, Node.js 20 or newer with npm, and Chrome for tests. Clone with submodules or run `git submodule update --init framework` in an existing checkout. From the app root run the following.

```sh
npm ci
npm test
npm run dev
```

Open [the local app](http://127.0.0.1:8000/). Use the `PORT` environment variable to change the port. Stop with Ctrl+C. Restart after editing offline assets to refresh the manifest and file list. Keep pwa-release.js and node_modules out of Git.

| Command | Purpose |
| --- | --- |
| `npm run build` | Generate and verify pwa-release.js using the existing kit sync and check commands. |
| `npm run dev` | Generate the manifest and serve the listed files on the loopback interface. |
| `npm run test:framework` | Test shared code and verify mobile layout and offline reloads against the app. |
| `npm run test:app` | Run app tests and the app's browser scenarios. |
| `npm test` | Build and run both local suites. GitHub Actions uses this command too. |
| `npm run setup:github -- OWNER/REPO --publish` | Configure the app repository and request publication. See the prerequisites below. |
| `npm run deploy -- --dry-run` | Preview the push without modifying the remote. |
| `npm run deploy` | Push the current committed revision to origin/main. Requires a clean tree. |
| `npm run test:live` | Check the published cache version, mobile layout, offline reload and app-specific live scenarios in disposable Chrome profiles. |

## Connect GitHub once

1. Create an empty GitHub repository for the app. Use main as the default branch. Check that .gitmodules points to the GitHub framework repository and the framework commit is published. If needed, run `git submodule set-url framework https://github.com/OWNER/FRAMEWORK.git`.
2. Push the project from this directory. Replace OWNER and REPO with the app repository owner and name.

```sh
git add .
git commit -m "Initialize PWA"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

3. If the framework is private, add the app Actions secret `FRAMEWORK_READ_TOKEN` with read access to that framework repository's contents. Public frameworks need no additional secret.
4. With GitHub CLI signed in as a repository administrator, run the following from the app root. This explicitly authorizes Actions to create and approve PRs, configures Pages to deploy from Actions, sets PAGES_ENABLED and requests the first deployment. The included workflow creates drafts only. The published static site may be publicly accessible even for a private repository.

```sh
npm run setup:github -- OWNER/REPO --publish
```

Alternatively, in the app repository settings enable **Actions → General → Allow GitHub Actions to create and approve pull requests**, choose **Pages → Source → GitHub Actions**, and set the repository Actions variable **PAGES_ENABLED** to **true**. Then run **Actions → Publish PWA → Run workflow** on main. Repository or organization policies may limit these settings.

## Updating

- Run `npm test`, commit the intended changes, and run `npm run deploy`. This pushes to main without force or automatic commits. Publish any new framework commit separately first. Actions generates a cache version, runs tests and publishes the reviewed files on success. Set PAGES_ENABLED to false to pause deployment.
- Wait for the Publish PWA workflow to finish before running `npm run test:live`. Compare the printed version with pwa-release.js. The default URL comes from the GitHub origin. Set `PWA_LIVE_URL` to the application directory URL for a custom domain or another preview.
- The app checks the framework's main branch every six hours or via **Actions → Propose framework update**. Newer descendant commits are tested before a draft PR is opened. Review and merge the PR to adopt it. Only the framework pin changes. Closing a proposal declines that revision.
- The source comes from .gitmodules, including when the framework and app belong to different owners. Template files are copied only at creation. Updates do not overwrite app code or workflow customizations.

## Extend the tests

The runner discovers top-level `*.test.mjs`, `*.test.cjs` and `*.test.js` files under tests/. The browser entry point is tests/smoke.cjs. Pass `runBrowser({run})` an async `run(browser, url, live)` function to add scenarios after the standard checks. Use disposable browser contexts and synthetic records. Return early for local-only scenarios when `live` is true. The default checks expect a populated main element and a service worker that serves offline navigations under a project URL.
