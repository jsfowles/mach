// The lists of boards on this machine, shared by the hub servers and mock.mjs.
// Boards split into workspaces, one per GitHub owner, and each workspace has its
// own list and hub. A hub, its home page and any tunnel to it never show
// another workspace's boards.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

// Settings, publish hosts and examples live in the base folder. The local
// workspace, for boards outside any GitHub repo, keeps its list there too.
export const base = process.env.MOCK_HOME ?? join(homedir(), '.mocks');
export const local = 'local';
export let workspace;
export let home;
let listFile;
export let stampFile;
export let logFile;
const folder = (name) => (name === local ? base : join(base, 'workspaces', name));
export const useWorkspace = (name) => {
  workspace = name;
  home = folder(name);
  listFile = join(home, 'boards.json');
  stampFile = join(home, 'hub.json');
  logFile = join(home, 'hub.log');
};
useWorkspace(process.env.MACH_WORKSPACE ?? local);

const validName = (name) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(name);

// A .mach/workspace file names the workspace for every board below it. Otherwise
// the GitHub owner of the repo's origin remote does, and other boards stay local.
export const workspaceOf = (dir) => {
  let at = dir;
  while (!existsSync(at) && at !== dirname(at)) at = dirname(at);
  for (let up = at; up !== dirname(up); up = dirname(up)) {
    const file = join(up, '.mach', 'workspace');
    if (!existsSync(file)) continue;
    const name = readFileSync(file, 'utf8').trim().toLowerCase();
    if (validName(name)) return name;
    throw new Error(`${file} needs a name of lowercase letters, numbers and dashes.`);
  }
  const { stdout } = spawnSync('git', ['-C', at, 'remote', 'get-url', 'origin'], { encoding: 'utf8' });
  const owner = stdout?.trim().match(/github\.com[:/]([^/]+)\//)?.[1]?.toLowerCase();
  return owner && validName(owner) ? owner : local;
};

export const workspaces = () => {
  try {
    return [local, ...readdirSync(join(base, 'workspaces')).filter(validName).sort()];
  } catch {
    return [local];
  }
};

const readJson = (file, fallback) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
};

const saveJson = (file, data) => {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(tmp, file);
};

const viewFile = join(base, 'view.json');
export const startingViews = ['desktop', 'mobile', 'both'];
export const savedView = () => {
  const view = readJson(viewFile, null)?.view;
  return startingViews.includes(view) ? view : undefined;
};
export const saveView = (view) => saveJson(viewFile, { view });

// Where publish sends boards: each host's address with the token for its store.
const targetsFile = join(base, 'share.json');
export const shareTargets = () => readJson(targetsFile, { targets: {} });
export const saveTargets = (data) => {
  saveJson(targetsFile, data);
  chmodSync(targetsFile, 0o600);
};

// The Codex chat to wake for each board folder.
const runnersFile = join(base, 'codex.json');
export const runners = () => readJson(runnersFile, {});
export const changeRunners = (edit) => withLock(runnersFile, () => {
  const list = runners();
  edit(list);
  saveJson(runnersFile, list);
  chmodSync(runnersFile, 0o600);
});

const updateFile = join(base, 'update.json');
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

const listOf = (name) => join(folder(name), 'boards.json');
const read = (file) => readJson(file, { boards: [] }).boards;
const save = (boards, file = listFile) => saveJson(file, { boards, split: true });

// Boards whose folder still holds a board.json, as [{ id, dir }].
export const boards = () => read(listFile).filter((b) => existsSync(join(b.dir, 'board.json')));

const slug = (dir) => basename(dir).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'board';
const freeId = (list, dir) => {
  const base = slug(dir);
  let id = base;
  for (let n = 2; list.some((b) => b.id === id); n += 1) id = `${base}-${n}`;
  return id;
};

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

// Before workspaces, every board sat in one list. Move each board in it to its
// own workspace once, and keep boards outside GitHub repos where they are.
export const sortBoards = async () => {
  const file = listOf(local);
  if (!existsSync(file) || readJson(file, {}).split) return;
  await withLock(file, async () => {
    const data = readJson(file, { boards: [] });
    if (data.split) return;
    const moving = {};
    const stay = [];
    for (const b of data.boards) {
      const name = existsSync(b.dir) ? workspaceOf(b.dir) : local;
      if (name === local) stay.push(b);
      else (moving[name] ??= []).push(b);
    }
    for (const [name, moved] of Object.entries(moving)) {
      await withLock(listOf(name), () => {
        const list = read(listOf(name));
        for (const b of moved) if (!list.some((x) => x.dir === b.dir)) list.push({ id: list.some((x) => x.id === b.id) ? freeId(list, b.dir) : b.id, dir: b.dir });
        save(list, listOf(name));
      });
    }
    save(stay, file);
  });
};

// Adds the board and returns its id. A board keeps its id for as long as it is listed.
// A board that moved workspace leaves its old list.
export const register = (dir) => withLock(listFile, async () => {
  const list = read(listFile);
  const known = list.find((b) => b.dir === dir);
  if (known) return known.id;
  for (const name of workspaces()) {
    if (name === workspace || !read(listOf(name)).some((b) => b.dir === dir)) continue;
    await withLock(listOf(name), () => save(read(listOf(name)).filter((b) => b.dir !== dir), listOf(name)));
  }
  // A missing folder may come back, so its board stays listed. It gives up its
  // link when a board that is here needs it, as after a move.
  const id = freeId(boards(), dir);
  save([...list.map((b) => (b.id === id ? { ...b, id: freeId([...list, { id }], b.dir) } : b)), { id, dir }]);
  return id;
});

// Each workspace keeps one port, so its links and browser state survive restarts.
const portsFile = join(base, 'ports.json');
export const workspacePort = () => withLock(portsFile, () => {
  const ports = readJson(portsFile, { [local]: 4310 });
  if (!ports[workspace]) {
    ports[workspace] = Math.max(4310, ...Object.values(ports)) + 1;
    saveJson(portsFile, ports);
  }
  return ports[workspace];
});

export const unregister = (dir) => withLock(listFile, () => save(read(listFile).filter((b) => b.dir !== dir)));

// A linked checkout can have a different folder name from its main repo.
const linkedProjects = new Map();
const linkedProject = (at) => {
  if (!linkedProjects.has(at)) {
    const { stdout } = spawnSync('git', ['-C', at, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
    const common = stdout?.trim();
    linkedProjects.set(at, common && basename(common) === '.git' ? basename(dirname(common)) : basename(at));
  }
  return linkedProjects.get(at);
};

// The project a board belongs to, and the worktree folder when its repo sits in one.
// Without a repo, the folder that holds .mocks is the project.
export const place = (dir) => {
  for (let at = dir; at !== dirname(at); at = dirname(at)) {
    const git = join(at, '.git');
    if (!existsSync(git)) continue;
    const parent = dirname(at);
    const inWorktree = basename(dirname(parent)) === 'worktrees';
    const linked = statSync(git).isFile();
    const project = linked ? linkedProject(at) : basename(at);
    const tree = inWorktree ? basename(parent) : linked && project !== basename(at) ? basename(at) : '';
    return { project, tree };
  }
  const parent = dirname(dir);
  return { project: basename(basename(parent) === '.mocks' ? dirname(parent) : parent), tree: '' };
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
export const allBoards = (port, project) => project
  ? `Project boards: ${origin(port)}/?project=${encodeURIComponent(project)}`
  : `Boards: ${origin(port)}/`;
export const boardLink = (port, id) => `${origin(port)}/b/${id}/`;

if (process.argv[1] === fileURLToPath(import.meta.url)) await refresh().catch(() => {});
