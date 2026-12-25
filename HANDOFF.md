# Handoff: Manaweave (the Spell Tree app)

Written 2026-12-24. Read this first if you are a model or person picking the work up cold.

**Which branch to start from:** `handoff`. Finished work goes from there to `main`, see "Branches and pull requests".

## What this is

A 5e spell tree with mana, studying, and spell weaving. It runs offline with characters on the device, or signs in to
an [Alexandria](https://github.com/Wizard815/alexandria) world. React + Vite, installable as a web app.

| Where | What |
|---|---|
| `src/engine/` | The rules. Pure code, **copied from Alexandria** |
| `src/tree/` | The tree view (`TreeGraph.tsx`) and spell icons |
| `src/pages/`, `src/ui/` | Screens and shared parts |
| `src/alexandria/`, `src/local/` | The two sources: a server world, or this device |
| `src/demo/` | The demo with example characters (built with `VITE_DEMO=1`, `node scripts/build-demo.mjs`) |
| `desktop/` | Tauri 2 shell for Windows, Mac, Linux and Android |
| `scripts/data/official-spells.txt` | Spells known by name and level only; no book text |

## Run and check

```bash
npm ci && npm run dev      # http://localhost:5173
npm test                   # 11 tests, all pass
npm run build && node test/e2e.mjs   # needs Playwright
```

## Branches and pull requests

The owner's rule, 2026-12-25: **`handoff` is the place to work from. Finished work goes from `handoff` to `main`.**

- **Local models build this project from now on.** Claude joins only when the owner asks.
- **Working:** make a branch from `handoff` for each task. Merge it into `handoff` yourself and push, with no need to wait for
  anyone. Half-done work may sit there, but it must not break the build or the tests. Never force-push `handoff`.
- **Finished** means the whole task is done and its tests pass. Then open a pull request into `main`. **The owner merges it.** Never
  push to `main`, never merge into it yourself, and never go around the review rule.
- **Keep half-done work out of that pull request.** Do not open it from `handoff` itself, because that would bring everything in
  `handoff` along. Make a clean branch and copy over only the finished task's commits:

  ```bash
  git fetch origin
  git log --oneline --no-merges origin/main..origin/handoff   # find the task's commits
  git checkout -b finished/<task> origin/main
  git cherry-pick -x <commit> <commit>                       # oldest first
  git diff --stat origin/main                                 # only this task's files may show
  ```

  Run the tests again on this branch, then push it. If a commit does not apply because it needs other unfinished work, finish
  that work first. To make this easy, name the task in every commit message, and put changes to this file in commits
  of their own.
- **After the owner merges,** bring `handoff` level: `git checkout handoff && git pull && git merge origin/main`, then push.

## What to do next

1. Only the owner can do these. For GitHub Pages: Settings, Pages, Source: GitHub Actions. For app builds: push a tag `v<package.json version>`.
2. **Planned, not started:** a centre ring of special unlocks on the tree (`src/tree/TreeGraph.tsx`). The owner has not picked the
   unlocks yet, so ask first. Nothing else is open here.

## Rules and traps

- **Change the rules in Alexandria first**, then copy them here with `scripts/sync-alexandria.sh`. It is one-way.
- Signing in to Alexandria from the app needs `ALX_CORS_ORIGINS` set on that server, including
  `tauri://localhost,http://tauri.localhost` for the desktop app.
- Unknown spells never show their name or icon.
- License PolyForm Shield. This repo is public: no keys, home addresses or paths.
