# Sound files

Drop an audio file here, named after its **slot**, to replace that synthesized sound. For example,
`shake.ogg` replaces the shake sound. Slots without a file keep the built-in chiptune sound, so you
can swap them one at a time. Files are picked up automatically by `npm run dev` / `npm run build`.

| Slot | When it plays |
| --- | --- |
| `throw` | the ball is thrown and opens (each throw) |
| `land` | the ball hits the ground |
| `shake` | one shake (3 on a catch, 1 when it breaks free) |
| `lock` | the ball locks shut |
| `gotcha` | a throw that counted |
| `result-master` | final result: exact (Champion) |
| `result-ultra` | final result: within 10 (Elite Four) |
| `result-great` | final result: within 25 (Ace Trainer) |
| `result-poke` | final result: within 50 (Grunt) |
| `result-miss` | final result: further off (Bug Catcher) |
| `shiny` | the shiny find celebration |
| `bounce` | a throw that didn't fit the rule |
| `select` | picking a Pokémon from the list (its cry plays right after) |
| `cursor` | moving the ▶ cursor with ↑ ↓ |

- **Formats:** `.ogg`, `.mp3`, `.wav`, `.m4a`, `.webm`, `.aac`, `.flac`. You can supply the same slot
  in two formats (e.g. `gotcha.ogg` and `gotcha.mp3`); the game uses whichever the browser supports.
  `.mp3` works everywhere.
- **Volume:** tune per slot in `SLOT_VOLUME` in `src/fx/sound.ts`.
- **Length:** short is best for `shake`, `cursor` and `select`. Jingles can be longer; a scene that
  ends on its own lets the sound ring out, and skipping a scene cuts it.
- **Licensing:** only use sounds you're allowed to redistribute (e.g. CC0), and note them below.

## Credits

_None yet. List each file, its source and license here._
