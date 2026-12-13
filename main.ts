// LUMEN MAZE — hand-in program for the make.fun best-maze-game bounty.
//
// What this does: copies game/ and screenshots/ from this repository
// into the output directory (/output in the grader, or
// MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the
// kit's buildDossier, exactly as the bounty requires. Running it twice
// writes the same bytes: it only copies files and derives the dossier
// from their contents.
//
// How to run the game itself: serve the game/ folder with any static
// file server and open index.html in a desktop browser, for example
//   python3 -m http.server 8080 --directory game
// then visit http://localhost:8080/ . The game needs no network: every
// script and style it loads is a file under game/.
//
// How to run this hand-in locally (Node 22):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const SCREENSHOT_LIMIT_BYTES = 262144;
const SCREENSHOT_LIMIT_COUNT = 4;

function copyTree(sourceDir: string, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  cpSync(sourceDir, targetDir, { recursive: true });
}

function listScreenshotProblems(shotsDir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it must hold 3 or 4 PNG or JPEG renders of the game)');
    return problems;
  }
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length < 3) problems.push(`screenshots/ holds ${shots.length} image(s); the bounty wants 3 or 4`);
  if (shots.length > SCREENSHOT_LIMIT_COUNT) {
    problems.push(`screenshots/ holds ${shots.length} files; at most ${SCREENSHOT_LIMIT_COUNT} are allowed: ${shots.join(', ')}`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > SCREENSHOT_LIMIT_BYTES) {
      problems.push(`screenshots/${name} is ${bytes} bytes; the cap is ${SCREENSHOT_LIMIT_BYTES}`);
    }
    if (!/\.(png|jpe?g)$/i.test(name)) {
      problems.push(`screenshots/${name} is not a .png or .jpg image`);
    }
  }
  return problems;
}

function listGameProblems(gameDir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(gameDir)) {
    problems.push('game/ is missing (it must hold index.html and every file the game loads)');
    return problems;
  }
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens first)');
  }
  return problems;
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
  copyTree(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));

  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };

  try {
    const dossier = buildDossier(outputDir, caps);
    writeFileSync(join(outputDir, 'dossier.json'), dossier);
    console.log('LUMEN MAZE hand-in written to ' + outputDir);
    console.log('Play it: serve game/ statically (for example: python3 -m http.server 8080 --directory game) and open http://localhost:8080/');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    const problems = [
      ...listGameProblems(join(outputDir, 'game')),
      ...listScreenshotProblems(join(outputDir, 'screenshots')),
    ];
    console.error('main.ts: no dossier.json written: buildDossier refused this entry.');
    for (const problem of problems) console.error('  ' + problem);
    console.error('buildDossier said: ' + err.message);
    process.exitCode = 1;
  }
}

main();
