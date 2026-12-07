// MONSOON DERBY — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ beside it into the
// output directory (/output in the grader, or $MAKEFUN_OUTPUT_DIR outside
// it) and writes /output/dossier.json with the vendored make.fun library.
//
// The program never renders anything and never touches the network: the
// screenshots are pre-made files, so running it twice writes byte-identical
// output. When the dossier library refuses the entry, every refusal is
// printed and the process exits 1 instead of writing a partial dossier.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps, from the competition rules: at most 4 screenshots of
// 256 KiB, at most 993 files and 48 MiB under game/, paths under 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(allRefusalsReport(outDir, caps, err));
  process.exitCode = 1;
}

// ---- reporting every dossier refusal, not just the first ----
//
// buildDossier stops at the first problem it meets. This walk re-checks
// the same caps over the whole output tree and lists each one, so a local
// run shows everything to fix in one pass.

type Problem = string;

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDir(path: string, shown: string, problems: Problem[]): Array<{ name: string; isDirectory: boolean; isFile: boolean }> {
  try {
    return readdirSync(path, { withFileTypes: true }).map((e) => ({
      name: e.name,
      isDirectory: e.isDirectory(),
      isFile: e.isFile(),
    }));
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

function checkGameTree(dir: string, caps: DossierCaps, problems: Problem[]): void {
  const root = join(dir, 'game');
  const maxFiles = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;
  if (!isDir(root)) {
    problems.push('dossier: game/ is missing or not a directory (it holds the static game, index.html at its root)');
    return;
  }
  const files: Array<{ rel: string; bytes: number }> = [];
  const dirs: string[] = [];
  const overlong: Problem[] = [];
  const perTop = new Map<string, number>();
  let entries = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop() as string;
    const abs = rel === '' ? root : join(root, rel);
    const shown = rel === '' ? 'game/' : `game/${rel}/`;
    for (const e of readDir(abs, shown, problems)) {
      const path = rel === '' ? e.name : `${rel}${sep}${e.name}`;
      const shownPath = `game/${path.split(sep).join('/')}`;
      if (Buffer.byteLength(path.split(sep).join('/')) > maxPath) {
        overlong.push(`dossier cap: ${shownPath} is a path of ${fmt(Buffer.byteLength(path.split(sep).join('/')))} bytes (max ${fmt(maxPath)})`);
      }
      entries += 1;
      const top = path.split(sep)[0] ?? '';
      if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) {
        dirs.push(path.split(sep).join('/'));
        stack.push(path);
      } else if (st.isFile()) {
        files.push({ rel: path.split(sep).join('/'), bytes: st.size });
      } else {
        problems.push(`dossier: ${shownPath} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  }
  problems.push(...overlong.slice(0, 5));
  if (overlong.length > 5) {
    problems.push(`dossier cap: ... and ${fmt(overlong.length - 5)} more paths under game/ over ${fmt(maxPath)} bytes`);
  }
  if (entries > maxFiles) {
    const biggest = [...perTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `game/${top}/ (${fmt(count)})`);
    problems.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(maxFiles)})${biggest.length > 0 ? `; the most in ${biggest.join(', ')}` : ''}`);
  }
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > maxBytes) {
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `game/${f.rel} (${fmt(f.bytes)} bytes)`);
    problems.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(maxBytes)}); the largest: ${largest.join(', ')}`);
  }
  const index = files.find((f) => f.rel === 'index.html');
  if (dirs.includes('index.html')) {
    problems.push('dossier: game/index.html is a directory, not the page');
  } else if (!index) {
    problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
}

function checkShots(dir: string, caps: DossierCaps, problems: Problem[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds the game screenshots, the first by name the cover)');
    return;
  }
  const shots = readDir(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }
}

function allRefusalsReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: Problem[] = [];
  try {
    checkGameTree(dir, caps, found);
    checkShots(dir, caps, found);
  } catch {
    // A file that vanished mid-walk: buildDossier's own words still apply.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
