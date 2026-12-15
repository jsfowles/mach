// Finds a Playwright copy already on this machine, for shots and the page tests.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const names = ['playwright', 'playwright-core'];

export const findPlaywright = async () => {
  for (const name of names) {
    try {
      return await import(name);
    } catch {}
  }
  const npx = join(homedir(), '.npm', '_npx');
  let dirs;
  try {
    dirs = readdirSync(npx);
  } catch {
    return null;
  }
  for (const dir of dirs) {
    for (const name of names) {
      const entry = join(npx, dir, 'node_modules', name, 'index.mjs');
      if (!existsSync(entry)) continue;
      try {
        return await import(pathToFileURL(entry).href);
      } catch {}
    }
  }
  return null;
};
