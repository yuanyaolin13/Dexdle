import type { Filter, Pokemon, Prompt, Range } from './types.ts';

/** Lowercase, strip accents and punctuation: "Farfetch’d" -> "farfetchd", "Flabébé" -> "flabebe". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** "Raichu (Alolan)" -> "Raichu" */
export function baseName(name: string): string {
  return name.replace(/\s*\(.*\)$/, '');
}

const inRange = (value: number, range?: Range) =>
  !range || ((range.min ?? -Infinity) <= value && value <= (range.max ?? Infinity));

const hasAny = (wanted: string[] | undefined, actual: string[]) =>
  !wanted || wanted.some((w) => actual.includes(w));

const isOneOf = <T>(wanted: T[] | undefined, actual: T | null) =>
  !wanted || (actual !== null && wanted.includes(actual));

export function matchesFilter(p: Pokemon, f: Filter = {}): boolean {
  return (
    hasAny(f.types, p.types) &&
    (!f.allTypes || f.allTypes.every((t) => p.types.includes(t))) &&
    (!f.notTypes || !f.notTypes.some((t) => p.types.includes(t))) &&
    (f.typeCount === undefined || p.types.length === f.typeCount) &&
    isOneOf(f.gens, p.gen) &&
    isOneOf(f.colors, p.color) &&
    isOneOf(f.shapes, p.shape) &&
    isOneOf(f.habitats, p.habitat) &&
    hasAny(f.eggGroups, p.eggGroups) &&
    hasAny(f.tags, p.tags) &&
    (!f.notTags || !f.notTags.some((t) => p.tags.includes(t))) &&
    isOneOf(f.stages, p.stage) &&
    (f.fullyEvolved === undefined || p.fullyEvolved === f.fullyEvolved) &&
    (!f.startsWith || f.startsWith.some((s) => normalize(p.name).startsWith(normalize(s)))) &&
    inRange(normalize(baseName(p.name)).length, f.nameLength) &&
    (!f.names || f.names.some((n) => normalize(n) === normalize(p.name))) &&
    inRange(p.bst, f.bst) &&
    inRange(p.weightKg, f.weightKg) &&
    inRange(p.heightM, f.heightM) &&
    (!f.any || f.any.some((sub) => matchesFilter(p, sub)))
  );
}

/** Every Pokémon entry the prompt allows. */
export function poolFor(prompt: Prompt, all: Pokemon[]): Pokemon[] {
  return all.filter((p) => matchesFilter(p, prompt.filter));
}

/** The base-form entry for each required species name. Throws if one isn't in the pool. */
export function requiredFor(prompt: Prompt, pool: Pokemon[]): Pokemon[] {
  return (prompt.require ?? []).map((name) => {
    const match = pool.find((p) => normalize(p.name) === normalize(name));
    if (!match) throw new Error(`Prompt "${prompt.id}" requires "${name}", which isn't in its pool`);
    return match;
  });
}

export const FILTER_KEYS = [
  'types', 'allTypes', 'notTypes', 'typeCount', 'gens', 'colors', 'shapes', 'habitats',
  'eggGroups', 'tags', 'notTags', 'stages', 'fullyEvolved', 'startsWith', 'nameLength', 'names',
  'bst', 'weightKg', 'heightM', 'any',
] as const satisfies readonly (keyof Filter)[];
