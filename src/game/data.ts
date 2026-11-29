import pokemonJson from '../data/pokemon.json';
import promptsJson from '../data/prompts.json';
import type { Pokemon, Prompt } from './types.ts';

export const POKEMON = pokemonJson as Pokemon[];
export const PROMPTS = promptsJson as Prompt[];
export const POKEMON_BY_ID = new Map(POKEMON.map((p) => [p.id, p]));
