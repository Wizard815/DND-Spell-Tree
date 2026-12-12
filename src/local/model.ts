// The app's own data: a "book" of characters, the world's rule changes,
// imported spells and recipes, all kept on this device. Every function here
// is plain data in, data out (no storage, no React), so the tests run it with
// Node and the backend in ./backend.ts only loads and saves.
import srdFile from '../data/srd-5.2.1-spells.json' with { type: 'json' };
import officialFile from '../data/official-spells.json' with { type: 'json' };
import { costlyOf, fitsComponent, loreHint, matchComponents, weavesFor, weavesPerDay, weave as weaveSpells, weaveReach, weaveTags, weaveWay, type Catalyst, type WeaveSpell, type WeaveWay } from '../engine/weave.ts';
import { bubbleNear, bubbleNeed, bubbleOf, bubbleOpen, makeBubbles, themesOf, type Bubble } from '../engine/bubbles.ts';
import {
  PLAN_COSTS, STUDY_SOURCES, checkSpellRules, complexity, dailyProgress, extraRecipeSpells, finalCheckDC, gradeFinalCheck, highestSpellLevel, isHybrid,
  learnGates, lineMastery, multiclassHighest, multiclassPool, poolFor, quoteCast, resolveRules, scroll as scrollRule, studyCoin, studyDays, studyPoints, upcastCost,
  type CastQuote, type CasterType, type LearnMissing, type SpellRules, type StudySource,
} from '../engine/rules.ts';
import type { BenchState, CheckOut, SpellDetail, Study, StudyPlan, TreeData, TreeSpell, WeaveOutcome } from '../tree/types.ts';

// ---- data ----------------------------------------------------------------------------------------------------

export interface Spell extends SpellDetail {
  classes: string[];
  damageTypes: string[];
  /** A mana cost of its own (else the cost table's). */
  manaCost?: number | null;
}
export interface Known { id: string; how: 'learned' | 'gift' }
export interface LogEntry { at: string; kind: 'cast' | 'mana' | 'rest' | 'study' | 'learn'; note: string; amount?: number }
export interface LocalStudy extends Omit<Study, 'name' | 'perDay' | 'daysLeft'> { createdAt: string }
/** A pair tried on the Weaving bench: what it made (a found recipe) or the hint it gave. */
export interface Weave {
  id: string; a: string; b: string; result: string | null; hint: string; at: string;
  /** Branch sideways ('side') or Reach higher ('up', the default); a third spell for mighty ones; the catalyst laid on; the Arcana total that read a miss. */
  way?: WeaveWay; c?: string | null; cat?: string | null; arcana?: number | null;
  /** A level-up recipe (a is 'pick'). */
  pick?: boolean;
}
/** The day's Arcana roll for the whole bench (weaves and the level-up list), until a long rest. */
export interface DayRoll { d20: number | null; bonus: number; total: number }
export interface CastMemory { turnLeveled: number; surgeUsed: boolean; echo: Record<string, number>; highUsed: string[] }
export type Ability = 'int' | 'wis' | 'cha';

export interface Character {
  id: string;
  name: string;
  className: string;
  level: number;
  castingAbility: Ability;
  /** The spellcasting ability score (INT, WIS or CHA). */
  score: number | null;
  /** The Intelligence score when the casting ability is not INT (weaves a day: INT modifier + 1). */
  intScore?: number | null;
  casterLevels: Partial<Record<Exclude<CasterType, 'none'>, number>>;
  /** Mana now; null means a full pool. */
  mana: number | null;
  abilities: { silent: boolean; dual: boolean };
  /** What they also learn faster, besides their class lists, as the GM set it: class lists, schools or themes ("Divination" for a Sage, "Healing"). */
  affinity?: string[];
  known: Known[];
  studies: LocalStudy[];
  log: LogEntry[];
  cast: CastMemory;
  /** The Weaving bench: every pair tried, and weaves used since the last long rest. */
  weaves?: Weave[];
  weavesUsed?: number;
  /** Tries toward the once-a-day levels since the last long rest. */
  weavesHigh?: number;
  /** Their Arcana bonus (proficiency included); left out, the Intelligence modifier. */
  arcanaBonus?: number | null;
  dayArcana?: DayRoll | null;
  /** The level-up list that came to mind with the day's roll (picks.check): spell ids, and how many were taken from it. */
  pickOffer?: (DayRoll & { ids: string[]; taken: number }) | null;
  /** What the character carries that matters to spells: catalysts for the bench, components for casting ("Diamond (300 gp)"). */
  items?: Item[];
}
export interface Item { id: string; name: string; qty: number; note?: string }

export interface Recipe { result: string; prereqs: string[] }
export interface Line { name: string; spells: string[] }

export interface Book {
  version: 1;
  characters: Character[];
  activeId: string | null;
  /** Only the rules this book changes (the same `spellRules` an Alexandria world stores). */
  rules: unknown;
  costs: number[] | null;
  /** Recipes by spell id. A spell without one is taught by its school (see `recipeFor`). */
  recipes: Recipe[];
  extraSpells: Spell[];
  /** Spell lines. Left null, the lines are the elements in each spell's damage types. */
  lines: Line[] | null;
  /** Spell books turned off at this table ('srd', a book code like 'XGE', or 'homebrew'). Missing means on. */
  sources?: Record<string, boolean>;
}

const SRD = srdFile as unknown as { attribution: string; spells: Spell[] };
export const SRD_ATTRIBUTION = SRD.attribution;
/** Official spells outside the SRD: name, level, school, class lists and book, no rules text. */
const OFFICIAL = officialFile as unknown as { books: Record<string, string>; spells: Spell[] };

/** The spell books a table can turn on or off, with how many spells each adds. */
export function spellSources(b: Book): { id: string; name: string; count: number; on: boolean }[] {
  const on = (id: string) => b.sources?.[id] !== false;
  const count = (code: string) => OFFICIAL.spells.filter((s) => s.source === code).length;
  return [
    { id: 'srd', name: 'SRD 5.2.1 (free, with full text)', count: SRD.spells.length, on: on('srd') },
    ...Object.entries(OFFICIAL.books).map(([id, name]) => ({ id, name, count: count(id), on: on(id) })),
    { id: 'homebrew', name: 'Your own spells (imported)', count: b.extraSpells.length, on: on('homebrew') },
  ];
}
export const ELEMENTS = ['Acid', 'Cold', 'Fire', 'Force', 'Lightning', 'Necrotic', 'Poison', 'Psychic', 'Radiant', 'Thunder'];

export const emptyBook = (): Book => ({ version: 1, characters: [], activeId: null, rules: {}, costs: null, recipes: [], extraSpells: [], lines: null });

