// The list of boards on this machine, shared by the hub server and mock.mjs.
// One hub serves every board, so the reviewer has one address for all of them.
import { existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

export const home = process.env.MOCK_HOME ?? join(homedir(), '.mocks');
const listFile = join(home, 'boards.json');
export const stampFile = join(home, 'hub.json');
export const logFile = join(home, 'hub.log');

const readJson = (file, fallback) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
};

const saveJson = (file, data) => {
  mkdirSync(home, { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(tmp, file);
};
// Reserve the daily check before fetching so concurrent commands never wait on GitHub.
export const checkUpdate = async () => {
  if (process.env.MACH_NO_UPDATE_CHECK === '1' || process.env.CI) return;
  const file = join(home, 'update.json');
  const day = 86400000;
  const recent = (time, days) => Number.isFinite(time) && time <= Date.now() && Date.now() - time < days * day;
  const cached = () => readJson(file, null) ?? {};
  try {
    if (recent(cached().checked, 1) || existsSync(`${file}.lock`)) return;
    const reserved = await withLock(file, () => {
      const { checked, notified, release } = cached();
      if (recent(checked, 1)) return;
      const state = { checked: Date.now(), notified, release };
      saveJson(file, state);
      return state;
    });
    if (!reserved) return;
    const response = await fetch('https://raw.githubusercontent.com/jsfowles/mach/main/package.json', {
      signal: AbortSignal.timeout(1200), redirect: 'error',
    });
    if (!response.ok) return;
    const { version: latest } = await response.json();
    if (typeof latest !== 'string' || !/^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(latest)) return;
    const { version } = await import('../manifest.mjs');
    if (latest.localeCompare(version, 'en', { numeric: true }) > 0) {
      if (reserved.release === latest && recent(reserved.notified, 7)) return;
      saveJson(file, { checked: reserved.checked, release: latest, notified: reserved.checked });
      console.warn(`Mach ${latest} is available (installed ${version}). https://github.com/jsfowles/mach#updating-mach`);
    }
  } catch {
    // Offline and read-only installs must still work.
  }
};

const save = (boards) => saveJson(listFile, { boards });

// Boards whose folder still holds a board.json, as [{ id, dir }].
export const boards = () => readJson(listFile, { boards: [] }).boards.filter((b) => existsSync(join(b.dir, 'board.json')));

const slug = (dir) => basename(dir).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board';

// A rename protects readers. The lock also keeps two CLI processes from
// assigning the same link or starting a second hub before the first is ready.
export const withLock = async (file, work) => {
  const lock = `${file}.lock`;
  mkdirSync(dirname(file), { recursive: true });
  const end = Date.now() + 6500;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      if (Date.now() >= end) throw new Error(`Busy: ${lock}. If no writer is running, remove the empty lock folder and retry.`);
      await wait(25);
    }
  }
  try {
    return await work();
  } finally {
    rmdirSync(lock);
  }
};

// Adds the board and returns its id. A board keeps its id for as long as it is listed.
export const register = (dir) => withLock(listFile, () => {
  const list = boards();
  const known = list.find((b) => b.dir === dir);
  if (known) return known.id;
  const base = slug(dir);
  let id = base;
  for (let n = 2; list.some((b) => b.id === id); n += 1) id = `${base}-${n}`;
  save([...list, { id, dir }]);
  return id;
});

export const unregister = (dir) => withLock(listFile, () => save(boards().filter((b) => b.dir !== dir)));

// The repo a board belongs to, and the worktree folder when the repo sits in one.
export const place = (dir) => {
  for (let at = dir; at !== dirname(at); at = dirname(at)) {
    if (!existsSync(join(at, '.git'))) continue;
    const parent = dirname(at);
    const inWorktree = basename(dirname(parent)) === 'worktrees';
    return { project: basename(at), tree: inWorktree ? basename(parent) : '' };
  }
  return { project: basename(dirname(dir)), tree: '' };
};

export const stamp = () => readJson(stampFile, null);

// The running hub answers only when its token matches the stamp it wrote.
export const hub = async () => {
  const was = stamp();
  if (!was) return null;
  try {
    const res = await fetch(`http://127.0.0.1:${was.port}/api/boards`, { method: 'HEAD', signal: AbortSignal.timeout(2000) });
    return res.headers.get('x-hub') === was.token ? was : null;
  } catch (err) {
    if (err.cause?.code !== 'ECONNREFUSED') throw new Error('Cannot reach the board server. Retry when it responds.', { cause: err });
    return null;
  }
};

// Sharing belongs to this running hub. A restart clears it.
export const setShare = (url, build) => withLock(stampFile, async () => {
  const live = await hub();
  if (!live) throw new Error('Serve a board first.');
  if (url && live.build !== build) throw new Error('Restart the older hub before sharing. Run doctor for instructions.');
  saveJson(stampFile, { ...live, share: url });
  return live.port;
});

export const origin = (port) => `http://127.0.0.1:${port}`;
export const boardLink = (port, id) => `${origin(port)}/b/${id}/`;
