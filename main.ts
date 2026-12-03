// main.ts — 《醒狮飞驰 · Lion Rush》的交稿程序（Node 22，仅标准库）。
// 把本目录的 game/ 与 screenshots/ 复制到 /output（本地用 MAKEFUN_OUTPUT_DIR
// 代替），再用 vendored 的 make.fun 库写 /output/dossier.json。
// 用法：mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// 门控的自有上限：与评分器一致，超了就直接拒掉，别等到提交才发现。
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(`  (game/ files: ${countEntries(join(out, 'game'))}, screenshots: ${listShots(join(out, 'screenshots')).join(', ')})`);
  process.exitCode = 1;
}

function countEntries(dir: string): number {
  let total = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const d = stack.pop()!;
    let entries: ReturnType<typeof readdirSync>;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return total;
    }
    for (const e of entries) {
      total++;
      if (e.isDirectory()) stack.push(join(d, e.name));
    }
  }
  return total;
}

function listShots(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => !name.startsWith('.') && lstatSync(join(dir, name)).isFile())
      .map((name) => `${name} (${lstatSync(join(dir, name)).size} bytes)`)
      .sort();
  } catch {
    return ['(unreadable)'];
  }
}

export { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES };
