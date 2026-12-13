import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addItem, benchState, cast, changeMana, dayArcanaAt, emptyBook, pickAt, pickRollAt, weaveAt, finalCheck, importProfile, newCharacter, rest, scrollCast, spells, startStudy, stopStudy, studyDaysLog, studyPlan, tree } from '../src/local/model.ts';

// These tests use the school paths and bubbles; the Weaving bench (on by default) has its own test at the end.
const pathBook = () => ({ ...emptyBook(), rules: { learning: { weave: { on: false } } } });
const wizard = () => newCharacter('Mira', { level: 5, casterLevels: { full: 5 }, score: 16, castingAbility: 'int' });

test('Model: the SRD ships, every spell is on the tree, a new character sees cantrips to learn', () => {
  const b = pathBook();
  assert.equal(spells(b).length, 526, 'the SRD and the official books (facts only)');
  const c = wizard();
  const t = tree(b, c);
  const all = [...t.schools.flatMap((g) => g.spells), ...t.hybrids];
  assert.equal(all.length, 526);
  // Bubbles of about four, every spell in one.
  assert.ok(t.bubbles!.every((x) => x.spells.length >= 1 && x.spells.length <= 5));
  assert.equal(t.bubbles!.reduce((n, x) => n + x.spells.length, 0), 526);
  // A table can turn books off.
  const lean = { ...pathBook(), sources: { PHB: false, PHB24: false, XGE: false, TCE: false, FTD: false, EGW: false, SCC: false, AI: false, AAG: false, BMT: false } };
  assert.equal(spells(lean).length, 339);
  assert.ok(t.schools.some((g) => g.name === 'Evocation'));
  assert.ok(t.hybrids.length > 0, 'spells with two elements sit apart');
  assert.equal(all.find((s) => s.id === 'srd:fire-bolt')!.status, 'learn', 'cantrips have no gate');
  assert.equal(all.find((s) => s.id === 'srd:wish')!.status, 'dark', 'far above what she can cast');
});

test('Model: the study table for a 3rd-level spell is 13 / 7 / 5 days, 250 / 250 / 500 gold', () => {
  const b = pathBook();
  const c = wizard();
  c.known.push({ id: 'srd:scorching-ray', how: 'learned' }, { id: 'srd:shatter', how: 'learned' });
  const p = studyPlan(b, c, 'srd:fireball', 'text');
  assert.deepEqual(p.missing, []);
  assert.deepEqual([p.days, p.gold, p.needed, p.finalDC, p.checkBonus], [{ alone: 13, text: 7, mentor: 5 }, { alone: 250, text: 250, mentor: 500 }, 13, 15, 6]);
  // Any class may study it; on their own class list it needs 25% fewer points (learning.classDiscount).
  const own = { ...c, className: 'Wizard' };
  assert.deepEqual(studyPlan(b, own, 'srd:fireball', 'text').days, { alone: 10, text: 5, mentor: 4 });
  assert.deepEqual(studyPlan(b, { ...c, className: 'Cleric' }, 'srd:fireball', 'text').days, { alone: 13, text: 7, mentor: 5 }, 'no penalty off the list');
  const none = studyPlan(b, wizard(), 'srd:fireball');
  assert.match(none.missing.join(), /^learn /);
});

test('Model: a known spell opens the rest of its own bubble, even when the bubble before it is unknown', () => {
  const b = pathBook();
  const c = wizard();
  const pick = tree(b, c).bubbles!.find((x) => x.level === 2 && x.spells.length >= 2 && !x.links?.length)!;
  c.known.push({ id: pick.spells[0], how: 'gift' });
  const all = (() => { const t = tree(b, c); return [...t.schools.flatMap((g) => g.spells), ...t.hybrids]; })();
  const mine = all.filter((s) => pick.spells.slice(1).includes(s.id));
  assert.ok(mine.length >= 1 && mine.every((s) => s.status === 'learn'), mine.map((s) => `${s.name}: ${s.status}`).join(', '));
});

test('Model: spells of a theme bubble together, the rest stand alone, and healing crosses schools', () => {
  const t = tree(pathBook(), wizard());
  const bs = t.bubbles!;
  const alone = bs.filter((x) => x.spells.length === 1).length;
  assert.ok(alone > bs.length / 2, `${alone} of ${bs.length} stand alone`);
  assert.ok(bs.some((x) => x.theme === 'Fire' && x.spells.length > 1), 'fire bubbles');
  assert.ok(bs.some((x) => x.theme === 'Healing' && x.links?.length), 'healing paths cross schools');
});

