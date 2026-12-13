// Drives the built app in Chromium: make a character, learn a cantrip, study
// Fireball to the final check, cast it. Run after `npm run build`:
//   node test/e2e.mjs            (SHOTS=dir to save screenshots)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

// Playwright comes from the machine (CI installs it), not from this app's packages.
const { chromium } = createRequire(import.meta.url)('playwright');

const port = 4179;
const srv = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; ; i++) {
  try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* not up yet */ }
  if (i > 100) throw new Error('vite preview did not start');
  await new Promise((r) => setTimeout(r, 200));
}
const shots = process.env.SHOTS;
const browser = await chromium.launch();
try {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('dialog', (d) => d.accept());
    await page.goto(`http://localhost:${port}/`);
    // The first-launch popup, then gone for good.
    await page.getByRole('dialog', { name: 'Manaweave' }).waitFor();
    await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
    await page.getByRole('button', { name: 'New character' }).click();
    await page.getByLabel('Name').fill('Mira');
    await page.getByLabel('Level').fill('5');
    await page.getByLabel('Score').fill('16');
    await page.getByLabel('Full').fill('5');
    await page.getByLabel('Spell to add').fill('Scorching Ray');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByLabel('Spell to add').fill('Shatter');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Tree', exact: true }).click();
    // The tree opens on "Your tree" (the character at the centre); By school is the map by school of magic.
    await page.getByRole('button', { name: 'By school' }).click();
    await page.getByRole('group', { name: 'Evocation' }).waitFor();
    // The helper answers from the plan's own numbers.
    await page.getByRole('button', { name: 'Ask', exact: true }).first().click();
    await page.getByLabel('Your question').fill('How long to learn Fireball?');
    await page.getByLabel('Helper').getByRole('button', { name: 'Ask', exact: true }).click();
    await page.getByText(/Fireball \(level 3\) for Mira: 13 study points/).waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    if (shots) await page.screenshot({ path: `${shots}/tree-${vp.width}.png`, fullPage: false });
    // The Weaving bench: Scorching Ray + Shatter find the recipe of a 3rd-level spell (Daylight: the pair always picks the same one).
    await page.getByRole('button', { name: 'Weaving bench' }).click();
    // The bench opens on the day's Arcana roll: tap the face rolled at the table.
    const gate = page.getByRole('region', { name: "Today's Arcana roll" });
    await gate.getByTestId('day-arcana-table').click();
    if (shots) await page.screenshot({ path: `${shots}/arcana-${vp.width}.png`, fullPage: false });
    await gate.getByTestId('day-arcana-face-17').click();
    const bench = page.getByRole('region', { name: 'Weaving bench' });
    await bench.getByText(/Weaves left today 4 of 4 \(INT mod \+ 1\)/).waitFor();
    await page.getByRole('button', { name: 'Scorching Ray', exact: true }).click();
    await page.getByRole('button', { name: 'Shatter', exact: true }).click();
    await bench.getByRole('button', { name: 'Weave' }).click();
    await bench.getByText(/Daylight: you found its recipe/).waitFor();
    await bench.getByText(/Weaves left today 3 of 4/).waitFor();
    if (shots) await page.screenshot({ path: `${shots}/bench-${vp.width}.png`, fullPage: false });
    // Back on the tree it can be learned: the study table is the plan's.
    // Find it by search (Enter opens it), and its node is on the character's map.
    await page.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Tree' }).click();
    await page.getByLabel('Search spells').fill('Daylight');
    await page.getByLabel('Search spells').press('Enter');
    assert.equal(await page.getByRole('button', { name: /^Daylight, Level 3, Can learn/ }).count(), 1, 'Daylight is on the map, ready to learn');
    const panel = page.getByRole('complementary', { name: 'Daylight details' });
    await panel.getByRole('cell', { name: 'With a mentor' }).waitFor();
    const rows = await panel.locator('tbody tr').allInnerTexts();
    assert.deepEqual(rows.map((r) => r.replace(/\s+/g, ' ').trim()), ['Alone 13 250', 'With a text 7 250', 'With a mentor 5 500']);
    if (shots) await page.screenshot({ path: `${shots}/panel-${vp.width}.png` });
    await panel.getByRole('button', { name: 'Start learning' }).click();
    await panel.getByText('Studying started.').waitFor();
    await panel.getByLabel('Downtime days').fill('7');
    await panel.getByRole('button', { name: 'Log study days' }).click();
    // The shared roll prompt: tap the face rolled at the table.
    await panel.getByTestId('final-check-table').click();
    await panel.getByTestId('final-check-face-15').click();
    await panel.getByText(/Daylight is learned!/).waitFor();
    // Cast it from the character page.
    await page.getByRole('button', { name: 'Character' }).click();
    await page.getByRole('listitem').filter({ hasText: 'Daylight' }).getByRole('button', { name: 'Cast' }).click();
    await page.getByText('Cast Daylight for 5 mana.').waitFor();
    if (shots) await page.screenshot({ path: `${shots}/character-${vp.width}.png`, fullPage: true });
    const x = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(x <= 0, `no sideways scroll (${x}px)`);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('e2e ok');
} finally {
  await browser.close();
  srv.kill();
}