let uid = 0;
export const newId = (p: string) => `${p}${Date.now().toString(36)}${(uid++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const now = () => new Date().toISOString();

export function newCharacter(name: string, o: Partial<Character> = {}): Character {
  return {
    id: newId('chr_'), name: name.trim().slice(0, 60) || 'New character', className: '', level: 1, castingAbility: 'int', score: 10, casterLevels: { full: 1 },
    mana: null, abilities: { silent: false, dual: false }, known: [], studies: [], log: [], cast: { turnLeveled: 0, surgeUsed: false, echo: {}, highUsed: [] }, ...o,
  };
}

/** Classes a random character can be: their caster type and casting ability. */
export const CLASSES: { name: string; type: 'full' | 'half' | 'third'; ability: Ability; list: string }[] = [
  { name: 'Wizard', type: 'full', ability: 'int', list: 'Wizard' }, { name: 'Sorcerer', type: 'full', ability: 'cha', list: 'Sorcerer' },
  { name: 'Cleric', type: 'full', ability: 'wis', list: 'Cleric' }, { name: 'Druid', type: 'full', ability: 'wis', list: 'Druid' },
  { name: 'Bard', type: 'full', ability: 'cha', list: 'Bard' }, { name: 'Warlock', type: 'full', ability: 'cha', list: 'Warlock' },
  { name: 'Paladin', type: 'half', ability: 'cha', list: 'Paladin' }, { name: 'Ranger', type: 'half', ability: 'wis', list: 'Ranger' },
  { name: 'Eldritch Knight', type: 'third', ability: 'int', list: 'Wizard' },
];
const FIRST = ['Mira', 'Thorne', 'Ilsa', 'Corvin', 'Wren', 'Dax', 'Selene', 'Orrin', 'Kael', 'Brisa', 'Fenn', 'Yara', 'Lio', 'Maren', 'Tobias', 'Ash'];
const LAST = ['Emberfall', 'Quill', 'Duskwhisper', 'Stormvale', 'Hollow', 'Brightwater', 'Vane', 'Ironleaf', 'Sable', 'Rook'];

/**
 * A random character for trying the app: a class, a level from 1 to 20, a
 * casting score, and spells from the class list that it could have learned.
 * `rnd` is Math.random by default; tests pass their own.
 */
export function randomCharacter(b: Book, rnd: () => number = Math.random): Character {
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const cls = pick(CLASSES);
  const level = 1 + Math.floor(rnd() * 20);
  const c = newCharacter(`${pick(FIRST)} ${pick(LAST)}`, {
    className: cls.name, level, castingAbility: cls.ability, score: 14 + Math.floor(rnd() * 7) - (level < 4 ? 1 : 0),
    casterLevels: { [cls.type]: level },
  });
  c.abilities.silent = rnd() < 0.25;
  const top = highest(c);
  const pool = spells(b).filter((s) => s.classes?.includes(cls.list) && s.level <= top);
  const shuffled = pool.map((s) => ({ s, k: rnd() })).sort((x, y) => x.k - y.k).map((x) => x.s);
  const cantrips = top >= 0 ? shuffled.filter((s) => s.level === 0).slice(0, 3 + Math.floor(rnd() * 2)) : [];
  const want = Math.min(pool.length, 2 + level + Math.floor(rnd() * 3));
  const leveled = shuffled.filter((s) => s.level > 0).slice(0, want);
  c.known = [...cantrips, ...leveled].map((s) => ({ id: s.id, how: 'learned' as const }));
  return c;
}

// ---- reading the book ----------------------------------------------------------------------------------------

export function spells(b: Book): Spell[] {
  const on = (id: string) => b.sources?.[id] !== false;
  const out = new Map<string, Spell>();
  if (on('srd')) for (const s of SRD.spells) out.set(s.id, s);
  for (const s of OFFICIAL.spells) if (on(String(s.source))) out.set(s.id, s);
  if (on('homebrew')) for (const s of b.extraSpells) out.set(s.id, s);
  return [...out.values()];
}
export const spellMap = (b: Book) => new Map(spells(b).map((s) => [s.id, s]));
export const rulesOf = (b: Book): SpellRules => resolveRules(b.rules);
export const costsOf = (b: Book): number[] => b.costs ?? PLAN_COSTS;
export const active = (b: Book): Character | null => b.characters.find((c) => c.id === b.activeId) ?? b.characters[0] ?? null;

/** A spell's lines: the book's own lines, else the elements of its damage types. */
export function linesOf(b: Book, s: Spell): string[] {
  if (b.lines) return b.lines.filter((l) => l.spells.includes(s.id)).map((l) => l.name);
  return [...new Set((s.damageTypes ?? []).filter((d) => ELEMENTS.includes(d)))].sort();
}

const hasCaster = (c: Character) => Object.values(c.casterLevels).some((x) => (x ?? 0) > 0);
export const poolMax = (c: Character, r: SpellRules) => (hasCaster(c) ? multiclassPool(c.casterLevels, r) : poolFor('full', c.level, r));
export const highest = (c: Character) => (hasCaster(c) ? multiclassHighest(c.casterLevels) : highestSpellLevel('full', c.level));
export const manaNow = (c: Character, r: SpellRules) => c.mana ?? poolMax(c, r);
export const proficiency = (level: number) => 2 + Math.floor((Math.max(1, Math.min(20, level)) - 1) / 4);
export const mod = (score: number | null) => (score === null ? 0 : Math.floor((score - 10) / 2));
export const checkBonus = (c: Character) => mod(c.score) + proficiency(c.level);

/** The school bubbles of the book's spells (learning.bubbles); null when the rules have them off. */
export interface Bubbles { list: Bubble[]; of: Map<string, Bubble>; byId: Map<string, Bubble> }
export function bubblesOf(b: Book): Bubbles | null {
  const r = rulesOf(b);
  if (!r.learning.bubbles?.on) return null;
  const list = makeBubbles(spells(b).map((s) => ({ id: s.id, name: s.name, level: s.level, school: s.school || 'Others', lines: linesOf(b, s), text: s.text ?? '' })), r.learning.bubbles.size);
  return { list, of: bubbleOf(list), byId: new Map(list.map((x) => [x.id, x])) };
}

// ---- the Weaving bench (learning.weave) ------------------------------------------------------------------------

/** The weave rules, or null when the bench is off. */
export const weaveRulesOf = (b: Book) => { const w = rulesOf(b).learning.weave; return w?.on ? w : null; };
const weaveSpell = (b: Book, s: Spell): WeaveSpell => ({ id: s.id, name: s.name, level: s.level, school: s.school || 'Others', lines: linesOf(b, s), text: s.text ?? '', cost: weaveRulesOf(b)?.catalyst !== false && (s as any).materialCost ? costlyOf((s as any).material, (s as any).materialConsumed, rulesOf(b).components?.minGp)[0] ?? null : null });

/** Add an item the character carries (or more of one with the same name). */
export function addItem(c: Character, name: string, qty = 1, note = ''): Item {
  const nm = name.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!nm) throw new Error('Name the item');
  c.items ??= [];
  const cur = c.items.find((x) => x.name.toLowerCase() === nm.toLowerCase());
  if (cur) { cur.qty += Math.max(1, Math.floor(qty)); return cur; }
  const it: Item = { id: newId('it_'), name: nm, qty: Math.max(1, Math.floor(qty)), ...(note ? { note } : {}) };
  c.items.push(it);
  return it;
}
export function removeItem(c: Character, itemId: string, qty = Infinity) {
  const it = (c.items ?? []).find((x) => x.id === itemId);
  if (!it) throw new Error('Item not found');
  it.qty -= Math.min(it.qty, qty);
  if (it.qty <= 0) c.items = (c.items ?? []).filter((x) => x.id !== itemId);
}
/** The character's Intelligence score: the casting score for an INT caster, else the one set for it; null when unknown. */
export const intOf = (c: Character): number | null => (c.castingAbility === 'int' ? c.score : c.intScore ?? null);
/**
 * The gold-cost components for casting (rules.components.costly, worth minGp+): a matching item must be carried for each
 * one (Clone: the diamond and the vessel), and each one the spell consumes is used up.
 */
export function castComponent(b: Book, c: Character, s: Spell): { name: string; used: boolean } | null {
  const r = rulesOf(b);
  if (!r.components?.costly || !(s as any).materialCost) return null;
  const cs = costlyOf((s as any).material, (s as any).materialConsumed, r.components.minGp);
  if (!cs.length) return null;
  const m = matchComponents(cs, c.items ?? []);
  if (!m.ok) throw new Error(`${s.name} needs ${m.missing.what} worth ${m.missing.gp.toLocaleString('en-US')}+ GP to cast (mana does not stand in for it)`);
  const used = m.picks.filter((p) => p.c.consumed);
  for (const p of used) removeItem(c, p.item.id, 1);
  return { name: (used.length ? used : m.picks).map((p) => p.item.name).join(', '), used: used.length > 0 };
}
const pairKey = (a: string, b: string, way: WeaveWay = 'up', c: string | null = null) => `${[a, b, ...(c ? [c] : [])].sort().join('+')}${way === 'side' ? '@side' : ''}`;
const keyOf = (x: Weave) => pairKey(x.a, x.b, x.way ?? 'up', x.c ?? null);
/** The pair that found a spell's recipe for this character (the first one), if any. */
export const foundRecipe = (c: Character, spellId: string) => (c.weaves ?? []).find((w) => w.result === spellId) ?? null;

/** The Arcana bonus: the character's own number when set, else the Intelligence modifier. */
export const arcanaOf = (c: Character): { bonus: number; proficient: boolean; from: 'sheet' | 'int' } => {
  if (typeof c.arcanaBonus === 'number' && Number.isFinite(c.arcanaBonus)) return { bonus: c.arcanaBonus, proficient: false, from: 'sheet' };
  const int = intOf(c);
  return { bonus: int === null ? 0 : Math.floor((int - 10) / 2), proficient: false, from: 'int' };
};
const d20Here = () => 1 + Math.floor(Math.random() * 20);
/** The day's Arcana roll, taken now when there is none: `d20` the face rolled at the table, else rolled here; `bonus` theirs for this roll. */
function dayRoll(c: Character, o: { d20?: number | null; bonus?: number | null } = {}): DayRoll {
  if (c.dayArcana) return c.dayArcana;
  const face = o.d20;
  if (face !== undefined && face !== null && !(Number.isInteger(face) && face >= 1 && face <= 20)) throw new Error('d20 must be the face the die showed, 1 to 20');
  const own = typeof o.bonus === 'number' && Number.isInteger(o.bonus) && o.bonus >= -10 && o.bonus <= 30;
  const bonus = own ? o.bonus! : arcanaOf(c).bonus;
  const d20 = typeof face === 'number' ? face : d20Here();
  c.dayArcana = { d20, bonus, total: d20 + bonus };
  log(c, { kind: 'study', note: `Today's Arcana roll for the bench: d20 ${d20} + ${bonus} = ${d20 + bonus}${own && bonus !== arcanaOf(c).bonus ? ' (bonus set by the player)' : ''}` });
  return c.dayArcana;
}

