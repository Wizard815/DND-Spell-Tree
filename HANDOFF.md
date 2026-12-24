# Handoff: Manaweave (the Spell Tree app)

Written 2026-12-24. Read this first if you are a model or person picking the work up cold.

**Which branch to start from:** `main`, once the pull request from `handoff` to `main` is merged. Until then, `handoff`,
which holds the whole app (first written as PR #1). The owner said on 2026-12-24 to merge it.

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
npm test                   # 11 tests, pass on handoff
npm run build && node test/e2e.mjs   # needs Playwright
```

## What to do next

1. After the merge, close PR #1.
2. For GitHub Pages: Settings, Pages, Source: GitHub Actions. For app builds: push a tag `v<package.json version>`.
3. Open idea from the owner: a centre ring of special unlocks on the tree.

## Rules and traps

- **Change the rules in Alexandria first**, then copy them here with `scripts/sync-alexandria.sh`. It is one-way.
- Signing in to Alexandria from the app needs `ALX_CORS_ORIGINS` set on that server, including
  `tauri://localhost,http://tauri.localhost` for the desktop app.
- Unknown spells never show their name or icon.
- License PolyForm Shield. This repo is public: no keys, home addresses or paths.
