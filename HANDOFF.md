# Handoff: Manaweave (the Spell Tree app)

Written 2026-12-24. Read this first if you are a model or person picking the work up cold.

**Which branch to start from:** `handoff`. Pull requests go into `handoff` too, see "Branches and pull requests". `main` holds what the owner has approved.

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

The owner's rule, 2026-12-25:

- **Start from `handoff`.** Make a new branch from it and open your pull request into `handoff`, not `main`.
- **Claude merges, local models do not.** Claude merges pull requests into `handoff`, and the next work builds on that.
- **`main` gets only what the owner has approved.** Claude takes an approved pull request there, then brings `handoff` level
  with `main` again. `handoff` can hold work that is not approved yet, so approving one pull request does not move the rest of
  it: Claude carries over only that pull request's own commits. Keep each pull request to one change, so this stays easy.
- Never push straight to `handoff` or `main`, and never go around the review rule.

## What to do next

1. For GitHub Pages: Settings, Pages, Source: GitHub Actions. For app builds: push a tag `v<package.json version>`.
2. Open idea from the owner: a centre ring of special unlocks on the tree.

## Rules and traps

- **Change the rules in Alexandria first**, then copy them here with `scripts/sync-alexandria.sh`. It is one-way.
- Signing in to Alexandria from the app needs `ALX_CORS_ORIGINS` set on that server, including
  `tauri://localhost,http://tauri.localhost` for the desktop app.
- Unknown spells never show their name or icon.
- License PolyForm Shield. This repo is public: no keys, home addresses or paths.