/** Spells a weave or a pick could still give: not known, not found, no recipe teaches it, above the open levels. */
function weavePool(b: Book, c: Character, openLevel: number): Spell[] {
  const seen = new Set([...c.known.map((k) => k.id), ...(c.weaves ?? []).map((x) => x.result).filter((x): x is string => !!x)]);
  return spells(b).filter((s) => s.level > openLevel && !seen.has(s.id) && !b.recipes.some((r) => r.result === s.id));
}
/** Free recipes earned (perLevel for each level past 1, plus atStart) and taken. */
function picksOf(b: Book, c: Character) {
  const p = weaveRulesOf(b)?.picks;
  if (!p?.on) return null;
  const cl = c.casterLevels ?? {};
  const lvl = Math.max(1, (cl.full ?? 0) + Math.floor((cl.half ?? 0) / 2) + Math.floor((cl.third ?? 0) / 3) || c.level || 1);
  const earned = Math.max(0, p.atStart + p.perLevel * (lvl - 1));
  const used = (c.weaves ?? []).filter((x) => x.pick).length;
  const cast = highest(c);
  const cap = p.maxLevel > 0 ? Math.min(cast, p.maxLevel) : cast;
  return { mode: p.mode, from: p.from ?? 'near', cap, earned, used, left: Math.max(0, earned - used), level: lvl };
}
/** The spells a level-up recipe may give: up to the cap and (from 'near') sharing a school or theme with one they know. */
function pickPool(b: Book, c: Character, cap: number, from: 'near' | 'any'): WeaveSpell[] {
  const w = weaveRulesOf(b)!;
  const pool = weavePool(b, c, w.openLevel).filter((s) => s.level <= cap).map((s) => weaveSpell(b, s));
  if (from === 'any') return pool;
  const all = spellMap(b);
  const known = c.known.map((k) => all.get(k.id)).filter((x): x is Spell => !!x).map((s) => weaveTags(weaveSpell(b, s)));
  const schools = new Set(known.map((k) => k.school));
  const themes = new Set(known.map((k) => k.theme).filter((x): x is string => !!x));
  return pool.filter((t) => { const g = weaveTags(t); return schools.has(g.school) || (!!g.theme && themes.has(g.theme)); });
}
/** Draw a level-up list with the day's roll: counts[tier] spells at random from what a pick may give (picks.check, mode 'pick'). */
function drawOffer(b: Book, c: Character, r: DayRoll, redraw = false) {
  const w = weaveRulesOf(b);
  const chk = w?.picks?.on && w.picks.mode === 'pick' ? w.picks.check : null;
  const pk = picksOf(b, c);
  if (!w || !chk?.on || !pk || pk.left < 1) return null;
  const tier = (w.lore?.dcs ?? [10, 15, 20, 25]).filter((x) => r.total >= x).length;
  const count = Math.max(1, chk.counts[Math.min(tier, chk.counts.length - 1)] ?? 3);
  const pool = pickPool(b, c, pk.cap, pk.from).map((t) => t.id);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  c.pickOffer = { ...r, ids: pool.slice(0, count), taken: 0 };
  const all = spellMap(b);
  log(c, { kind: 'study', note: `Level-up recipes${redraw ? ', a new list' : ''}: ${c.pickOffer.ids.length} came to mind (Arcana ${r.total}): ${c.pickOffer.ids.map((x) => all.get(x)?.name ?? x).join(', ')}` });
  return c.pickOffer;
}

export function benchState(b: Book, c: Character): BenchState {
  const w = weaveRulesOf(b);
  const all = spellMap(b);
  const nm = (id: string) => all.get(id)?.name ?? id;
  const known = new Set(c.known.map((k) => k.id));
  const used = c.weavesUsed ?? 0;
  const list = c.weaves ?? [];
  const perDay = w ? weavesPerDay(w, intOf(c)) : 0;
  const picks = (() => {
    const pk = picksOf(b, c);
    if (!pk || !w) return null;
    const all_ = pk.left > 0 && pk.mode !== 'random' ? pickPool(b, c, pk.cap, pk.from).map((t) => t.id) : [];
    const chk = pk.mode === 'pick' && w.picks.check?.on ? w.picks.check : null;
    const offer = chk && pk.left > 0 ? c.pickOffer ?? null : null;
    const left_ = offer ? offer.ids.filter((x) => all_.includes(x)) : [];
    return { ...pk, options: chk ? left_ : all_, ...(chk ? { check: { ability: 'arcana', bonus: arcanaOf(c).bonus, counts: chk.counts, dcs: w.lore?.dcs ?? [10, 15, 20, 25], pool: all_.length, offer: offer && left_.length ? { d20: offer.d20, bonus: offer.bonus, total: offer.total, shown: left_.length, taken: offer.taken } : null } } : {}) };
  })();
  return {
    on: !!w, sideways: w?.sideways !== false, perRest: perDay ?? 0, limit: w?.limit ?? 'int', used, left: w ? (perDay ? Math.max(0, perDay - used) : null) : 0, step: w?.step ?? 1, openLevel: w?.openLevel ?? 0, cap: highest(c),
    mana: !!w?.mana, manaNow: manaNow(c, rulesOf(b)), costs: costsOf(b), catalyst: w?.catalyst !== false, items: w?.catalyst !== false ? (c.items ?? []).map((x) => ({ ...x })) : [],
    found: list.filter((x) => x.result).map((x) => (x.pick
      ? { id: x.id, a: x.hint || 'Level-up recipe', b: '', pick: true, spellId: x.result!, name: nm(x.result!), level: all.get(x.result!)?.level ?? 0, learned: known.has(x.result!), at: x.at }
      : { id: x.id, a: nm(x.a), b: nm(x.b), aId: x.a, bId: x.b, ...(x.c ? { c: nm(x.c), cId: x.c } : {}), catalyst: x.cat ?? null, at: x.at, spellId: x.result!, name: nm(x.result!), level: all.get(x.result!)?.level ?? 0, learned: known.has(x.result!), way: x.way ?? 'up' })),
    tried: list.filter((x) => !x.result).map((x) => ({ id: x.id, a: nm(x.a), b: nm(x.b), ...(x.c ? { c: nm(x.c) } : {}), hint: x.hint, at: x.at, way: x.way ?? 'up', catalyst: x.cat ?? null, arcana: x.arcana ?? null })),
    mighty: w && w.mighty?.on !== false ? { from: w.mighty?.from ?? 9, names: w.mighty?.names !== false } : null,
    cost: w?.cost ?? null, highUsed: c.weavesHigh ?? 0,
    picks,
    lore: w && w.lore?.on !== false ? { ...arcanaOf(c), dcs: w.lore?.dcs ?? [10, 15, 20, 25], today: c.dayArcana ?? null } : null,
  };
}

