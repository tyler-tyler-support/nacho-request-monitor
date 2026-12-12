# Contributing

Every change starts as a GitHub issue, is tracked on the project board, and lands through a pull request scoped to that one issue.

- **Bug tracker (board):** https://github.com/users/tyler-tyler-support/projects/2/views/6
- **Task tracker (board):** https://github.com/users/tyler-tyler-support/projects/2/views/1
- **Docs:** [wiki](https://github.com/tyler-tyler-support/nacho-request-monitor/wiki)

## 1. Log an issue
Use **New issue** and pick a template (blank issues are off):

| Template | Label | Use for |
|---|---|---|
| Bug report | `bug` | Broken or incorrect behavior |
| Task / feature | `task` | Planned work: features, ports from the original extension, refactors, chores |
| Needs validation | `validation` | Works on paper but hasn't been verified (real data, real Chrome, edge cases) |

Search first to avoid duplicates. Never paste cookies, CSRF tokens, request IDs from private portals or customer data.

## 2. Triage on the board
New issues go to the board. Bugs are tracked in the **bug tracker** view, tasks and validations in the **task** view. When you start work, move the item to **In progress** and assign yourself.

Priority labels: `priority: high` (blocks use or loses data), `priority: medium`, `priority: low`. Area labels (`area: requests`, `area: cases`, ...) say where the work lives.

## 3. Branch
Branch from an up-to-date `main`, one branch per issue:

```
<type>/<issue-number>-<short-description>
fix/12-restore-logs-reload
feat/7-options-page
chore/20-eslint-config
```
Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`.

## 4. Develop (test first)
1. Write the failing test, then make it pass (`npm test`).
2. `npm run type-check` must pass.
3. For UI or manifest changes also run `npm run test:e2e`: it loads the built extension in Playwright's Chromium (800px popup and full tab) and fails on horizontal overflow, console/CSP errors or failed requests. Needs Playwright's Chromium once: `npx playwright install chromium`.
4. For UI changes, look at it: run `npm run build:web` and open `dist-web/index.html`, and check the extension popup too. Include before/after screenshots in the PR.
5. Keep the diff to the issue. If you spot something unrelated, log a new issue.

See [Development](https://github.com/tyler-tyler-support/nacho-request-monitor/wiki/Development) for conventions (Forge wrappers, `Disclosure`, `Card padding`, theming).

## 5. Open a pull request
- Fill in the PR template and write `Closes #<issue>` so the issue closes on merge.
- One PR per task or bug. Keep PRs small enough to review in one sitting.
- CI (type-check, tests, build) must be green.
- Update the wiki or `CLAUDE.md` when behavior or conventions change.

## Branch protection
`main` is protected by a ruleset ("Protect main"):
- Changes land through a pull request with **1 approving review** (stale approvals are dismissed when new commits are pushed, and all review threads must be resolved).
- The **CI `verify`** check must pass and the branch must be up to date with `main`.
- Linear history only, no force pushes, no deletion.
- **Repository admins are exempt** and can bypass these rules. Use that for emergencies, not as the default path.

If `main` has moved since you branched, rebase your branch onto it, re-run tests, and push with `git push --force-with-lease origin <branch>` (your PR branch only; never force-push `main`), then wait for CI again.

## 6. Merge and release
- Merge with **Squash and merge** (the PR title becomes the commit). The branch is deleted automatically.
- Pushing to `main` redeploys the [GitHub Pages demo](https://tyler-tyler-support.github.io/nacho-request-monitor/).
- **Releases are automated.** Bump the version in `src/manifest.json` (and `package.json`), merge it, then push a matching tag: `git tag v0.2.0 && git push origin v0.2.0`. The **Release** workflow checks the tag equals the manifest version (`scripts/check-release-version.js`), runs the tests, builds `nacho-request-monitor.zip` (no source maps) and publishes a GitHub release with notes generated from the merged PR titles. To rehearse without publishing, run the workflow by hand from the Actions tab (**Run workflow**); it does everything except the publish step and keeps the zip as a build artifact.

## Validation issues
A `validation` issue is closed by checking the thing and commenting what you did and saw. If it fails, open a bug, link it, and keep the validation issue open until the bug is fixed.