test('Model: study, fail, long rest, learn; the scroll; pause and resume', () => {
  const b = pathBook();
  const c = wizard();
  c.known.push({ id: 'srd:scorching-ray', how: 'learned' }, { id: 'srd:shatter', how: 'learned' });
  let s = startStudy(b, c, 'srd:fireball', { source: 'text', lab: false, scroll: false });
  assert.deepEqual([s.banked, s.daysLeft], [0, 7]);
  s = studyDaysLog(b, c, s.id, 7);
  assert.equal(s.status, 'ready');
  const fail = finalCheck(b, c, s.id, 2);
  assert.deepEqual([fail.outcome, fail.study.banked, fail.study.waitLongRest], ['fail', 13, true]);
  assert.throws(() => finalCheck(b, c, s.id, 20), /after a long rest/);
  rest(b, c, 'long');
  const ok = finalCheck(b, c, s.id, 12);
  assert.equal(ok.learned, true);
  assert.ok(c.known.some((k) => k.id === 'srd:fireball'));
  assert.equal(tree(b, c).schools.find((g) => g.name === 'Evocation')!.spells.find((x) => x.id === 'srd:fireball')!.status, 'known');
  // A scroll: a quarter of the points, lost if cast first.
  c.known.push({ id: 'srd:misty-step', how: 'gift' });
  const sc = startStudy(b, c, 'srd:lightning-bolt', { source: 'alone', lab: false, scroll: true });
  assert.equal(sc.banked, 3);
  assert.equal(scrollCast(b, c, sc.id).banked, 0);
  studyDaysLog(b, c, sc.id, 2);
  assert.equal(stopStudy(b, c, sc.id).status, 'stopped');
  const again = startStudy(b, c, 'srd:lightning-bolt', { source: 'mentor', lab: false, scroll: false });
  assert.deepEqual([again.id, again.banked, again.status], [sc.id, 2, 'studying']);
});

test('Model: casting spends mana with the limits, silent casting needs the ability, mana changes are capped', () => {
  const b = pathBook();
  const c = wizard();
  c.known.push({ id: 'srd:fireball', how: 'learned' });
  assert.equal(cast(b, c, 'srd:fireball').manaAfter, 22);
  assert.equal(cast(b, c, 'srd:fireball').surge, true, 'the second leveled spell this turn is a surge');
  assert.throws(() => cast(b, c, 'srd:fireball', undefined, true), /Silent casting/);
  rest(b, c, 'short');
  c.abilities.silent = true;
  assert.equal(cast(b, c, 'srd:fireball', undefined, true).cost, 5, 'a short rest clears echo strain; silent costs nothing extra');
  assert.equal(changeMana(b, c, { delta: 100 }, 'Potion'), 27);
  assert.equal(c.log[0].note, 'Potion');
});

test('Model: an Alexandria profile brings its recipes and lines by name', () => {
  const b = pathBook();
  const r = importProfile(b, { format: 'alexandria-spell-rules', settings: { spellRules: { upcastSurcharge: 0 } }, lines: [{ name: 'Fire', spells: ['Fire Bolt', 'Fireball', 'Nope'] }], recipes: [{ result: 'Fireball', prereqs: ['Fire Bolt', 'Burning Hands'] }] });
  assert.deepEqual(r, { lines: 1, recipes: 1, missing: ['Nope'] });
  const p = studyPlan(b, wizard(), 'srd:fireball');
  assert.deepEqual(p.recipe!.prereqs, ['Fire Bolt', 'Burning Hands']);
  assert.ok(p.missing.includes('know Fire Bolt'));
});

test('Model: the GM can set what a character learns faster: class lists, schools or themes', () => {
  const b = pathBook();
  const c = { ...wizard(), className: 'Fighter' };
  const base = studyPlan(b, c, 'srd:revivify').needed;
  const healer = { ...c, affinity: ['Healing'] };
  assert.ok(studyPlan(b, healer, 'srd:revivify').needed < base, 'a theme');
  assert.ok(studyPlan(b, { ...c, affinity: ['Abjuration'] }, 'srd:counterspell').needed < studyPlan(b, c, 'srd:counterspell').needed, 'a school');
  assert.equal(studyPlan(b, healer, 'srd:counterspell').needed, studyPlan(b, c, 'srd:counterspell').needed, 'nothing else changes');
});