/** The day's Arcana roll, taken first on the bench; draws the level-up list when there is none yet or one was picked from. */
export function dayArcanaAt(b: Book, c: Character, o: { d20?: number | null; bonus?: number | null }): { bench: BenchState } {
  const w = weaveRulesOf(b);
  if (!w || w.lore?.on === false) throw new Error('The bench takes no Arcana roll here');
  if (c.dayArcana) throw new Error("Today's Arcana roll is already made; a new one after a long rest");
  const day = dayRoll(c, o);
  if (!c.pickOffer || c.pickOffer.taken > 0) drawOffer(b, c, day, !!c.pickOffer);
  return { bench: benchState(b, c) };
}

/** The level-up list with the day's roll: drawn only when there is none yet or nothing on it is left to take. */
export function pickRollAt(b: Book, c: Character, o: { d20?: number | null; bonus?: number | null }): { bench: BenchState } {
  const w = weaveRulesOf(b);
  const chk = w?.picks?.on && w.picks.mode === 'pick' ? w.picks.check : null;
  if (!w || !chk?.on) throw new Error('Level-up picks need no roll here');
  const pk = picksOf(b, c)!;
  if (pk.left < 1) throw new Error(`No level-up recipes left: ${pk.earned} earned by level ${pk.level}, ${pk.used} taken`);
  const avail = new Set(pickPool(b, c, pk.cap, pk.from).map((t) => t.id));
  if (c.pickOffer && c.pickOffer.ids.some((x) => avail.has(x))) throw new Error(c.pickOffer.taken > 0 ? 'Weave to draw a new list: pick from this one until then' : 'Pick from the spells that came to mind');
  drawOffer(b, c, dayRoll(c, o), !!c.pickOffer);
  return { bench: benchState(b, c) };
}

/** Take a level-up recipe: `spellId` (mode 'pick'), `tag` a school or theme (mode 'theme'), or nothing (mode 'random'). */
export function pickAt(b: Book, c: Character, o: { spellId?: string; tag?: string; catalyst?: string | null }): { result: { spellId: string; name: string; level: number }; bench: BenchState } {
  const w = weaveRulesOf(b);
  if (!w?.picks?.on) throw new Error('Level-up recipes are off');
  const pk = picksOf(b, c)!;
  if (pk.left < 1) throw new Error(`No level-up recipes left: ${pk.earned} earned by level ${pk.level}, ${pk.used} taken`);
  let catalyst: Catalyst | null = null;
  if (o.catalyst) { const it = (c.items ?? []).find((x) => x.id === o.catalyst); if (!it) throw new Error('That item is not one this character carries'); catalyst = it; }
  const pool = pickPool(b, c, pk.cap, pk.from);
  const fine = (t: WeaveSpell) => !t.cost || fitsComponent(t.cost, catalyst);
  let got: WeaveSpell | undefined;
  if (w.picks.mode === 'pick') {
    const sp = spellMap(b).get(String(o.spellId ?? ''));
    if (!sp) throw new Error('Pick a spell');
    got = pool.find((t) => t.id === sp.id);
    if (w.picks.check?.on) {
      if (!c.pickOffer) throw new Error('Roll first: the check shows which spells come to mind');
      if (!c.pickOffer.ids.includes(sp.id)) throw new Error(`${sp.name} is not on the list that came to mind`);
    }
    if (!got) throw new Error(`${sp.name} can't be picked: it must be a spell they can cast (level ${pk.cap} or lower, above the open levels) that they don't know or have a recipe for yet${pk.from === 'near' ? ', sharing a school or theme with a spell they know' : ''}`);
    if (!fine(got)) throw new Error(`${got.name} wants ${got.cost!.what} worth ${got.cost!.gp.toLocaleString('en-US')}+ GP laid on the bench as a catalyst`);
  } else {
    const tag = String(o.tag ?? '').trim().toLowerCase();
    if (w.picks.mode === 'theme' && !tag) throw new Error('Pick a school or a theme');
    const inTag = w.picks.mode === 'theme' ? pool.filter((t) => { const g = weaveTags(t); return g.school.toLowerCase() === tag || (g.theme ?? '').toLowerCase() === tag; }) : pool;
    const ok = inTag.filter(fine);
    if (!ok.length) throw new Error(inTag.length ? 'Every spell left there wants a costly catalyst on the bench' : 'Nothing left to learn there at a level they can cast');
    got = ok[Math.floor(Math.random() * ok.length)];
  }
  if (w.picks.mode === 'pick' && w.picks.check?.on && c.pickOffer) { c.pickOffer.ids = c.pickOffer.ids.filter((x) => x !== got!.id); c.pickOffer.taken += 1; }
  c.weaves ??= [];
  c.weaves.push({ id: newId('wv_'), a: 'pick', b: `pick:${pk.used + 1}:${got.id}`, result: got.id, hint: `Level-up recipe${w.picks.mode === 'theme' ? ` (${o.tag})` : w.picks.mode === 'random' ? ' (random)' : ''}`, at: now(), pick: true });
  log(c, { kind: 'study', note: `Level-up recipe: ${got.name}${catalyst ? ` with ${catalyst.name}` : ''}` });
  return { result: { spellId: got.id, name: got.name, level: got.level }, bench: benchState(b, c) };
}

/**
 * Weave known spells: Reach higher (a level up) or Branch sideways (the level of the higher of the two), with a third
 * spell for the mighty ones. A pair that found a recipe gives it again for free; a miss is read with the day's Arcana roll.
 */
