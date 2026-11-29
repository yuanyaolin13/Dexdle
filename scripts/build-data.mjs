// Builds src/data/pokemon.json from PokeAPI's public CSV dump.
// Run once (or whenever a new game adds Pokémon):  npm run data
//
// The game never calls PokeAPI at runtime — everything it needs lives in the generated JSON.

import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/data/pokemon.json');
const BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';
const ENGLISH = 9;

// Optional: `npm run data -- --local path/to/csv-dir` to build from already-downloaded CSVs.
const localIdx = process.argv.indexOf('--local');
const LOCAL_DIR = localIdx > -1 ? process.argv[localIdx + 1] : null;

// ---- Hand-curated groups PokeAPI doesn't flag (national dex species ids) ----

const lines = (...firsts) => firsts.flatMap((id) => [id, id + 1, id + 2]);
const STARTERS = lines(1, 4, 7, 152, 155, 158, 252, 255, 258, 387, 390, 393, 495, 498, 501,
  650, 653, 656, 722, 725, 728, 810, 813, 816, 906, 909, 912);
const PSEUDO_LEGENDARIES = lines(147, 246, 371, 374, 443, 633, 704, 782, 885, 996);
const FOSSILS = [138, 139, 140, 141, 142, 345, 346, 347, 348, 408, 409, 410, 411, 564, 565, 566,
  567, 696, 697, 698, 699, 880, 881, 882, 883];
const ULTRA_BEASTS = [793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806];
const PARADOX = [984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1009,
  1010, 1020, 1021, 1022, 1023];

// Regional forms are included as their own entries (different types/stats), but share a
// species id with the original so the no-reuse rule treats them as the same Pokémon.
const REGION_GEN = { alola: 7, galar: 8, hisui: 8, paldea: 9 };
const REGION_ADJ = { alola: 'Alolan', galar: 'Galarian', hisui: 'Hisuian', paldea: 'Paldean' };
const REGIONAL_RE = /-(alola|galar|hisui|paldea)(?:-|$)/;
const EXCLUDED_FORM_RE = /totem|cap|gmax|mega|zen/;

const STAT_KEYS = { 1: 'hp', 2: 'atk', 3: 'def', 4: 'spa', 5: 'spd', 6: 'spe' };

// ---- CSV loading ----

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
}

