import { poolFor, requiredFor } from './filters.ts';
import { createRng, shuffle } from './rng.ts';
import { ballFor, type Ball } from './scoring.ts';
import { STATS, type Pokemon, type Prompt, type StatKey } from './types.ts';

export interface Target {
  stat: StatKey;
  value: number;
  /** The hidden Pokémon this stat was taken from. */
  source: Pokemon;
}

export interface Puzzle {
  seed: string;
  prompt: Prompt;
  /** Every entry that fits the prompt. Players can search anything, but only these throws count. */
  pool: Pokemon[];
  poolIds: Set<number>;
  required: Pokemon[];
  /** The hidden stat line: one stat from each of six different Pokémon. Only the total is shown. */
  targets: Record<StatKey, Target>;
  targetBst: number;
  /** The random order the game calls out stats in ("HP!", then "Speed!", …). */
  order: StatKey[];
}

/**
 * Puzzles players have already played, frozen so later rule or data changes can't alter them (or their
 * results). Day 1's Attack came from Alolan Golem; when the rule stopped allowing regional forms it became
 * regular Golem, which has the same Attack (120), so the target and every result stay the same.
 */
const FROZEN: Record<string, { order: StatKey[]; sources: Record<StatKey, number> }> = {
  'daily-2026-11-29': {
    order: ['spe', 'def', 'spa', 'atk', 'spd', 'hp'],
    sources: { hp: 322, atk: 76, def: 67, spa: 169, spd: 105, spe: 247 },
  },
};

/**
 * Picks 6 different species from the prompt's pool and takes one stat from each.
 * Because the hidden 6 come from the pool and are all different, a perfect answer always exists.
 */
export function generatePuzzle(seed: string, prompt: Prompt, all: Pokemon[]): Puzzle {
  const rng = createRng(`${seed}:${prompt.id}`);
  const pool = poolFor(prompt, all);
  const required = requiredFor(prompt, pool);
  const poolIds = new Set(pool.map((p) => p.id));

  const frozen = FROZEN[seed];
  if (frozen) {
    const targets = {} as Record<StatKey, Target>;
    for (const stat of STATS) {
      const source = all.find((p) => p.id === frozen.sources[stat])!;
      targets[stat] = { stat, value: source.stats[stat], source };
    }
    const targetBst = STATS.reduce((sum, stat) => sum + targets[stat].value, 0);
    return { seed, prompt, pool, poolIds, required, targets, targetBst, order: frozen.order };
  }

  const hidden = [...required];
  const usedSpecies = new Set(required.map((p) => p.speciesId));
  for (const p of shuffle(pool, rng)) {
    if (hidden.length === STATS.length) break;
    if (usedSpecies.has(p.speciesId)) continue;
    usedSpecies.add(p.speciesId);
    hidden.push(p);
  }
  if (hidden.length < STATS.length) {
    throw new Error(`Prompt "${prompt.id}" has fewer than ${STATS.length} species in its pool`);
  }

  const sources = shuffle(hidden, rng);
  const targets = {} as Record<StatKey, Target>;
  shuffle(STATS, rng).forEach((stat, i) => {
    targets[stat] = { stat, value: sources[i].stats[stat], source: sources[i] };
  });
  const targetBst = STATS.reduce((sum, stat) => sum + targets[stat].value, 0);

  // A separate shuffle, so the call-out order says nothing about the hidden line.
  const order = shuffle(STATS, rng);
  return { seed, prompt, pool, poolIds, required, targets, targetBst, order };
}

// ---- Daily puzzles ----

export const LAUNCH_DATE = '2026-11-29';

/** The daily puzzle changes at midnight US Eastern time (EST/EDT), for every player everywhere. */
export const PUZZLE_TIME_ZONE = 'America/New_York';

/** Today's date in Eastern time, as YYYY-MM-DD. */
export function todayKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PUZZLE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// ---- Holidays ----

export interface Holiday {
  key: string;
  name: string;
  emoji: string;
  /** [month 1–12, day] in the given year. */
  date: (year: number) => [number, number];
}

/** Western (Gregorian) Easter Sunday, by the Anonymous Gregorian algorithm. */
function easter(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return [month, ((h + l - 7 * m + 114) % 31) + 1];
}

/** US Thanksgiving: the fourth Thursday of November. */
function thanksgiving(year: number): [number, number] {
  const firstWeekday = new Date(Date.UTC(year, 10, 1)).getUTCDay(); // 0 = Sunday … 4 = Thursday
  return [11, 1 + ((4 - firstWeekday + 7) % 7) + 21];
}

/** On these dates (Eastern time), the holiday's special rule replaces the normal daily rule. */
export const HOLIDAYS: Holiday[] = [
  { key: 'new-year', name: 'New Year’s Day', emoji: '🎆', date: () => [1, 1] },
  { key: 'valentines', name: 'Valentine’s Day', emoji: '💘', date: () => [2, 14] },
  { key: 'pokemon-day', name: 'Pokémon Day', emoji: '🎉', date: () => [2, 27] },
  { key: 'st-patricks', name: 'St. Patrick’s Day', emoji: '☘️', date: () => [3, 17] },
  { key: 'easter', name: 'Easter', emoji: '🐣', date: easter },
  { key: 'earth-day', name: 'Earth Day', emoji: '🌍', date: () => [4, 22] },
  { key: 'july-4', name: 'Fourth of July', emoji: '🎇', date: () => [7, 4] },
  { key: 'halloween', name: 'Halloween', emoji: '🎃', date: () => [10, 31] },
  { key: 'thanksgiving', name: 'Thanksgiving', emoji: '🦃', date: thanksgiving },
  { key: 'christmas', name: 'Christmas', emoji: '🎄', date: () => [12, 25] },
];