export function weaveAt(b: Book, c: Character, aId: string, bId: string, catalystId: string | null = null, wayIn: WeaveWay = 'up', cId: string | null = null, o: { d20?: number | null; bonus?: number | null } = {}): WeaveOutcome {
  const w = weaveRulesOf(b);
  if (!w) throw new Error('The Weaving bench is off');
  const all = spellMap(b);
  const known = new Set(c.known.map((k) => k.id));
  const get = (id: string) => { const s = all.get(id); if (!s || !known.has(id)) throw new Error(`${s?.name ?? 'That spell'} is not one this character knows`); return s; };
  const [a, bb] = [get(aId), get(bId)];
  const t3 = cId ? get(cId) : null;
  if (a.id === bb.id || (t3 && (t3.id === a.id || t3.id === bb.id))) throw new Error('Lay different spells on the bench');
  const way: WeaveWay = w.sideways === false ? 'up' : weaveWay(wayIn);
  c.weaves ??= [];
  const key = pairKey(a.id, bb.id, way, t3?.id ?? null);
  const before = c.weaves.find((x) => !x.pick && keyOf(x) === key);
  if (before?.result) return { again: true, way, result: { spellId: before.result, name: all.get(before.result)?.name ?? before.result, level: all.get(before.result)?.level ?? 0 }, hint: before.hint, bench: benchState(b, c) };
  const perDay = weavesPerDay(w, intOf(c));
  const usedNow = c.weavesUsed ?? 0;
  if (perDay && usedNow >= perDay) throw new Error(`No weaves left today: ${perDay} a day${w.limit !== 'fixed' && intOf(c) !== null ? ' (INT modifier + 1)' : ''}, back on a long rest`);
  const cap = highest(c);
  // A try toward a high level uses 2 weaves (all of them, for a character with fewer), and the highest once a day.
  const reach = weaveReach(a, bb, cap, w, way);
  const spend = perDay ? Math.min(perDay, weavesFor(reach, w.cost)) : weavesFor(reach, w.cost);
  const high = !!w.cost && reach >= w.cost.oncePerDayFrom;
  if (perDay && usedNow + spend > perDay) throw new Error(`A weave toward level ${reach} takes ${spend} weaves; you have ${perDay - usedNow} left today`);
  if (high && (c.weavesHigh ?? 0) >= 1) throw new Error(`One weave toward level ${w.cost!.oncePerDayFrom} or higher a day: try again after a long rest`);
  let catalyst: Catalyst | null = null;
  if (catalystId) { const it = (c.items ?? []).find((x) => x.id === catalystId); if (!it) throw new Error('That item is not one this character carries'); catalyst = it; }
  // The weave's price: the mana of a spell of the level it reaches (nothing when only open levels are in reach).
  const price = w.mana && reach > w.openLevel ? costsOf(b)[reach] ?? 0 : 0;
  const have = manaNow(c, rulesOf(b));
  if (price && have < price) throw new Error(`Not enough mana: weaving toward level ${reach} costs ${price}, you have ${have}. Weave after a long rest.`);
  const pool = weavePool(b, c, w.openLevel).map((s) => weaveSpell(b, s));
  const out = weaveSpells(weaveSpell(b, a), weaveSpell(b, bb), pool, cap, w, catalyst, way, t3 ? weaveSpell(b, t3) : null, w.mighty ?? null);
  // The day's Arcana roll reads a miss: the better the roll, the more it tells.
  const day = w.lore?.on !== false ? dayRoll(c, o) : null;
  let lore: WeaveOutcome['lore'] = null;
  let hint = out.hint ?? '';
  if (!out.result && day) {
    const told = loreHint(out.hint, out.near, day.total, w.lore?.dcs ?? [10, 15, 20, 25]);
    lore = { d20: day.d20, bonus: day.bonus, total: day.total, tier: told.tier };
    hint = told.hint;
  }
  c.weavesUsed = usedNow + spend;
  if (high) c.weavesHigh = (c.weavesHigh ?? 0) + 1;
  if (price) c.mana = have - price;
  const row: Weave = { id: before?.id ?? newId('wv_'), a: a.id, b: bb.id, ...(t3 ? { c: t3.id } : {}), way, cat: catalyst?.name ?? null, arcana: lore?.total ?? null, result: out.result?.id ?? null, hint, at: now() };
  if (before) Object.assign(before, row); else c.weaves.push(row);
  const withC = catalyst ? ` with ${catalyst.name}` : '';
  const names = `${a.name} + ${bb.name}${t3 ? ` + ${t3.name}` : ''}${withC}`;
  log(c, { kind: 'study', ...(price ? { amount: -price } : {}), note: `${way === 'side' ? '(sideways) ' : ''}${out.result ? `Wove ${names}: found the recipe of ${out.result.name}` : `Wove ${names}: nothing (${hint})`}${price ? ` (${price} mana)` : ''}` });
  // A weave draws a new level-up list once a pick was taken from the last one (or there is none yet).
  if (day && (!c.pickOffer || c.pickOffer.taken > 0)) drawOffer(b, c, day, !!c.pickOffer);
  const wantsThird = !out.result && out.near?.kind === 'third' && (!lore || lore.tier >= 2);
  return { again: false, way, lore, wantsThird, spent: spend, mana: price, result: out.result ? { spellId: out.result.id, name: out.result.name, level: out.result.level } : null, hint, bench: benchState(b, c) };
}

/**
 * What teaches a spell: a recipe the book has for it, else its school. With
 * the school, the spells counted for the tier gate are the known spells of
 * the same school or of the same lines.
 */
export function recipeFor(b: Book, s: Spell, all: Map<string, Spell>, known: Set<string>): { id: string; prereqs: string[]; levels: number[]; missingSpells: string[]; byName: string[] } {
  const rc = b.recipes.find((x) => x.result === s.id);
  if (rc) {
    return {
      id: `recipe:${s.id}`, prereqs: rc.prereqs, byName: rc.prereqs.map((p) => all.get(p)?.name ?? p),
      levels: rc.prereqs.filter((p) => known.has(p)).map((p) => all.get(p)?.level ?? 0),
      missingSpells: rc.prereqs.filter((p) => !known.has(p)).map((p) => all.get(p)?.name ?? p),
    };
  }
  const lines = new Set(linesOf(b, s));
  const kin = [...known].map((k) => all.get(k)).filter((k): k is Spell => !!k && k.id !== s.id && (k.school === s.school || linesOf(b, k).some((l) => lines.has(l))));
  return { id: `school:${s.school}`, prereqs: kin.map((k) => k.id), byName: [`${s.school} spells${lines.size ? ` or ${[...lines].join(' or ')} spells` : ''}`], levels: kin.map((k) => k.level), missingSpells: [] };
}

export function gateText(m: LearnMissing): string {
  switch (m.kind) {
    case 'gate': return `know ${m.need} spell${m.need === 1 ? '' : 's'} of its school or lines${m.from === 'cantrip' ? ' that are cantrips' : m.from === 'below' ? ' one level lower' : ''} (knows ${m.have})`;
    case 'arcana': return `an Arcana check, DC ${m.dc}, to start`;
    case 'ability': return `spellcasting ability ${m.need} (has ${m.have ?? 'not set'})`;
    case 'level': return `able to cast level ${m.spellLevel} spells (can cast up to ${m.highest})`;
    case 'pool': return `a mana pool of ${m.need} (has ${m.have})`;
    case 'source': return `study it ${m.allowed.map((s) => (s === 'alone' ? 'alone' : `with a ${s}`)).join(' or ')}`;
    case 'research': return 'a research project (the DM decides)';
    case 'mastery': return `${m.line} mastery ${m.need} (has ${m.have})`;
    case 'bubble': return `learn ${m.name}`;
  }
}

