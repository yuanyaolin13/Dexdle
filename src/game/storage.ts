import { POKEMON_BY_ID } from './data.ts';
import type { Pick, Puzzle } from './puzzle.ts';

// Progress lives in localStorage, keyed by seed, so a refresh doesn't lose (or reroll) a game.

interface SavedGame {
  promptId: string;
  picks: Pick[];
  /** The player pressed "Lock in" (or filled all six stats). */
  locked: boolean;
}

export interface Progress {
  picks: Pick[];
  locked: boolean;
}

const gameKey = (seed: string) => `dexdle:game:${seed}`;
const UNLIMITED_KEY = 'dexdle:unlimited';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or disabled (private mode): the game still works, it just won't persist.
  }
}

/** Saved progress for this puzzle, dropped if it no longer fits it (e.g. prompts.json changed). */
export function loadProgress(puzzle: Puzzle): Progress {
  const empty = { picks: [], locked: false };
  const saved = read<SavedGame>(gameKey(puzzle.seed));
  if (!saved || saved.promptId !== puzzle.prompt.id || !Array.isArray(saved.picks)) return empty;
  const picks = saved.picks;
  const valid =
    picks.length <= 6 &&
    // Each pick was checked against the rule when it was thrown; here it only has to be a real Pokémon,
    // so tightening a rule later doesn't wipe out results players already have.
    picks.every((p, i) => p.stat === puzzle.order[i] && (p.pokemonId === null || POKEMON_BY_ID.has(p.pokemonId)));
  return valid ? { picks, locked: !!saved.locked && picks.length > 0 } : empty;
}

export function saveProgress(puzzle: Puzzle, progress: Progress) {
  write(gameKey(puzzle.seed), { promptId: puzzle.prompt.id, ...progress } satisfies SavedGame);
}

/** Unlimited mode: the puzzle in progress, plus every rule already dealt (rule id -> when). */
export interface UnlimitedState {
  current: { seed: string; promptId: string } | null;
  seen: Record<string, number>;
}

export function loadUnlimited(): UnlimitedState {
  const saved = read<UnlimitedState>(UNLIMITED_KEY);
  return {
    current: saved?.current ?? null,
    seen: saved?.seen && typeof saved.seen === 'object' ? saved.seen : {},
  };
}

export function saveUnlimited(state: UnlimitedState) {
  write(UNLIMITED_KEY, state);
}

const HELP_SEEN_KEY = 'dexdle:help-seen';

export function hasSeenHelp(): boolean {
  return read<boolean>(HELP_SEEN_KEY) === true;
}

export function markHelpSeen() {
  write(HELP_SEEN_KEY, true);
}
