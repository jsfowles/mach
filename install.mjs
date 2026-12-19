import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkFiles, copy, files, source } from './skills/mach/manifest.mjs';

const exists = (path) => lstatSync(path, { throwIfNoEntry: false });
const matches = (dir) => files.every((file) => {
  const path = join(dir, file);
  return exists(path)?.isFile() && readFileSync(path).equals(readFileSync(join(source, file)));
});

const install = (args) => {
  const usage = 'Usage: node install.mjs [--codex | --claude] [--demo]';
  if (args.includes('--help')) return console.log(usage);
  if (args.some((arg) => !['--codex', '--claude', '--demo'].includes(arg)) ||
      (args.includes('--codex') && args.includes('--claude'))) throw new Error(usage);

  checkFiles();
  const roots = new Set();
  if (!args.includes('--claude')) roots.add(join(homedir(), '.agents', 'skills'));
  if (!args.includes('--codex')) roots.add(resolve(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'skills'));
  const alias = join(source, '..', 'mock');
  if (!exists(join(alias, 'SKILL.md'))?.isFile()) throw new Error('Missing compatibility skill. Get the complete Mach release.');

  // Check both before writing. A linked skills directory may satisfy both installs.
  const destinations = [...roots].map((root) => join(root, 'mach'));
  for (const dir of destinations) {
    if (exists(dir) && !matches(dir)) throw new Error(`Existing skill at ${dir}. Move it aside first or select the other app. No files changed.`);
  }
  for (const dir of destinations) {
    if (exists(dir)) console.log('Already installed:', dir);
    else {
      copy(source, dir, files);
      console.log('Installed:', dir);
    }
    const legacy = join(dir, '..', 'mock');
    if (!exists(legacy)) copy(alias, legacy, ['SKILL.md']);
    else console.log('Kept existing mock skill:', legacy);
  }
  const cli = join(destinations[0], 'board', 'mock.mjs');
  console.log('Each project keeps its boards in its own .mocks folder.');
  console.log('Start a new chat and ask “Use Mach to open the example board.”');
  console.log(`Check setup: node "${cli}" doctor\nTry it: node "${cli}" demo`);
  if (args.includes('--demo')) execFileSync(process.execPath, [cli, 'demo'], { stdio: 'inherit' });
};

try {
  install(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