export function studyPlan(b: Book, c: Character, spellId: string, source: StudySource = 'alone', lab = false, bubbles: Bubbles | null | undefined = undefined): StudyPlan {
  const all = spellMap(b);
  const s = all.get(spellId);
  if (!s) throw new Error('Spell not found');
  const r = rulesOf(b);
  const costs = costsOf(b);
  const known = new Set(c.known.map((k) => k.id));
  const rc = recipeFor(b, s, all, known);
  // The Weaving bench: a spell no recipe teaches is learned once its recipe is found (or it is at an open level).
  const wv = rc.id.startsWith('school:') ? weaveRulesOf(b) : null;
  const found = wv ? foundRecipe(c, s.id) : null;
  const wOpen = !!wv && !found && s.level <= wv.openLevel;
  if (wv) {
    rc.id = found ? `weave:${found.id}` : 'weave:open';
    rc.byName = [found ? `${all.get(found.a)?.name ?? found.a} + ${all.get(found.b)?.name ?? found.b}` : s.level === 0 ? 'open: cantrips need no weave' : `open: level ${s.level} spells need no weave`];
    rc.levels = found ? [found.a, found.b].map((x) => all.get(x)?.level ?? 0) : [];
  }
  // Taught by its school: with bubbles, its bubble opens once a spell in the one before it is known.
  const bs = rc.id.startsWith('school:') && !wv ? (bubbles === undefined ? bubblesOf(b) : bubbles) : null;
  const bub = (() => {
    const x = bs?.of.get(s.id);
    if (!bs || !x) return null;
    return { b: x, parent: x.parent ? bs.byId.get(x.parent) ?? null : null, need: x.parent ? bubbleNeed(x, bs.byId) : '', open: bubbleOpen(x, bs.byId, known) };
  })();
  if (bub) { rc.id = `bubble:${bub.b.id}`; rc.byName = [bub.parent ? bub.need : `${s.school}: open from the start`]; }
  const lines = linesOf(b, s);
  const hybrid = isHybrid(lines);
  const cx = complexity(s.level, costs, s.manaCost ?? null);
  const needed = studyPoints(cx, { hybrid, extraSpells: rc.id.startsWith('recipe:') ? extraRecipeSpells(rc.prereqs.length, s.level, r) : 0, ownClass: ownClass(b, c, s.id) }, r);
  const missing: string[] = [];
  if (known.has(s.id)) missing.push('already known');
  for (const m of rc.missingSpells) missing.push(`know ${m}`);
  if (wv && !found && !wOpen) {
    missing.push('weave it first: find its recipe on the Weaving bench');
    if (s.level > highest(c)) missing.push(gateText({ kind: 'level', spellLevel: s.level, highest: highest(c) }));
  }
  const mastery = lineMastery(c.known, (id) => { const k = all.get(id); return k ? linesOf(b, k) : []; }, r);
  let arcanaDC: number | null = null;
  for (const g of learnGates({
    // A woven recipe is its own gate: weaving it took the spells the count gate would ask for.
    bubble: bub ? { open: bub.open, parent: bub.need } : wv ? { open: true, parent: '' } : undefined,
    spellLevel: s.level, castCost: upcastCost(s.level, s.level, costs, r, s.manaCost ?? null), knownRecipeLevels: rc.levels, highest: highest(c), casterLevel: c.level,
    abilityScore: c.score, poolMax: poolMax(c, r), source, research: false, arcanaPassed: false,
    hybridMastery: hybrid ? Object.fromEntries(lines.map((l) => [l, mastery[l] ?? 0])) : undefined,
  }, r)) {
    if (g.kind === 'arcana') arcanaDC = g.dc; else missing.push(gateText(g));
  }
  const gate = r.learning.gates[Math.max(0, Math.min(9, s.level))];
  const coin = studyCoin(cx, source, r);
  return {
    spellId: s.id, name: s.name, level: s.level, recipe: { id: rc.id, prereqs: rc.byName }, source, lab, hybrid, missing: [...new Set(missing)], canStart: missing.length === 0, arcanaDC, needed,
    ...(wv ? { weave: { found: !!found, from: found ? [all.get(found.a)?.name ?? found.a, all.get(found.b)?.name ?? found.b] : [], open: wOpen } } : {}),
    perDay: dailyProgress(source, lab, r),
    days: Object.fromEntries(STUDY_SOURCES.map((x) => [x, gate.sources.includes(x) ? studyDays(needed, 0, dailyProgress(x, lab, r)) : null])) as StudyPlan['days'],
    materials: coin.materials, mentorFee: coin.mentorFee,
    gold: Object.fromEntries(STUDY_SOURCES.map((x) => { const g = studyCoin(cx, x, r); return [x, g.materials + g.mentorFee]; })) as StudyPlan['gold'],
    finalDC: finalCheckDC(s.level, r), checkBonus: checkBonus(c), scrollPoints: scrollRule(s.level, needed, r).points,
    bubble: bub ? { id: bub.b.id, name: bub.b.name, open: bub.open, parent: bub.parent ? bub.need : null } : null,
  };
}

/**
 * Whether a character learns a spell faster (learning.classDiscount): on their own class list ("Wizard",
 * "Wizard 6 / Paladin 4"), or on what the GM added for them (affinity: class lists, schools, themes).
 */
export function ownClass(b: Book, c: Character | null | undefined, spellId: string): boolean {
  const text = String(c?.className ?? '').toLowerCase();
  const s = spellMap(b).get(spellId);
  const onClass = !!text.trim() && !!s && (s.classes ?? []).some((x) => { const w = String(x).toLowerCase().replace(/[^a-z ]/g, ''); return !!w && new RegExp(`\\b${w}\\b`).test(text); });
  if (onClass) return true;
  if (s && c?.affinity?.length) {
    const want = new Set(c.affinity.map((x) => x.trim().toLowerCase()));
    const th = themesOf({ id: s.id, name: s.name, level: s.level, school: s.school || 'Others', lines: linesOf(b, s), text: s.text ?? '' });
    return [...(s.classes ?? []), s.school ?? '', ...th].some((x) => want.has(String(x).toLowerCase()));
  }
  return !!text.trim() && !!s && (s.classes ?? []).some((x) => { const w = String(x).toLowerCase().replace(/[^a-z ]/g, ''); return !!w && new RegExp(`\\b${w}\\b`).test(text); });
}

export function studyView(b: Book, x: LocalStudy, c?: Character | null): Study {
  const r = rulesOf(b);
  const per = dailyProgress(x.source, x.lab, r);
  const { createdAt: _c, ...rest } = x;
  return { ...rest, name: spellMap(b).get(x.spellId)?.name ?? x.spellId, perDay: per, daysLeft: studyDays(x.needed, x.banked, per) };
}

/** Every spell, by school (Others last), hybrids apart, each with its status for this character. */
export function tree(b: Book, c: Character | null): TreeData {
  const all = spells(b);
  const wv = weaveRulesOf(b);
  const bs = wv ? null : bubblesOf(b);
  const knownIds = new Set((c?.known ?? []).map((k) => k.id));
  const known = new Map((c?.known ?? []).map((k) => [k.id, k.how]));
  const open = new Map((c?.studies ?? []).filter((x) => x.status !== 'learned').map((x) => [x.spellId, x]));
  const out: TreeSpell[] = all.map((s) => {
    const lines = linesOf(b, s);
    const how = known.get(s.id);
    const st = open.get(s.id);
    let status: TreeSpell['status'];
    let missing: string[] = [];
    let from: string[] = [];
    if (how) status = how === 'gift' ? 'gift' : 'known';
    else if (st) status = st.status === 'stopped' ? 'stopped' : 'studying';
    else if (!c) status = 'dark';
    else {
      const p = studyPlan(b, c, s.id, 'alone', false, bs);
      missing = p.missing;
      from = p.recipe?.prereqs ?? [];
      if (p.weave) {
        // The Weaving bench: a spell shows once its recipe is found, or at an open level; the rest stay dark.
        status = !p.weave.found && !p.weave.open ? 'dark' : p.canStart ? 'learn' : 'locked';
        return { id: s.id, name: s.name, level: s.level, school: s.school || 'Others', lines, hybrid: isHybrid(lines), status, missing, from: p.weave.from };
      }
      // Dark until the character is near it: a spell above what they can cast, a recipe with none of its spells known,
      // or a bubble two or more steps away (nothing that opens it is open either).
      const bb = p.bubble ? bs?.byId.get(p.bubble.id) : undefined;
      const far = s.level > highest(c) + 1 || (p.recipe?.id.startsWith('recipe:') && b.recipes.find((x) => x.result === s.id)!.prereqs.every((q) => !known.has(q)))
        || (!!bb && !bubbleNear(bb, bs!.byId, knownIds));
      status = p.canStart ? 'learn' : far ? 'dark' : 'locked';
    }
    const bid = !b.recipes.some((x) => x.result === s.id) ? bs?.of.get(s.id)?.id : undefined;
    return { id: s.id, name: s.name, level: s.level, school: s.school || 'Others', lines, hybrid: isHybrid(lines), status, missing, from, ...(bid ? { bubble: bid } : {}), ...(st ? { study: { id: st.id, banked: st.banked, needed: st.needed } } : {}) };
  });
  const flat = out.filter((x) => !x.hybrid);
  const names = [...new Set(flat.map((x) => x.school))].sort((a, b2) => (a === 'Others' ? 1 : b2 === 'Others' ? -1 : a.localeCompare(b2)));
  const counts = Object.fromEntries(['known', 'gift', 'studying', 'stopped', 'learn', 'locked', 'hidden', 'dark'].map((k) => [k, out.filter((x) => x.status === k).length]));
  return { engine: true, schools: names.map((name) => ({ name, spells: flat.filter((x) => x.school === name) })), hybrids: out.filter((x) => x.hybrid), counts, ...(c ? { studyDays: c.studies.reduce((t, x) => t + (x.days ?? 0), 0) } : {}), ...(bs ? { bubbles: bs.list } : {}), ...(wv ? { weave: true } : {}) };
}

