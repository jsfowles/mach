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
