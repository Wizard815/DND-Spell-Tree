# Manaweave

A D&D 5e spell tree with mana, studying and learning spells. It runs on its
own (install it on a phone or desktop; it works offline and keeps characters
on the device) or signs in to an [Alexandria](https://github.com/Wizard815/alexandria)
world and shows that world's tree.

## What it does

- **The tree.** Every spell as a web around the character: a region per
  school of magic, cantrips nearest the middle and higher levels farther out.
  Early spells link into the schools next to them, and spells that share an
  element (fire, cold...) are tied with a line in that element's colour. Each
  spell shows an icon for its element, or its school when it has none ("What
  the icons mean" under the legend). Known spells glow gold, ones the
  character can study now are white, locked ones are dim, and unknown ones
  show no icon or name. The top bar shows the character's level, mana, the
  highest spell level they can cast, their casting score, check bonus and
  known spells.
- **Learning a spell.** Pick a spell to see what it still needs and how long
  it takes. Each 8-hour downtime day earns 1 to 3 study points: 1 alone, 2
  with a text, 3 with a mentor (a lab adds 1). Any class can study any
  spell; a spell on your own class list needs 25% fewer points (or on what
  your GM sets under Character, Learns faster: class lists, schools or themes
  like Divination or Healing, for a background or a patron). For a 3rd-level
  spell off your class list:

  | How | Days | Gold |
  |---|---|---|
  | Alone | 13 | 250 |
  | With a text | 7 | 250 |
  | With a mentor | 5 | 500 |

  When the points are in, roll the final check (d20 + casting modifier +
  proficiency). A failure keeps the points; try again after a long rest.
- **Scrolls.** A scroll is used once. Studying with one adds a quarter of the
  points and the scroll is kept, so it can still be cast later. Casting it
  first loses that help.
- **Mana.** Pools by caster level (full, half, third and multiclass), casting
  with upcasting, one leveled spell per turn with a surge cast, echo strain,
  the high-level limit, overchannel and low mana. Short and long rests. Mana
  changes (a potion) are logged and never go above the pool. Silent casting
  and dual cast are abilities the DM grants.
- **Rules.** The defaults are the MANA plan's numbers. Change any of them in
  Settings (the same `spellRules` JSON an Alexandria world uses), or import a
  DM's Alexandria spell rules profile with its recipes and lines.

## Spell books and the Weaving bench

The app has every official 5e spell: the 339 SRD 5.2.1 spells with their text,
and 187 more from the other books (Player's Handbook, Xanathar's, Tasha's,
Fizban's, Wildemount, Strixhaven and others) as facts only: name, level,
school, class lists and book. Their descriptions are in the books. Settings →
Spell books turns any book off for your table; `scripts/data/official-spells.txt`
is the list (`node scripts/build-official.mjs` rebuilds the JSON).

A spell no recipe teaches is **found on the Weaving bench** (Tree → Weaving
bench): lay two spells you know side by side and weave. One must share the new
spell's school and the other its theme (an element such as fire, healing, or
what it does: moving, protecting, the mind and so on); a spell with no theme
takes two of its school. The result is at most one level above the higher of
the two, and never above what you can cast. A found recipe is kept, and you
learn the spell by study as usual. A miss gives a hint about what is close.
A weave costs the mana of a spell of the level it reaches, so weave on a rest day. A spell with a gold-cost component (Revivify's diamond worth 300+ GP) needs that item on the bench as a catalyst (kept), and again to cast (used up when the spell consumes it): add it under Character → Items. You get your Intelligence modifier + 1 weaves a day (at least 1), back on a long rest; a cleric or paladin sets an Intelligence score on the Character page. A spell with more than one costly component (Clone, Legend Lore) needs an item for each. Cantrips and 1st-level spells need no weave. The
tree then shows your own map: what you know, study and found. Rules →
`learning.weave` changes the numbers or turns the bench off.

With the bench off, a spell no recipe teaches sits on its school's **path**, level by level.
Spells of a school and level that share a theme (an element such as fire, healing, or
what they do: moving, protecting, the mind, the senses, summoning, illusions) sit together in a **bubble**; the rest stand alone. The first ones of
each school are open from the start. Learn a spell and the next ones on its
path open. A themed spell is also opened by the same theme one level lower in
another school, so fire evocation leads into fire conjuration and healing
crosses every school. A spell you got some other way (a gift, a level-up pick)
opens the rest of its own bubble. Rules → `learning.bubbles` sets the most
spells in a bubble or turns this off (back to "know 2 spells of its school one
level lower").

## Spell requirements

Every spell has requirements. With no recipe, a spell is taught by its
school: the character must know spells of the same school or element (one
level lower for a leveled spell), be able to cast its level, and pass an
Arcana check for the higher levels. A recipe names the exact spells, 1 to 5,
that teach a spell instead.

To change a spell's requirements: open it on the tree and press **Edit
requirements**, or go to Settings → Spell requirements. Type the spell, add
the spells that teach it, and save. **Use its school** goes back to the
default. A DM can also bring a whole set of recipes from Alexandria with
Settings → Import an Alexandria profile.

## Try it

**Random character** (on the Character page or in the character menu) makes
a character with a class, a level from 1 to 20, a casting score and spells
from its class list. Change any of it on the Character page. A demo build
(`VITE_DEMO=1 npx vite build --outDir dist-demo`) starts with one already
made.

## Get the app

Manaweave runs anywhere. The spells, the tree and every rule are inside, so
it needs no network and no server. Each device keeps its own characters:
move them with Settings → Save to a file / Open a file.

| Where | How |
| --- | --- |
| Windows | `Manaweave-<version>-windows-x64-setup.exe` from the Releases page |
| macOS | `Manaweave-<version>-macos-universal.dmg` (Apple and Intel) |
| Linux | `.AppImage` (any distro: make it executable and run it) or `.deb` |
| Android | `Manaweave-<version>-android.apk` (allow installs from your browser or files app) |
| iPhone and iPad | open the web app in Safari, Share → Add to Home Screen |
| Any browser | the GitHub Pages site, or `Manaweave-<version>-web.zip` on any static host. Chrome and Edge offer Install in the address bar |

The apps aren't signed yet, so Windows SmartScreen says "unknown publisher"
(More info → Run anyway) and macOS asks you to open it with right-click →
Open the first time. The Android app on a phone saves a backup to the
clipboard, since it has no Save dialog.

`.github/workflows/release.yml` builds all of them. It runs on a version tag
(`v0.1.0`, matching `package.json`), and by hand from the Actions tab, where
"publish" makes the GitHub Release. A pull request that touches `desktop/`
builds them too, without publishing. Optional signing secrets are listed at
the top of the workflow.

To build the app on your own computer (needs [Rust](https://rustup.rs) and
the [Tauri prerequisites](https://tauri.app/start/prerequisites/)):

```bash
cd desktop && npm install
npm run dev        # the app window, live from the code
npm run build      # an installer for this computer in src-tauri/target/release/bundle/
npx tauri android init && npm run android   # an APK (needs the Android SDK and NDK)
```

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/, a static site
npm test           # the rules and the study flow
node test/e2e.mjs  # after a build; needs Playwright
```

`dist/` runs from any static host. `.github/workflows/pages.yml` publishes it
to GitHub Pages from main (Settings → Pages → Source: GitHub Actions).

## With Alexandria

Settings → Connect to Alexandria: the server address, your username and
password, then a world. The server must allow this app's address in
`ALX_CORS_ORIGINS` (for GitHub Pages: `https://wizard815.github.io`; for the
installed apps: `tauri://localhost,http://tauri.localhost`).

Alexandria's Codex is the main copy. The tree view and Weaving bench
(`src/tree/`), the roll prompt (`src/ui/DiceRoll.tsx`), the rules engine
(`src/engine/`) and the spell data come from it:
`scripts/sync-alexandria.sh ../alexandria` rebuilds them here.

## License

Code: [PolyForm Shield License 1.0.0](LICENSE). [LICENSING.md](LICENSING.md)
explains in plain English what you can and can't do with it. Spells: System Reference Document 5.2.1 by Wizards of the Coast
LLC, CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/legalcode).

## Demo for your table

`node scripts/build-demo.mjs` builds a demo as one HTML file (`dist-demo/manaweave-demo.html`, opens from a download) with an example
party mid-campaign: Lyra (wizard 5, studying Fireball), Brother Oren (cleric 5)
and Kael (paladin 6, studying Calm Emotions). A popup explains the app on first
launch, and the **Ask** button opens a helper that answers questions about
spells, study, mana and the rules. It searches the spell list and the app's own
numbers, with no AI model.
