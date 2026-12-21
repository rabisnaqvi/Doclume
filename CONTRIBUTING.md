# Contributing

Day-to-day commands, architecture, and repo rules live in `CLAUDE.md` and
`AGENTS.md`. This file covers only the branch → PR → release flow.

## Branches and pull requests

```sh
git checkout main && git pull
git checkout -b feat/my-change
# implement; add a CHANGELOG.md entry under ## [Unreleased]
pnpm test:core        # smallest relevant check first
git add -p && git commit -m "feat: ..."
git push              # pre-push hook runs the full local CI suite — slow, by design
gh pr create          # review, then squash-merge into main
```

- Do not bump versions in feature PRs. `scripts/release.mjs` owns versioning.
- `packages/core` is the source of truth for rendering; apps are wrappers
  (see `AGENTS.md`).

## Releasing

From an updated `main` with a clean working tree:

```sh
git checkout main && git pull
pnpm release
```

The script:

1. Preflight: clean tree, on `main`, synced with `origin/main`, tag not
   taken, `[Unreleased]` non-empty (warns only).
2. Prompts for patch / minor / major (default patch) and confirms.
3. Bumps all manifests to one semver and moves the `[Unreleased]` CHANGELOG
   section into `## [x.y.z] - <date>` (`scripts/bump-version.mjs`).
4. Commits `chore: release version x.y.z`, tags `vX.Y.Z` (lightweight),
   pushes `main` + tag (pre-push CI runs again).
5. Creates the GitHub release with the new CHANGELOG section as notes.

Useful variants:

```sh
pnpm release -- --dry-run   # print the plan, change nothing
node scripts/release.mjs minor --yes   # scripted run, no prompts
```

Then publish manually (the script prints these too):

```sh
pnpm deploy:worker   # web app + API endpoints on Cloudflare
pnpm publish:ext     # VS Code Marketplace + Open VSX
```

Hotfixes follow the same path: branch → PR → merge → `pnpm release` (patch).