// ---- changing a character (each returns what changed; the caller saves the book) -----------------------------

const log = (c: Character, e: Omit<LogEntry, 'at'>) => { c.log.unshift({ at: now(), ...e }); if (c.log.length > 500) c.log.length = 500; };
const findStudy = (c: Character, sid: string) => { const x = c.studies.find((s) => s.id === sid); if (!x) throw new Error('Study not found'); return x; };
const openStudy = (c: Character, spellId: string) => c.studies.find((x) => x.spellId === spellId && x.status !== 'learned') ?? null;

export function startStudy(b: Book, c: Character, spellId: string, o: { source: StudySource; lab: boolean; scroll: boolean; arcana?: number; anyway?: boolean }): Study {
  const p = studyPlan(b, c, spellId, o.source, o.lab);
  if (!p.canStart && !o.anyway) throw new Error(`Not yet: ${p.missing.join('; ')}`);
  const cur = openStudy(c, spellId);
  if (o.anyway && !cur) log(c, { kind: 'study', note: `DM: may study ${p.name} without its requirements${p.missing.length ? ` (${p.missing.join('; ')})` : ''}` });
  if (p.arcanaDC !== null && !cur && !o.anyway) {
    if (o.arcana === undefined || !Number.isFinite(o.arcana)) throw new Error(`Starting needs an Arcana check, DC ${p.arcanaDC}`);
    if (o.arcana < p.arcanaDC) { log(c, { kind: 'study', note: `Arcana ${o.arcana} vs ${p.arcanaDC}: not yet able to study ${p.name}` }); throw new Error(`The Arcana check failed (${o.arcana} vs DC ${p.arcanaDC}). Try again after a long rest.`); }
  }
  if (cur) {
    Object.assign(cur, { source: p.source, lab: p.lab, needed: p.needed, materials: p.materials, mentorFee: p.mentorFee, status: cur.banked >= p.needed ? 'ready' : 'studying' });
    log(c, { kind: 'study', note: `Back to studying ${p.name} (${p.source})` });
    return studyView(b, cur, c);
  }
  const banked = o.scroll ? Math.min(p.needed, p.scrollPoints) : 0;
  const x: LocalStudy = {
    id: newId('stu_'), spellId, source: p.source, lab: p.lab, needed: p.needed, banked, pendingDays: 0, days: 0, materials: p.materials, mentorFee: p.mentorFee,
    scrollHelp: o.scroll, status: banked >= p.needed ? 'ready' : 'studying', waitLongRest: false, attempts: 0, lastCheck: '', createdAt: now(),
  };
  c.studies.push(x);
  log(c, { kind: 'study', note: `Started studying ${p.name} (${p.source}${p.lab ? ', lab' : ''}${o.scroll ? ', with a scroll' : ''}): ${p.needed} points, ${p.materials + p.mentorFee} gp` });
  return studyView(b, x, c);
}

export function studyDaysLog(b: Book, c: Character, sid: string, n: number): Study {
  const x = findStudy(c, sid);
  if (x.status !== 'studying') throw new Error(x.status === 'ready' ? 'The study is complete: roll the final check' : `This study is ${x.status}`);
  if (!Number.isInteger(n) || n < 1 || n > 365) throw new Error('Days must be 1 to 365');
  x.banked = Math.min(x.needed, x.banked + n * dailyProgress(x.source, x.lab, rulesOf(b)));
  x.days += n;
  if (x.banked >= x.needed) x.status = 'ready';
  log(c, { kind: 'study', note: `${n} downtime day${n === 1 ? '' : 's'} studying ${spellMap(b).get(x.spellId)?.name ?? x.spellId}` });
  return studyView(b, x, c);
}

export function finalCheck(b: Book, c: Character, sid: string, d20?: number, roll: () => number = () => 1 + Math.floor(Math.random() * 20)): CheckOut {
  const x = findStudy(c, sid);
  if (x.status !== 'ready') throw new Error(x.status === 'studying' ? `Study first: ${x.banked} of ${x.needed} points` : `This study is ${x.status}`);
  if (x.waitLongRest) throw new Error('The last check failed: try again after a long rest');
  const die = d20 ?? roll();
  if (!Number.isInteger(die) || die < 1 || die > 20) throw new Error('d20 must be 1 to 20');
  const s = spellMap(b).get(x.spellId);
  const bonus = checkBonus(c);
  const out = gradeFinalCheck(die, bonus, s?.level ?? 0, x.banked, x.materials, rulesOf(b));
  x.attempts += 1;
  x.lastCheck = out.outcome;
  if (out.learned) {
    x.status = 'learned';
    if (!c.known.some((k) => k.id === x.spellId)) c.known.push({ id: x.spellId, how: 'learned' });
  } else {
    x.banked = out.banked;
    x.status = out.banked >= x.needed ? 'ready' : 'studying';
    x.waitLongRest = true;
  }
  log(c, { kind: out.learned ? 'learn' : 'study', note: `Final check for ${s?.name}: d20 ${die} + ${bonus} = ${out.total} vs DC ${out.dc}: ${out.outcome}` });
  return { ...out, d20: die, bonus, study: studyView(b, x, c) };
}

/** DM: give a spell outright. It is known as a gift; an open study of it ends. */
export function giveSpell(b: Book, c: Character, spellId: string): void {
  const s = spellMap(b).get(spellId);
  if (!s) throw new Error('No such spell');
  if (c.known.some((k) => k.id === spellId)) throw new Error(`${c.name} already knows ${s.name}`);
  c.known.push({ id: spellId, how: 'gift' });
  c.studies = c.studies.filter((x) => x.spellId !== spellId || x.status === 'learned');
  log(c, { kind: 'learn', note: `Given by the DM: ${s.name}` });
}

export function scrollCast(b: Book, c: Character, sid: string): Study {
  const x = findStudy(c, sid);
  if (!x.scrollHelp) throw new Error('This study has no scroll');
  const lose = x.status === 'learned' ? 0 : scrollRule(spellMap(b).get(x.spellId)?.level ?? 0, x.needed, rulesOf(b)).points;
  x.scrollHelp = false;
  x.banked = Math.max(0, x.banked - lose);
  if (x.status !== 'learned' && x.status !== 'stopped') x.status = x.banked >= x.needed ? 'ready' : 'studying';
  log(c, { kind: 'study', note: `Cast the scroll${lose ? `: ${lose} study points of its help are lost` : ''}` });
  return studyView(b, x, c);
}