/** The holiday falling on a date (YYYY-MM-DD), if any. */
export function holidayOn(key: string): Holiday | null {
  const [y, m, d] = key.split('-').map(Number);
  return HOLIDAYS.find((h) => {
    const [hm, hd] = h.date(y);
    return hm === m && hd === d;
  }) ?? null;
}

const utcDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Puzzle #1 is launch day. */
export function dayNumber(key: string): number {
  return utcDay(key) - utcDay(LAUNCH_DATE) + 1;
}

/**
 * The order rules are served in, one cycle at a time (no repeats within a cycle). The first cycle
 * starts with the pinned launch rule, then serves every easy rule (one type or one region) so the
 * opening weeks are friendly; later cycles are fully shuffled.
 */
/** Day 1's rule, pinned. */
const LAUNCH_RULE = 'habitat-mountain-cave';

function dailyRotation(cycle: number, allPrompts: Prompt[]): Prompt[] {
  const prompts = allPrompts.filter((p) => !p.holiday); // holiday specials only appear on their holiday
  const rng = createRng(`dexdle-daily-rotation:${cycle}`);
  if (cycle !== 0) return shuffle(prompts, rng);
  const launch = prompts.filter((p) => p.id === LAUNCH_RULE);
  const rest = prompts.filter((p) => p.id !== LAUNCH_RULE);
  return [...launch, ...shuffle(rest.filter((p) => p.easy), rng), ...shuffle(rest.filter((p) => !p.easy), rng)];
}

export function dailyPrompt(key: string, prompts: Prompt[]): Prompt {
  const holiday = holidayOn(key);
  const special = holiday && prompts.find((p) => p.holiday === holiday.key);
  if (special) return special;
  const n = prompts.filter((p) => !p.holiday).length;
  const day = dayNumber(key) - 1;
  return dailyRotation(Math.floor(day / n), prompts)[((day % n) + n) % n];
}

/**
 * Deals the next unlimited rule: one the player hasn't been dealt yet (and never today's daily rule).
 * Once every rule has been seen, the history starts over. Returns the rule and the updated history.
 */
export function nextUnlimitedPrompt(
  prompts: Prompt[],
  seen: Record<string, number>,
  avoid: string[],
  seed: string,
): { prompt: Prompt; seen: Record<string, number> } {
  const allowed = prompts.filter((p) => !p.holiday && !avoid.includes(p.id));
  let fresh = allowed.filter((p) => !(p.id in seen));
  let history = seen;
  if (fresh.length === 0) {
    // Seen them all: start a new round (still avoiding the rule just played and today's daily).
    history = {};
    fresh = allowed;
  }
  const prompt = fresh[Math.floor(createRng(`unlimited-deal:${seed}`)() * fresh.length)];
  return { prompt, seen: { ...history, [prompt.id]: Date.now() } };
}

// ---- Turns ----

/** One Pokémon on the player's team and the stat they chose for it. */
export interface Pick {
  stat: StatKey;
  /** null = the turn timer ran out and the stat was missed (adds nothing). */
  pokemonId: number | null;
}

export interface ScoredPick {
  stat: StatKey;
  pokemon: Pokemon;
  value: number;
  /** The player used the exact Pokémon the hidden line took this stat from (a "shiny find"). */
  jackpot: boolean;
}

export function scorePick(puzzle: Puzzle, pokemon: Pokemon, stat: StatKey): ScoredPick {
  return { stat, pokemon, value: pokemon.stats[stat], jackpot: pokemon.id === puzzle.targets[stat].source.id };
}

export interface Summary {
  total: number;
  /** total - target: positive means over. */
  diff: number;
  ball: Ball;
}

export function summarize(puzzle: Puzzle, scored: ScoredPick[]): Summary {
  const total = scored.reduce((sum, s) => sum + s.value, 0);
  const diff = total - puzzle.targetBst;
  return { total, diff, ball: ballFor(diff) };
}

const missingRequired = (puzzle: Puzzle, team: Pokemon[]) =>
  puzzle.required.filter((r) => !team.some((t) => t.speciesId === r.speciesId));

/**
 * Why throwing this Pokémon fails right now, or null if the throw counts.
 * Players can select any Pokémon; eligibility is only revealed when they throw.
 */
export function throwProblem(
  p: Pokemon,
  puzzle: Puzzle,
  team: Pokemon[],
  turnsLeft = STATS.length - team.length,
): string | null {
  const teammate = team.find((t) => t.speciesId === p.speciesId);
  if (teammate) {
    return teammate.id === p.id
      ? `${p.name} is already on your team.`
      : `${p.name} is already on your team as ${teammate.name}.`;
  }
  if (!puzzle.poolIds.has(p.id)) return `${p.name} doesn’t fit the rule: ${puzzle.prompt.title}.`;
  const missing = missingRequired(puzzle, team);
  if (missing.length >= turnsLeft && !missing.some((r) => r.speciesId === p.speciesId)) {
    return `Your team still needs ${missing.map((m) => m.name).join(' and ')}, so save this slot.`;
  }
  return null;
}

/** Why the team can't be locked in yet, or null if it can. */
export function lockProblem(puzzle: Puzzle, team: Pokemon[]): string | null {
  if (team.length === 0) return 'Catch at least one Pokémon first.';
  const missing = missingRequired(puzzle, team);
  if (missing.length) return `Your team still needs ${missing.map((m) => m.name).join(' and ')}.`;
  return null;
}