test('Model: the Weaving bench finds a recipe from two known spells, then it is studied; weaves come back on a long rest', () => {
  const b = emptyBook();
  const c = newCharacter('Jess', { level: 3, casterLevels: { full: 3 }, score: 16, castingAbility: 'int' });
  const id = (n: string) => spells(b).find((s) => s.name === n)!.id;
  c.known.push({ id: id('Magic Missile'), how: 'learned' }, { id: id('Scorching Ray'), how: 'learned' }, { id: id('Fire Bolt'), how: 'learned' });
  // Cantrips and 1st level are open; anything higher is dark until found.
  const t0 = tree(b, c);
  assert.equal(t0.weave, true);
  assert.equal(t0.bubbles, undefined);
  const all0 = [...t0.schools.flatMap((g) => g.spells), ...t0.hybrids];
  assert.equal(all0.find((s) => s.name === 'Shield')!.status, 'learn');
  assert.ok(all0.filter((s) => s.level >= 2 && s.status !== 'known').every((s) => s.status === 'dark'));
  assert.match(studyPlan(b, c, id('Shatter')).missing.join(), /Weaving bench/);
  // One weave: a 2nd-level spell (no higher than they cast), its recipe kept.
  const bench0 = benchState(b, c);
  assert.deepEqual([bench0.left, bench0.cap, bench0.perRest], [4, 2, 4]);
  // Weaves a day: INT modifier + 1 (INT 16: 4), at least 1; a cleric uses the Intelligence set for them, else the fixed 4.
  assert.equal(benchState(b, newCharacter('Cleric', { castingAbility: 'wis', score: 18, intScore: 8 })).perRest, 1);
  assert.equal(benchState(b, newCharacter('Cleric', { castingAbility: 'wis', score: 18, intScore: 14 })).perRest, 3);
  assert.equal(benchState(b, newCharacter('Cleric', { castingAbility: 'wis', score: 18 })).perRest, 4);
  const w = weaveAt(b, c, id('Magic Missile'), id('Scorching Ray'));
  assert.ok(w.result && w.result.level === 2, `wove ${w.result?.name}`);
  assert.equal(w.bench.left, 3);
  assert.deepEqual([w.mana, w.bench.manaNow], [3, bench0.manaNow! - 3], 'a weave costs the mana of a level 2 spell, the level it reaches');
  const again = weaveAt(b, c, id('Scorching Ray'), id('Magic Missile'));
  assert.equal(again.again, true);
  assert.equal(again.result!.spellId, w.result!.spellId);
  assert.equal(again.bench.left, 3, 'the same pair again costs nothing');
  const p = studyPlan(b, c, w.result!.spellId);
  assert.equal(p.weave!.found, true);
  assert.deepEqual(p.weave!.from.sort(), ['Magic Missile', 'Scorching Ray']);
  assert.ok(p.canStart, p.missing.join('; '));
  const found = [...tree(b, c).schools.flatMap((g) => g.spells), ...tree(b, c).hybrids].find((s) => s.id === w.result!.spellId)!;
  assert.equal(found.status, 'learn');
  // Errors: a spell not known, the same spell twice, out of weaves; a long rest gives them back.
  assert.throws(() => weaveAt(b, c, id('Magic Missile'), id('Fireball')), /not one this character knows/);
  assert.throws(() => weaveAt(b, c, id('Magic Missile'), id('Magic Missile')), /different spells/);
  c.weavesUsed = 4;
  assert.throws(() => weaveAt(b, c, id('Fire Bolt'), id('Magic Missile')), /No weaves left/);
  rest(b, c, 'long');
  assert.equal(benchState(b, c).left, 4);
  // A miss gives a hint and may be tried again.
  const m = weaveAt(b, c, id('Fire Bolt'), id('Magic Missile'));
  if (!m.result) { assert.ok(m.hint.length > 0); assert.equal(benchState(b, c).tried.length, 1); }
  // Off: the bench says so, and the tree goes back to bubbles.
  const off = pathBook();
  assert.equal(benchState(off, c).on, false);
  assert.throws(() => weaveAt(off, c, id('Fire Bolt'), id('Magic Missile')), /off/);
});

