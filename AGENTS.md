## Priority
- User instructions win.
- Repo policy comes next.
- This file applies to all AI agents in this repo.

## Required workflow
For non-trivial work:
1. grill — stress-test scope, decisions, risks (`grill-me` / grilling)
2. spec — `to-spec` when it helps; skip for small/obvious work. Get approval on grilled plan/spec before implementing.
3. implement (`implement`) only after approval

Trivial work: implement directly, verify.

## Default agent posture
Keep `caveman` active by default.

## Repo truths
- `packages/core` is source of truth for markdown rendering and shared document logic.
- `packages/web` and `packages/vscode` are apps/wrappers around core.
- Do not fork rendering logic into app layers.
- If shared rendering changes, update core first.

## UI work
- Use Impeccable for every UI change. Read PRODUCT.md and DESIGN.md first. Audit and critique rendered states before editing, then polish and recheck in both readers.
- Compare all five themes in the development gallery. Run `pnpm check:ui` and `pnpm test:gallery` alongside the affected host suites. Inspect visual differences before accepting snapshots.
- Keep semantic values in core. Document intentional exceptions in DESIGN.md.

## Change hygiene
- Add user-visible or shipped changes to `CHANGELOG.md` under `## [Unreleased]`.
- Development-only / internal tooling changes do not need a changelog entry unless the user explicitly asks for one.
- Do not commit spec/plan docs under `docs/` unless the user explicitly approves committing them; keep design/spec/plan docs out of git history by default.
- Keep changes small and focused.
- Do not reshuffle packages unless the task requires it.
- Avoid unrelated refactors.

## Verification
- Verify before claiming done.
- Use the smallest relevant check.
- Fix failing checks before completion.
- Do not mark partial work complete.

## Anti-patterns
- Reimplementing shared rendering in web or vscode.
- Skipping changelog updates.
- Jumping into code before grilling (and spec approval when spec exists) on non-trivial work.
- Treating app layers as source of truth.
