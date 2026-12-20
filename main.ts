// Senja Skies — Ring Runner: entrypoint for the make.fun flight-game bounty.
//
// The game itself is the static site under game/ (plain HTML/CSS/JS, Canvas 2D,
// no network, no build step). This program only hands it in: it copies game/
// and screenshots/ from beside this file into the output directory (/output in
// the grader, $MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there using
// the kit's vendored buildDossier, so the dossier the judge reads is exactly
// the one the gate rebuilds.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally:
//   node serve.ts   then open the printed localhost address.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the competition gate: at most 4 screenshots of 256 KiB each,
// game/ within 993 entries / 48 MiB / 1000-byte paths, dossier text 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function requireDirectory(name: string): string {
  const path = join(here, name);
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    fail(`${name}/ is missing beside main.ts (the entry ships game/ and screenshots/)`);
  }
  return path;
}

const gameDir = requireDirectory('game');
const shotsDir = requireDirectory('screenshots');

if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing (it is the page a browser opens)');
}

// Check the screenshots before copying anything, so a bad set fails with a
// readable reason instead of a half-written output directory.
const shots = readdirSync(shotsDir)
  .filter((name) => !name.startsWith('.'))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  fail(`screenshots/ holds ${shots.length} image(s); the bounty wants 3 or 4`);
}
for (const name of shots) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) fail(`screenshots/${name} is ${bytes} bytes (max 262144)`);
  if (!/\.(png|jpe?g)$/i.test(name)) fail(`screenshots/${name} is not a PNG or JPEG`);
}

// The game must be self-contained: refuse to hand in a page that reaches for
// the network, since the gate's references row would refuse it anyway.
const indexHtml = readFileSync(join(gameDir, 'index.html'), 'utf8');
if (/https?:\/\//.test(indexHtml)) {
  fail('game/index.html names an http(s) URL; the game must load only its own files');
}

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Senja Skies handed in: game/ + ${shots.length} screenshots, dossier ${dossier.length} bytes`);
} catch (err) {
  if (err instanceof DossierError) fail(`buildDossier refused this entry: ${err.message}`);
  throw err;
}
