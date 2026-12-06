#!/usr/bin/env bash
# Rebuild this app's tree from an Alexandria checkout. Alexandria's Codex is the main copy (Wizard, 2026-12-06): its tree
# view, Weaving bench, roll prompt, rules engine and spell data are copied here, and nothing goes the other way.
#   scripts/sync-alexandria.sh ../alexandria
set -euo pipefail
alx="${1:?path to the alexandria checkout}"
here="$(cd "$(dirname "$0")/.." && pwd)"
src="$alx/web/src/features/spells/tree"
for f in "$src"/*; do
  # Alexandria's tree imports the shared roll prompt from its ui/ folder; here it sits in src/ui.
  sed -e '1{/^\/\/ Copied from Wizard815\/DND-Spell-Tree/d;}' -e "s#'\.\./\.\./\.\./ui/DiceRoll\.tsx'#'../ui/DiceRoll.tsx'#" "$f" > "$here/src/tree/$(basename "$f")"
done
mkdir -p "$here/src/ui"
cp "$alx/web/src/ui/DiceRoll.tsx" "$here/src/ui/DiceRoll.tsx"
cp "$alx/librarian/src/features/spells/rules.ts" "$alx/librarian/src/features/spells/bubbles.ts" "$alx/librarian/src/features/spells/weave.ts" "$here/src/engine/"
cp "$alx/librarian/src/features/spells/data/official-spells.json" "$here/src/data/official-spells.json"
echo "Rebuilt src/tree, src/ui/DiceRoll.tsx, src/engine and the spell data from $alx."
