# Dexdle

A daily Pokémon stat puzzle. The **target BST** is a mystery stat line: one stat from each of six
different Pokémon (e.g. Bulbasaur's Attack + Charmander's Defense + …), added up. The game calls out
stats in a random order ("HP!"); for each, pick a Pokémon and that stat joins your total. Build a team
of **up to 6 Pokémon** to land as close to the target as possible, while following the day's rule
(e.g. *Grass types only*).

- Search any Pokémon; its stats are only revealed once you select it. Throwing one that breaks the rule bounces off.
- Each species once per game (regional forms count as the same species). Undo any time before locking in.
- Lock in whenever you like: Master Ball (exact) → Ultra → Great → Poké Ball → "It broke free!" sets your
  trainer class (Champion → Elite Four → Ace Trainer → Grunt → Bug Catcher).
- Catching the exact Pokémon a mystery stat came from, on that stat's turn, is a ✨ **Shiny find**.

Static site: Vite + React + TypeScript, no backend. Progress is kept in `localStorage`.

## Routes

- `/`: today's daily puzzle. The Dexdle logo always links back here.
- `/unlimited`: endless random puzzles, unlocked once today's daily is finished (visiting it earlier
  redirects to `/`). Handled in `src/router.ts` with the History API, no router library.

Hosting: the server must answer unknown paths with `index.html`. `public/_redirects` does this on
Netlify and Cloudflare Pages; Vite's dev/preview servers already do. On GitHub Pages, copy
`dist/index.html` to `dist/404.html` after building, and set `base` in `vite.config.ts` if the site
lives under a subpath.

## Commands

```sh
npm install
npm run dev      # local dev server
npm run build    # typecheck + production build into dist/ (deploy anywhere static)
npm run check    # validate prompts.json and print each prompt's pool size
npm run data     # rebuild src/data/pokemon.json from PokeAPI (only needed when new Pokémon release)
```

## Where things live

| File | What it is |
| --- | --- |
| `src/data/pokemon.json` | Generated. One entry per Pokémon/regional form: types, gen, color, shape, egg groups, evolution stage, tags, size, stats. |
| `src/data/prompts.json` | Hand-written. The daily rules. |
| `src/game/scoring.ts` | Ball thresholds and trainer ranks. |
| `src/game/puzzle.ts` | Puzzle generation, daily rotation, scoring, throw/lock validation. |
| `src/fx/` | Chiptune sound effects (synthesized with Web Audio), Pokémon cries (streamed from PokeAPI), and the catch-scene timeline. |
| `scripts/build-data.mjs` | Builds `pokemon.json` from PokeAPI's CSV dump. Also holds the hand-curated tag lists (starters, fossils, pseudo-legendaries, Ultra Beasts, Paradox). |

## Adding prompts

Each prompt is a filter over `pokemon.json`, not a hand-made list:

```json
{ "id": "gen-1-water", "title": "Kanto Water types", "filter": { "gens": [1], "types": ["water"] } }
{ "id": "must-pikachu", "title": "Your team must include Pikachu", "require": ["Pikachu"] }
```

Every filter key must match; values inside a key are alternatives. Keys: `types`, `allTypes`, `notTypes`,
`typeCount`, `gens`, `colors`, `shapes`, `habitats`, `eggGroups`, `tags`, `notTags`, `stages`,
`fullyEvolved`, `startsWith`, `nameLength`, `names`, `bst`, `weightKg`, `heightM` (ranges are
`{ "min": …, "max": … }`). See `Filter` in `src/game/types.ts`.

Run `npm run check` after editing: it catches typos (unknown keys, types, tags…), pools with fewer than
6 species, and confirms every prompt always generates a solvable puzzle.

The hidden six are always drawn from the prompt's pool, so a perfect score is always possible.
Daily prompts walk a fixed shuffle of the list, so none repeats until all have been used.

---

Unofficial fan project, not affiliated with Nintendo, Game Freak, or The Pokémon Company.
Data and sprites from [PokeAPI](https://pokeapi.co/).
