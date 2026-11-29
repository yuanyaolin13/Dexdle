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
 * Picks 6 different species from the prompt's pool and takes one stat from each.
 * Because the hidden 6 come from the pool and are all different, a perfect answer always exists.
 */
export function generatePuzzle(seed: string, prompt: Prompt, all: Pokemon[]): Puzzle {
  const rng = createRng(`${seed}:${prompt.id}`);
  const pool = poolFor(prompt, all);
  const required = requiredFor(prompt, pool);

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
  const poolIds = new Set(pool.map((p) => p.id));
  return { seed, prompt, pool, poolIds, required, targets, targetBst, order };
}

// ---- Daily puzzles ----

export const LAUNCH_DATE = '2026-11-29';

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const utcDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Puzzle #1 is launch day. */
export function dayNumber(key: string): number {
  return utcDay(key) - utcDay(LAUNCH_DATE) + 1;
}

/** Walks a fixed shuffle of the prompt list, so no prompt repeats until every one has been used. */
export function dailyPrompt(key: string, prompts: Prompt[]): Prompt {
  const rotation = shuffle(prompts, createRng('dexdle-daily-rotation-2026-11-29'));
  const n = rotation.length;
  return rotation[(((dayNumber(key) - 1) % n) + n) % n];
}

export function unlimitedPrompt(seed: string, prompts: Prompt[]): Prompt {
  return prompts[Math.floor(createRng(`unlimited:${seed}`)() * prompts.length)];
}

// ---- Turns ----

/** One Pokémon on the player's team and the stat they chose for it. */
export interface Pick {
  stat: StatKey;
  pokemonId: number;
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
export function throwProblem(p: Pokemon, puzzle: Puzzle, team: Pokemon[]): string | null {
  const teammate = team.find((t) => t.speciesId === p.speciesId);
  if (teammate) {
    return teammate.id === p.id
      ? `${p.name} is already on your team.`
      : `${p.name} is already on your team as ${teammate.name}.`;
  }
  if (!puzzle.poolIds.has(p.id)) return `${p.name} doesn’t fit the rule: ${puzzle.prompt.title}.`;
  const slotsLeft = STATS.length - team.length;
  const missing = missingRequired(puzzle, team);
  if (missing.length >= slotsLeft && !missing.some((r) => r.speciesId === p.speciesId)) {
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