async function load(name) {
  const text = LOCAL_DIR
    ? await readFile(join(LOCAL_DIR, `${name}.csv`), 'utf8')
    : await fetch(`${BASE}/${name}.csv`).then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch ${name}.csv: ${res.status}`);
        return res.text();
      });
  return parseCsv(text);
}

const byId = (rows, key = 'id') => new Map(rows.map((r) => [r[key], r]));
const groupBy = (rows, key) => {
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r[key])) map.set(r[key], []);
    map.get(r[key]).push(r);
  }
  return map;
};

// ---- Build ----

const [
  pokemon, stats, pokemonTypes, types, species, speciesNames, forms, formNames,
  colors, shapes, habitats, speciesEggGroups, eggGroups,
] = await Promise.all([
  'pokemon', 'pokemon_stats', 'pokemon_types', 'types', 'pokemon_species',
  'pokemon_species_names', 'pokemon_forms', 'pokemon_form_names', 'pokemon_colors',
  'pokemon_shapes', 'pokemon_habitats', 'pokemon_egg_groups', 'egg_groups',
].map(load));

const typeName = byId(types);
const colorName = byId(colors);
const shapeName = byId(shapes);
const habitatName = byId(habitats);
const eggGroupName = byId(eggGroups);
const speciesById = byId(species);
const statsByPokemon = groupBy(stats, 'pokemon_id');
const typesByPokemon = groupBy(pokemonTypes, 'pokemon_id');
const eggGroupsBySpecies = groupBy(speciesEggGroups, 'species_id');
const englishSpeciesName = new Map(
  speciesNames.filter((r) => +r.local_language_id === ENGLISH).map((r) => [r.pokemon_species_id, r.name]),
);
const defaultFormByPokemon = new Map(forms.filter((f) => f.is_default === '1').map((f) => [f.pokemon_id, f]));
const englishFormName = new Map(
  formNames.filter((r) => +r.local_language_id === ENGLISH).map((r) => [r.pokemon_form_id, r]),
);

const evolvesInto = new Set(species.map((s) => s.evolves_from_species_id).filter(Boolean));
function stageOf(speciesId) {
  const parent = speciesById.get(speciesId)?.evolves_from_species_id;
  return parent ? 1 + stageOf(parent) : 1;
}

// Data uses this naming for egg groups; translate to the names players know.
const EGG_GROUP_LABELS = {
  ground: 'field', water1: 'water-1', water2: 'water-2', water3: 'water-3', plant: 'grass',
  humanshape: 'human-like', indeterminate: 'amorphous', 'no-eggs': 'undiscovered',
};

function displayName(p, region) {
  const base = englishSpeciesName.get(p.species_id);
  if (!region) return base;
  // e.g. "Paldean Tauros (Blaze Breed)" -> "Tauros (Paldean, Blaze Breed)"
  const formName = englishFormName.get(defaultFormByPokemon.get(p.id)?.id)?.form_name ?? '';
  const breed = formName.match(/\(([^)]+)\)/)?.[1] ?? (/breed/i.test(formName) ? formName : '');
  return `${base} (${REGION_ADJ[region]}${breed ? `, ${breed}` : ''})`;
}

const entries = [];
for (const p of pokemon) {
  const region = p.identifier.match(REGIONAL_RE)?.[1];
  const isDefault = p.is_default === '1';
  if (!isDefault && (!region || EXCLUDED_FORM_RE.test(p.identifier))) continue;

  const sp = speciesById.get(p.species_id);
  const sid = +p.species_id;
  const statLine = {};
  for (const s of statsByPokemon.get(p.id) ?? []) {
    if (STAT_KEYS[s.stat_id]) statLine[STAT_KEYS[s.stat_id]] = +s.base_stat;
  }
  if (Object.keys(statLine).length !== 6) {
    console.warn(`Skipping ${p.identifier}: incomplete stats`);
    continue;
  }

  const tags = [];
  if (sp.is_legendary === '1') tags.push('legendary');
  if (sp.is_mythical === '1') tags.push('mythical');
  if (sp.is_baby === '1') tags.push('baby');
  if (STARTERS.includes(sid)) tags.push('starter');
  if (PSEUDO_LEGENDARIES.includes(sid)) tags.push('pseudo-legendary');
  if (FOSSILS.includes(sid)) tags.push('fossil');
  if (ULTRA_BEASTS.includes(sid)) tags.push('ultra-beast');
  if (PARADOX.includes(sid)) tags.push('paradox');
  if (region) tags.push('regional-form');

  const eggs = (eggGroupsBySpecies.get(p.species_id) ?? [])
    .map((e) => eggGroupName.get(e.egg_group_id).identifier)
    .map((e) => EGG_GROUP_LABELS[e] ?? e);

  entries.push({
    id: +p.id,
    speciesId: sid,
    name: displayName(p, region),
    types: (typesByPokemon.get(p.id) ?? [])
      .sort((a, b) => a.slot - b.slot)
      .map((t) => typeName.get(t.type_id).identifier),
    gen: region ? REGION_GEN[region] : +sp.generation_id,
    color: colorName.get(sp.color_id)?.identifier ?? null,
    shape: shapeName.get(sp.shape_id)?.identifier ?? null,
    habitat: habitatName.get(sp.habitat_id)?.identifier ?? null,
    eggGroups: eggs,
    stage: stageOf(p.species_id),
    fullyEvolved: !evolvesInto.has(p.species_id),
    tags,
    heightM: +p.height / 10,
    weightKg: +p.weight / 10,
    stats: statLine,
    bst: Object.values(statLine).reduce((a, b) => a + b, 0),
  });
}

entries.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, `[\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`);
const regional = entries.filter((e) => e.tags.includes('regional-form')).length;
console.log(`Wrote ${entries.length} Pokémon (${regional} regional forms) to ${OUT}`);
