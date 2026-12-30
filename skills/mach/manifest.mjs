// Only these files belong in a distribution or an installed skill.
import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, mkdirSync, readFileSync, rmSync, constants } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const version = '1.0.0';
export const source = dirname(fileURLToPath(import.meta.url));
export const sample = ['board.json', '01.html', '01-r2.html', '02.html', 'system/tokens.css', 'room.css', 'room.js'];
// The board page's own files, which the hub serves and an export copies.
export const shellFiles = [
  'mach.svg', 'mark.svg', 'icon.svg', 'geist.woff2', 'geist-mono.woff2',
  'board.css', 'board.js', 'camera.js', 'dom.js', 'frames.js', 'rows.js', 'shape.mjs', 'boards.js', 'home.css', 'home.js',
  'iterate.css', 'iterate.js', 'tune.css', 'tune.js', 'knobs.mjs',
];
export const files = [
  'SKILL.md', 'manifest.mjs', 'agents/openai.yaml', 'brand.mjs', 'brand-template.md',
  ...['BOARD', 'DESIGN', 'INLINE', 'open', 'explore', 'flow', 'animate', 'iterate', 'compare', 'review', 'share', 'status', 'brands', 'system', 'draw']
    .map((file) => `reference/${file}.md`),
  ...['ux-reasoning', 'interaction', 'layout', 'typography', 'color', 'copy', 'motion', 'accessibility', 'technical', 'performance', 'native', 'walkthrough']
    .map((file) => `reference/${file}.md`),
  'sketch/kit.js',
  ...sample.map((file) => `example/${file}`),
  ...[
    'mach.svg', 'mark.svg', 'icon.svg', 'geist.woff2', 'geist-mono.woff2', 'geist-OFL.txt',
    'board.css', 'board.js', 'boards.js', 'camera.js', 'dom.js', 'frames.js', 'home.css', 'home.html',
    'home.js', 'index.html', 'iterate.css', 'iterate.js', 'iterate.mjs', 'knobs.mjs', 'mock.mjs', 'parts.mjs', 'registry.mjs', 'rows.js', 'serve.mjs',
    'shape.mjs', 'store.mjs', 'audit.mjs', 'parity.mjs', 'system.html', 'tune.css', 'tune.js',
  ].map((file) => `board/${file}`),
];

// Compare the running hub with the installed board, even across separate copies.
export const boardBuild = () => {
  const hash = createHash('sha256');
  for (const file of files) {
    if (file.startsWith('board/')) hash.update(file).update(readFileSync(join(source, file)));
  }
  return hash.digest('hex');
};

export const checkFiles = () => {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Mach needs Node.js 22 or newer.');
  for (const file of files) {
    if (!lstatSync(join(source, file), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing or invalid ${file}. Get the complete Mach folder and retry.`);
    }
  }
};

export const copy = (from, to, paths) => {
  mkdirSync(dirname(to), { recursive: true });
  mkdirSync(to);
  try {
    for (const file of paths) {
      mkdirSync(dirname(join(to, file)), { recursive: true });
      copyFileSync(join(from, file), join(to, file), constants.COPYFILE_EXCL);
    }
  } catch (err) {
    rmSync(to, { recursive: true, force: true });
    throw err;
  }
};