export function stopStudy(b: Book, c: Character, sid: string): Study {
  const x = findStudy(c, sid);
  if (x.status === 'learned') throw new Error('Already learned');
  x.status = 'stopped';
  log(c, { kind: 'study', note: `Paused studying (${x.banked} of ${x.needed} points kept)` });
  return studyView(b, x, c);
}

export function quote(b: Book, c: Character, spellId: string, at?: number): CastQuote & { spell: Spell } {
  const s = spellMap(b).get(spellId);
  if (!s) throw new Error('Spell not found');
  if (!c.known.some((k) => k.id === spellId)) throw new Error(`${c.name} does not know ${s.name}`);
  const r = rulesOf(b);
  const lv = at ?? s.level;
  if (s.level > 0 && lv > highest(c)) throw new Error(`${c.name} casts spells of level ${highest(c)} or lower`);
  const max = poolMax(c, r);
  const q = quoteCast({ level: s.level, manaCost: s.manaCost ?? null }, lv, {
    mana: manaNow(c, r), max, characterLevel: c.level, leveledThisTurn: c.cast.turnLeveled, surgeUsed: c.cast.surgeUsed,
    echoCount: c.cast.echo[s.id] ?? 0, highUsed: c.cast.highUsed.includes(s.id),
  }, costsOf(b), r);
  return { ...q, spell: s };
}

export function cast(b: Book, c: Character, spellId: string, at?: number, silent = false): CastQuote & { spell: Spell; component?: { name: string; used: boolean } | null } {
  if (silent && !c.abilities.silent) throw new Error('Silent casting is an ability the DM grants');
  const q = quote(b, c, spellId, at);
  if (!q.allowed) throw new Error(q.reasons.join('; '));
  const r = rulesOf(b);
  const comp = castComponent(b, c, q.spell);
  c.mana = q.manaAfter;
  if (q.spell.level > 0) {
    c.cast.turnLeveled += 1;
    if (q.surge) c.cast.surgeUsed = true;
    c.cast.echo[spellId] = (c.cast.echo[spellId] ?? 0) + 1;
    if (r.highLevelLimit.on && q.castLevel >= r.highLevelLimit.fromLevel && !c.cast.highUsed.includes(spellId)) c.cast.highUsed.push(spellId);
  }
  log(c, { kind: 'cast', amount: -q.cost, note: `${q.spell.name}${q.castLevel > q.spell.level ? ` at level ${q.castLevel}` : ''}${q.surge ? ' (surge)' : ''}${silent ? ' (silent)' : ''}${comp?.used ? ` (used ${comp.name})` : ''}` });
  return { ...q, component: comp };
}

export function newTurn(c: Character) { c.cast.turnLeveled = 0; }

export function rest(b: Book, c: Character, kind: 'short' | 'long') {
  const r = rulesOf(b);
  c.cast.turnLeveled = 0;
  c.cast.surgeUsed = false;
  c.cast.echo = {};
  if (kind === 'long') {
    c.cast.highUsed = [];
    c.mana = null;
    for (const x of c.studies) x.waitLongRest = false;
    c.weavesUsed = 0;
    c.weavesHigh = 0;
    c.dayArcana = null;
  }
  log(c, { kind: 'rest', note: kind === 'long' ? `Long rest: mana full (${poolMax(c, r)})` : 'Short rest' });
}

/** A change of mana with a reason (a potion, a feature), never above the pool. */
export function changeMana(b: Book, c: Character, o: { delta?: number; set?: number }, note: string) {
  const r = rulesOf(b);
  const max = poolMax(c, r);
  const cur = manaNow(c, r);
  const want = o.set !== undefined ? o.set : cur + (o.delta ?? 0);
  if (!Number.isFinite(want)) throw new Error('Enter a number');
  const next = Math.max(0, Math.min(max, Math.round(want)));
  c.mana = next === max ? null : next;
  log(c, { kind: 'mana', amount: next - cur, note: note.trim() || 'Changed by hand' });
  return next;
}

// ---- import and export -------------------------------------------------------------------------------------

/**
 * Bring in an Alexandria spell rules profile (format `alexandria-spell-rules`):
 * its spellRules and cost table, lines and recipes, by spell name. Names this
 * book has no spell for are listed back.
 */
export function importProfile(b: Book, raw: unknown): { lines: number; recipes: number; missing: string[] } {
  const p = (typeof raw === 'string' ? JSON.parse(raw) : raw) as any;
  if (!p || typeof p !== 'object') throw new Error('Not a profile');
  if (p.format && p.format !== 'alexandria-spell-rules') throw new Error(`This is a ${p.format} file, not a spell rules profile`);
  const byName = new Map(spells(b).map((s) => [s.name.toLowerCase(), s.id]));
  const ids = new Set(spells(b).map((s) => s.id));
  const missing: string[] = [];
  const find = (n: string) => { const v = ids.has(n) ? n : byName.get(String(n).toLowerCase()); if (!v) missing.push(String(n)); return v; };
  if (p.settings?.spellRules !== undefined) { checkSpellRules(p.settings.spellRules); }
  const recipes: Recipe[] = [];
  for (const rc of Array.isArray(p.recipes) ? p.recipes : []) {
    const result = find(rc.result);
    const prereqs = (Array.isArray(rc.prereqs) ? rc.prereqs : []).map(find).filter(Boolean) as string[];
    if (result && prereqs.length) recipes.push({ result, prereqs });
  }
  const lines: Line[] = (Array.isArray(p.lines) ? p.lines : []).map((l: any) => ({ name: String(l.name).slice(0, 40), spells: (Array.isArray(l.spells) ? l.spells : []).map(find).filter(Boolean) }));
  if (p.settings?.spellRules !== undefined) b.rules = p.settings.spellRules;
  if (Array.isArray(p.settings?.spellManaCosts) && p.settings.spellManaCosts.length === 10) b.costs = p.settings.spellManaCosts.map(Number);
  if (recipes.length) b.recipes = recipes;
  if (lines.length) b.lines = lines;
  return { lines: lines.length, recipes: recipes.length, missing: [...new Set(missing)] };
}

/** Spells from an Alexandria spell export or a plain list in the same format. */
export function importSpells(b: Book, raw: unknown): number {
  const p = (typeof raw === 'string' ? JSON.parse(raw) : raw) as any;
  const list = Array.isArray(p) ? p : Array.isArray(p?.spells) ? p.spells : null;
  if (!list) throw new Error('No spells in this file');
  let n = 0;
  for (const s of list) {
    if (!s || typeof s.name !== 'string' || !Number.isInteger(s.level) || s.level < 0 || s.level > 9) continue;
    const id = typeof s.id === 'string' && s.id ? s.id : `custom:${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const spell: Spell = { ...s, id, school: s.school || 'Others', classes: Array.isArray(s.classes) ? s.classes : [], damageTypes: Array.isArray(s.damageTypes) ? s.damageTypes : [] };
    b.extraSpells = [...b.extraSpells.filter((x) => x.id !== id), spell];
    n++;
  }
  return n;
}

/** Make sure a loaded book has every field (an older save, or a file from elsewhere). */
export function normalizeBook(raw: unknown): Book {
  const b = { ...emptyBook(), ...(raw && typeof raw === 'object' ? (raw as object) : {}) } as Book;
  b.characters = (Array.isArray(b.characters) ? b.characters : []).map((c) => ({ ...newCharacter(c?.name ?? ''), ...c, cast: { ...newCharacter('').cast, ...(c?.cast ?? {}) }, abilities: { ...{ silent: false, dual: false }, ...(c?.abilities ?? {}) } }));
  try { checkSpellRules(b.rules); } catch { b.rules = {}; }
  return b;
}
