# Getting started

This static app includes a Notes example. Customize index.html, manifest.webmanifest, the icons and the app files. List every additional offline file in pwa.json.

## Run locally

Clone with submodules. On a fresh checkout, or after editing offline assets, run the following from the app root with Node 20 or newer.

```sh
node framework/kit.mjs sync
python -m http.server 8000
```

Open http://localhost:8000/. Keep pwa-release.js out of Git. Actions generates it before testing and includes it in the Pages site.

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
node .github/scripts/setup-github.mjs OWNER/REPO --publish
```

Alternatively, in the app repository settings enable **Actions → General → Allow GitHub Actions to create and approve pull requests**, choose **Pages → Source → GitHub Actions**, and set the repository Actions variable **PAGES_ENABLED** to **true**. Then run **Actions → Publish PWA → Run workflow** on main. Repository or organization policies may limit these settings.

## Updating

- Push app changes to main. Actions generates a cache version, runs tests and publishes the reviewed files on success. Set PAGES_ENABLED to false to pause deployment.
- The app checks the framework's main branch every six hours or via **Actions → Propose framework update**. Newer descendant commits are tested before a draft PR is opened. Review and merge the PR to adopt it. Only the framework pin changes. Closing a proposal declines that revision.
- The source comes from .gitmodules, including when the framework and app belong to different owners. Template files are copied only at creation. Updates do not overwrite app code or workflow customizations.

The default tests cover cache generation, PR handling, mobile layout and offline reloads under a project URL. Add app checks in tests/*.test.mjs or extend tests/smoke.cjs. Adjust the checks if replacing the default worker or main element.
