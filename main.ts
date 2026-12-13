// LUMEN MAZE entrypoint for make.fun bounty best-maze-game-20261212-1200.
// Node 22, standard library only. Copies this repository's game/ and
// screenshots/ into the output directory and writes dossier.json with the
// kit's buildDossier, exactly as the grader will rebuild it. The copy is
// byte-deterministic: same repository in, same /output out, twice over.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    serve game/ with any static server and open index.html.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the sealed scorer's gate: dossier text capped at 160 KiB,
// at most 4 screenshots of 256 KiB, game/ within 993 entries / 48 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyIntoOutput(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shots = join(repoDir, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): void {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`LUMEN MAZE hand-in refused: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

copyIntoOutput();
writeDossier();
console.log('LUMEN MAZE: game/, screenshots/ and dossier.json written to ' + outputDir);