test('Model: a weave needs mana; a gold-cost spell takes a catalyst on the bench, and casting uses its component', () => {
  const b = emptyBook();
  const id = (n: string) => spells(b).find((s) => s.name === n)!.id;
  const c = newCharacter('Oren', { level: 5, casterLevels: { full: 5 }, score: 16, castingAbility: 'wis' });
  c.known.push({ id: id('Revivify'), how: 'learned' }, { id: id('Identify'), how: 'learned' }, { id: id('Fire Bolt'), how: 'learned' }, { id: id('Thunderwave'), how: 'learned' });
  c.mana = 2;
  assert.throws(() => weaveAt(b, c, id('Fire Bolt'), id('Thunderwave')), /Not enough mana: weaving toward level 2 costs 3/);
  rest(b, c, 'long');
  // Casting: Revivify needs a diamond worth 300+ GP and uses it up; Identify needs a pearl and keeps it.
  assert.throws(() => cast(b, c, id('Revivify')), /Revivify needs diamond worth 300\+ GP/);
  addItem(c, 'Small diamond (50 gp)');
  assert.throws(() => cast(b, c, id('Revivify')), /needs diamond/, 'a diamond worth too little');
  addItem(c, 'Diamond (300 gp)');
  addItem(c, 'Pearl');
  const rv = cast(b, c, id('Revivify'));
  assert.deepEqual(rv.component, { name: 'Diamond (300 gp)', used: true });
  assert.equal(c.items!.some((x) => x.name === 'Diamond (300 gp)'), false, 'used up');
  rest(b, c, 'long');
  assert.equal(cast(b, c, id('Identify')).component!.used, false);
  assert.equal(c.items!.find((x) => x.name === 'Pearl')!.qty, 1, 'kept');
  // The bench lists the items; one laid on it is kept.
  const pearl = benchState(b, c).items!.find((x) => x.name === 'Pearl')!;
  weaveAt(b, c, id('Identify'), id('Revivify'), pearl.id);
  assert.equal(c.items!.find((x) => x.name === 'Pearl')!.qty, 1);
  assert.throws(() => weaveAt(b, c, id('Fire Bolt'), id('Identify'), 'it_nope'), /not one this character carries/);
  // A table can turn components off.
  const off = { ...emptyBook(), rules: { components: { costly: false } } };
  assert.equal(cast(off, c, id('Revivify')).component, null);
});

test('Model: offline bench: Branch sideways stays at the level, the day Arcana roll reads a miss, level-up recipes from a rolled list', (t) => {
  // The level-up list is drawn at random and the pick changes what a weave can find
  // (some finds want a catalyst), so the draw is seeded to keep the test the same each run.
  let seed = 7;
  t.mock.method(Math, 'random', () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; });
  const b = emptyBook();
  const id = (n: string) => spells(b).find((s) => s.name === n)!.id;
  const c = newCharacter('Mira', { level: 5, casterLevels: { full: 5 }, score: 16, castingAbility: 'int' });
  c.known.push({ id: id('Scorching Ray'), how: 'learned' }, { id: id('Shatter'), how: 'learned' });
  // The day's Arcana roll first: the face from the table plus the INT modifier (+3), once until a long rest.
  const d = dayArcanaAt(b, c, { d20: 12 });
  assert.deepEqual(d.bench.lore!.today, { d20: 12, bonus: 3, total: 15 });
  assert.throws(() => dayArcanaAt(b, c, { d20: 5 }), /already made/);
  // Level 5 earns 4 level-up recipes; the roll (15: tier 2) brought 4 spells to mind, all near what she knows.
  const pk = d.bench.picks!;
  assert.deepEqual([pk.earned, pk.left, pk.options!.length], [4, 4, 4]);
  assert.throws(() => pickRollAt(b, c, {}), /Pick from the spells that came to mind/);
  const got = pickAt(b, c, { spellId: pk.options![0] });
  assert.equal(got.result.spellId, pk.options![0]);
  assert.equal(got.bench.picks!.left, 3);
  assert.equal(got.bench.found.filter((f) => f.pick).length, 1);
  assert.throws(() => pickAt(b, c, { spellId: id('Wish') }), /not on the list/);
  // Up reaches level 3, sideways stays at level 2; each way is its own try of the pair.
  const up = weaveAt(b, c, id('Scorching Ray'), id('Shatter'), null, 'up');
  const side = weaveAt(b, c, id('Scorching Ray'), id('Shatter'), null, 'side');
  if (up.result) assert.equal(up.result.level, 3);
  if (side.result) assert.equal(side.result.level, 2);
  assert.equal(side.again, false, 'sideways is a new try');
  assert.equal(side.way, 'side');
  if (!side.result) { assert.equal(side.lore!.total, 15, 'a miss is read with the day roll'); }
  assert.equal(benchState(b, c).used, 2);
  // A long rest: weaves and the day roll come back.
  rest(b, c, 'long');
  const after = benchState(b, c);
  assert.deepEqual([after.used, after.lore!.today], [0, null]);
});
