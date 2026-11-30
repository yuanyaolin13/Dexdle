// Builds a listening page for candidate sound effects.
//
//   1. Download sound packs (zips or audio files) into sfx-candidates/downloads/
//   2. npm run sfx
//   3. Open sfx-candidates/index.html in a browser and listen
//   4. Copy the ones you like into src/sfx/<slot>.<ext> (see src/sfx/README.md)
//
// Zips are only unpacked (audio files only) — nothing inside them is ever run.

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = join(ROOT, 'sfx-candidates');
const DOWNLOADS = join(BASE, 'downloads');
const PACKS = join(BASE, 'packs');
const AUDIO = new Set(['.ogg', '.mp3', '.wav', '.m4a', '.webm', '.aac', '.flac']);

const SLOTS = [
  ['throw', 'the ball is thrown and opens'],
  ['land', 'the ball hits the ground'],
  ['shake', 'one shake (3 on a catch, 1 when it breaks free)'],
  ['lock', 'the ball locks shut'],
  ['gotcha', 'a throw that counted'],
  ['result-master', 'final result: exact (Champion)'],
  ['result-ultra', 'final result: within 10'],
  ['result-great', 'final result: within 25'],
  ['result-poke', 'final result: within 50'],
  ['result-miss', 'final result: further off'],
  ['shiny', 'shiny find celebration'],
  ['bounce', "a throw that didn't fit the rule"],
  ['select', 'picking a Pokémon from the list'],
  ['cursor', 'moving the ▶ cursor'],
];

mkdirSync(DOWNLOADS, { recursive: true });
mkdirSync(PACKS, { recursive: true });

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const isInside = (path, dir) => {
  const rel = relative(realpathSync(dir), realpathSync(path));
  return rel !== '' && !rel.startsWith('..') && !rel.startsWith(sep);
};

// ---- 1. Unpack downloads ----

let unpacked = 0;
for (const file of readdirSync(DOWNLOADS).map((n) => join(DOWNLOADS, n))) {
  if (!statSync(file).isFile()) continue;
  const ext = extname(file).toLowerCase();
  if (ext === '.zip') {
    const dest = join(PACKS, basename(file, ext));
    mkdirSync(dest, { recursive: true });
    // Only audio entries; unzip itself refuses absolute paths and strips "../" components.
    const patterns = [...AUDIO].flatMap((e) => [`*${e}`, `*${e.toUpperCase()}`]);
    try {
      execFileSync('unzip', ['-o', '-qq', file, ...patterns, '-d', dest], { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (e) {
      // unzip exits non-zero when some patterns match nothing; that's fine as long as audio came out.
      if (!existsSync(dest) || walk(dest).length === 0) console.warn(`No audio found in ${basename(file)}`);
    }
    for (const f of walk(dest)) {
      if (!isInside(f, dest)) throw new Error(`Refusing file outside its pack folder: ${f}`);
    }
    unpacked++;
  } else if (AUDIO.has(ext)) {
    const dest = join(PACKS, 'loose');
    mkdirSync(dest, { recursive: true });
    copyFileSync(file, join(dest, basename(file)));
    unpacked++;
  }
}

// ---- 2. Listening page ----

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const href = (path) => relative(BASE, path).split(sep).map(encodeURIComponent).join('/');

const files = walk(PACKS).filter((f) => AUDIO.has(extname(f).toLowerCase()));
const byPack = new Map();
for (const f of files.sort()) {
  const pack = relative(PACKS, f).split(sep)[0];
  if (!byPack.has(pack)) byPack.set(pack, []);
  byPack.get(pack).push(f);
}

const sections = [...byPack]
  .map(
    ([pack, list]) => `
  <section>
    <h2>${esc(pack)} <small>${list.length} sound${list.length === 1 ? '' : 's'}</small></h2>
    <ul>${list
      .map(
        (f) => `
      <li><audio controls preload="none" src="${href(f)}"></audio><code>${esc(relative(join(PACKS, pack), f))}</code></li>`,
      )
      .join('')}
    </ul>
  </section>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Dexdle sound candidates</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; max-width: 960px; margin: 0 auto; padding: 24px; background: #f6f1e4; color: #2b2838; }
  h1 { margin: 0 0 4px; } h2 { margin: 28px 0 8px; font-size: 1.05rem; } h2 small { color: #7b7163; font-weight: 400; }
  table { border-collapse: collapse; width: 100%; background: #fffaee; }
  td, th { text-align: left; padding: 4px 10px; border-bottom: 1px solid #e3d8bd; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
  li { display: flex; align-items: center; gap: 12px; background: #fffaee; padding: 4px 10px; border-radius: 6px; }
  audio { height: 32px; flex: none; } code { font-size: 0.85rem; word-break: break-all; }
  .empty { padding: 16px; background: #fffaee; border-radius: 6px; }
</style>
</head>
<body>
<h1>Dexdle sound candidates</h1>
<p>Listen, then copy a file into <code>src/sfx/</code> renamed to its slot (keep the extension), e.g.
<code>src/sfx/gotcha.ogg</code>. Or just tell Claude “use <em>file</em> for <em>slot</em>”.</p>
<table><tr><th>Slot</th><th>Plays when</th></tr>
${SLOTS.map(([slot, when]) => `<tr><td><code>${slot}</code></td><td>${esc(when)}</td></tr>`).join('\n')}
</table>
${sections || '<p class="empty">No sounds yet. Put downloaded packs (zips or audio files) in <code>sfx-candidates/downloads/</code> and run <code>npm run sfx</code>.</p>'}
</body>
</html>
`;
writeFileSync(join(BASE, 'index.html'), html);
console.log(`Unpacked ${unpacked} download(s); ${files.length} sounds in ${byPack.size} pack(s).`);
console.log(`Open ${join(BASE, 'index.html')}`);
