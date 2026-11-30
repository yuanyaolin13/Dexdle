// Validates src/data/prompts.json against the Pokémon data and prints each prompt's pool size.
// Run after editing prompts:  npm run check

import { readFileSync } from 'node:fs';
import { FILTER_KEYS, poolFor, requiredFor } from '../src/game/filters.ts';
import { HOLIDAYS, generatePuzzle } from '../src/game/puzzle.ts';
import { STATS, type Filter, type Pokemon, type Prompt } from '../src/game/types.ts';

const MIN_SPECIES = 70; // smaller pools make for a dull puzzle
const WARN_SPECIES = 80;
const MIN_LETTER_SPECIES = 100; // multi-letter name rules
const PUZZLES_PER_PROMPT = 200;

const readJson = <T>(path: string): T =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const pokemon = readJson<Pokemon[]>('../src/data/pokemon.json');
const prompts = readJson<Prompt[]>('../src/data/prompts.json');

// Every value that actually appears in the data, to catch typos like "pyschic".
const vocab = (pick: (p: Pokemon) => (string | null)[]) =>
  new Set(pokemon.flatMap(pick).filter((v): v is string => v !== null));
const known: Partial<Record<keyof Filter, Set<string>>> = {
  types: vocab((p) => p.types),
  allTypes: vocab((p) => p.types),
  notTypes: vocab((p) => p.types),
  colors: vocab((p) => [p.color]),
  shapes: vocab((p) => [p.shape]),
  habitats: vocab((p) => [p.habitat]),
  eggGroups: vocab((p) => p.eggGroups),
  tags: vocab((p) => p.tags),
  notTags: vocab((p) => p.tags),
};

const errors: string[] = [];
const titles = new Map<string, string>();
const pools = new Map<string, string>();
const warnings: string[] = [];
const rows: { id: string; title: string; entries: number; species: number }[] = [];
const seen = new Set<string>();

for (const prompt of prompts) {
  const where = `"${prompt.id}"`;
  if (!prompt.id || !prompt.title) errors.push(`${where}: needs an id and a title`);
  if (seen.has(prompt.id)) errors.push(`${where}: duplicate id`);
  seen.add(prompt.id);

  for (const [key, value] of Object.entries(prompt.filter ?? {})) {
    if (!(FILTER_KEYS as readonly string[]).includes(key)) {
      errors.push(`${where}: unknown filter key "${key}" (known: ${FILTER_KEYS.join(', ')})`);
      continue;
    }
    const allowed = known[key as keyof Filter];
    if (allowed && Array.isArray(value)) {
      for (const v of value as string[]) {
        if (!allowed.has(v)) errors.push(`${where}: unknown ${key} value "${v}" (known: ${[...allowed].sort().join(', ')})`);
      }
    }
  }

  const pool = poolFor(prompt, pokemon);
  const species = new Set(pool.map((p) => p.speciesId)).size;

  // No repeats: two rules must differ in title and in which Pokémon they allow.
  const title = prompt.title.toLowerCase();
  if (titles.has(title)) errors.push(`${where}: same title as "${titles.get(title)}"`);
  titles.set(title, prompt.id);
  const poolKey = pool.map((p) => p.id).sort((a, b) => a - b).join(',') + '|' + (prompt.require ?? []).join(',');
  if (pools.has(poolKey)) errors.push(`${where}: allows exactly the same Pokémon as "${pools.get(poolKey)}"`);
  pools.set(poolKey, prompt.id);
  rows.push({ id: prompt.id, title: prompt.title, entries: pool.length, species });

  try {
    requiredFor(prompt, pool);
  } catch (e) {
    errors.push((e as Error).message);
    continue;
  }
  if (species < MIN_SPECIES) {
    errors.push(`${where}: only ${species} species match; needs at least ${MIN_SPECIES}`);
    continue;
  }
  if (species < WARN_SPECIES) warnings.push(`${where}: small pool (${species} species)`);
  // Rules on two or more starting letters need a bigger pool, so they don't feel like a lookup.
  const letters = prompt.filter?.startsWith?.length ?? 0;
  if (letters >= 2 && species < MIN_LETTER_SPECIES) {
    errors.push(`${where}: ${letters}-letter rule has ${species} species; needs at least ${MIN_LETTER_SPECIES}`);
  }

  // Generate a batch of puzzles and confirm the hidden team is always a valid answer.
  for (let i = 0; i < PUZZLES_PER_PROMPT; i++) {
    const puzzle = generatePuzzle(`check-${i}`, prompt, pokemon);
    const sources = STATS.map((s) => puzzle.targets[s].source);
    const distinct = new Set(sources.map((p) => p.speciesId)).size === STATS.length;
    const inPool = sources.every((p) => puzzle.pool.includes(p));
    const hasRequired = puzzle.required.every((r) => sources.some((s) => s.speciesId === r.speciesId));
    if (!distinct || !inPool || !hasRequired) {
      errors.push(`${where}: seed check-${i} produced an invalid hidden team`);
      break;
    }
  }
}

// Every holiday has exactly one special rule, and every special rule belongs to a holiday.
for (const h of HOLIDAYS) {
  const n = prompts.filter((p) => p.holiday === h.key).length;
  if (n !== 1) errors.push(`holiday "${h.key}" (${h.name}) has ${n} rules; needs exactly 1`);
}
for (const p of prompts) {
  if (p.holiday && !HOLIDAYS.some((h) => h.key === p.holiday)) errors.push(`"${p.id}": unknown holiday "${p.holiday}"`);
}

rows.sort((a, b) => a.species - b.species);
console.log(`${prompts.length} prompts, ${pokemon.length} Pokémon entries\n`);
console.log('species  entries  prompt');
for (const r of rows) {
  console.log(`${String(r.species).padStart(7)}  ${String(r.entries).padStart(7)}  ${r.id} — ${r.title}`);
}
if (warnings.length) console.log(`\nWarnings:\n  ${warnings.join('\n  ')}`);
if (errors.length) {
  console.error(`\nErrors:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log('\nAll prompts OK.');
