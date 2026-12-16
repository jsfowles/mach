// The list of boards on this machine, shared by the hub server and mock.mjs.
// One hub serves every board, so the reviewer has one address for all of them.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from 'node:fs';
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

const viewFile = join(home, 'view.json');
export const startingViews = ['desktop', 'mobile', 'both'];
export const savedView = () => {
  const view = readJson(viewFile, null)?.view;
  return startingViews.includes(view) ? view : undefined;
};
export const saveView = (view) => saveJson(viewFile, { view });

// Where publish sends boards: each host's address with the token for its store.
const targetsFile = join(home, 'share.json');
export const shareTargets = () => readJson(targetsFile, { targets: {} });
export const saveTargets = (data) => {
  saveJson(targetsFile, data);
  chmodSync(targetsFile, 0o600);
};

const updateFile = join(home, 'update.json');
const recent = (time, days) => Number.isFinite(time) && time <= Date.now() && Date.now() - time < days * 86400000;
const cached = () => readJson(updateFile, null) ?? {};
const validRelease = (value) => typeof value === 'string' && /^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(value);

// Only the detached worker contacts GitHub. The CLI reads the last completed check.
const refresh = async () => {
  const response = await fetch('https://raw.githubusercontent.com/jsfowles/mach/main/package.json', {
    signal: AbortSignal.timeout(1200), redirect: 'error',
  });
  if (!response.ok) return;
  const { version: release } = await response.json();
  if (!validRelease(release)) return;
  await withLock(updateFile, () => {
    const state = cached();
    if (state.release !== release) saveJson(updateFile, { checked: state.checked, release });
  });
};

export const checkUpdate = async () => {
  if (process.env.MACH_NO_UPDATE_CHECK === '1' || process.env.CI) return;
  try {
    const due = (state) => validRelease(state.release) && !recent(state.notified, 7);
    const last = cached();
    if ((recent(last.checked, 1) && !due(last)) || existsSync(`${updateFile}.lock`)) return;
    const launch = await withLock(updateFile, async () => {
      const state = cached();
      const stale = !recent(state.checked, 1);
      if (stale) state.checked = Date.now();
      if (due(state)) {
        const { version } = await import('../manifest.mjs');
        if (state.release.localeCompare(version, 'en', { numeric: true }) > 0) {
          console.warn(`Mach ${state.release} is available (installed ${version}). https://github.com/jsfowles/mach#updating-mach`);
        }
        state.notified = Date.now();
      }
      saveJson(updateFile, state);
      return stale;
    });
    if (launch) {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url)], { detached: true, stdio: 'ignore' });
      child.on('error', () => {});
      child.unref();
    }
  } catch {
    // Read-only installs must still work.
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

if (process.argv[1] === fileURLToPath(import.meta.url)) await refresh().catch(() => {});
