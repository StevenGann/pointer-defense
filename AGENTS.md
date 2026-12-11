# Agent rules — Pointer Defense

Read this before touching the tree. It is written for unattended runs.

## Worktree check

First command of any run: `git rev-parse --show-toplevel`. It must print the worktree you were
given. If it prints another path, stop and say so — editing the wrong checkout has happened
before and it makes the run unauditable.

## Environment

- Node and npm are on PATH. `node_modules` in a worktree is a symlink to
  `/opt/data/.gitwork/pointer-defense/node_modules`; do not `npm install`, do not delete or
  re-point the link, and never `git add -A` (the link is untracked and would be committed).
- Some numeric literals are rendered as a redaction marker in command output, because the tooling
  scrubs anything that looks like a secret. Do not infer the value, and do not report a
  "the constants disagree" bug on the strength of it: print the character codes
  (`python3 -c "print([ord(c) for c in open('src/core/rng.ts').readlines()[11]])"`) and compare
  those. A review has already raised a false high-severity finding this way.
- Scratch files go in `.scratch/` inside the repo, which is gitignored. Nothing outside the
  repo root — the shell is sandboxed to it and a rejected path kills the run.

## Gates

Run these before reporting, and quote their real output:

```
npx tsc --noEmit
npm run -s smoke        # baseline at the time of writing: 5338 "ok" lines then PASS
npm run -s i18n:check
npm run -s maps:check
```

A bare `npm run -s smoke | tail` reports the pipe's status, not the suite's: check for `PASS`
in the output and treat any `FAIL` line as red regardless of the exit code.

Do **not** run `npm run balance`. Its bot models one scripted policy and dies around wave 9 on
every map; its figures have been misread as verdicts. Balance belongs to the human tester.

## Generated files — do not hand-edit

- `src/content/news.ts` is written by `scripts/news.mjs --write` from `docs/NEWS.md`.
- `art/manifest.json` is written by `scripts/art-manifest.mjs`.
- `src/content/achArt.ts`, `src/content/upgradeArt.ts` are written by their scripts.
- `dist/` is build output and is gitignored.

Edit the source, then run the generator.

## Boundaries

- `src/view/skins/` is the theme layer. Do not edit it unless the task is explicitly a skin or
  theme change.
- `docs/QUEUE.md` is the plan and is edited by the orchestrator, not by feature passes.
- Do not reformat files you were not asked to change. A diff should be reviewable.

## Commits

Commit your work on the branch you were given, with a message that says what changed and why.
Do not merge. Do not push. Do not commit to `main`.
