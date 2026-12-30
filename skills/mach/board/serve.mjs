#!/usr/bin/env node
// The hub: one local server for every board in one workspace on this machine.
//   node serve.mjs [board-dir] [--port 4310]
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardBuild, shellFiles } from '../manifest.mjs';
import { act, hold, iterationEdit, readRun } from './iterate.mjs';
import { tuned } from './knobs.mjs';
import { allBoards, boardLink, boards, home, hub, place, register, sortBoards, stamp, stampFile, useWorkspace, withLock, workspaceOf, workspacePort } from './registry.mjs';
import { boardState, canvasView, edits, filePart, flaw, leadRound, optionStatus, preview, remote, resolveRound, reviewFile, roundSizes, safeRel, sizesDefault, types } from './shape.mjs';
import { changeBoard, readBoard } from './store.mjs';

const shell = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args[i + 1];
};
const dirArg = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--port');
const token = `${process.pid}-${Date.now()}`;

let mine = null;
await sortBoards();
if (dirArg) {
  const dir = resolve(dirArg);
  if (!existsSync(join(dir, 'board.json'))) {
    console.error(`No board.json in ${dir}. Run mock.mjs init first.`);
    process.exit(1);
  }
  if (!process.env.MACH_WORKSPACE) useWorkspace(workspaceOf(dir));
  mine = await register(dir);
}

const live = await hub();
if (live) {
  console.log(`${mine ? `Board: ${boardLink(live.port, mine)}` : allBoards(live.port)} (already running)`);
  process.exit(0);
}

const send = (res, code, body, type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};

const sendJson = (res, code, data) => send(res, code, JSON.stringify(data), types['.json']);

const found = async (base, rel) => {
  const file = resolve(base, rel);
  const inside = file.startsWith(base + sep);
  const info = inside && safeRel(rel) ? await stat(file).catch(() => null) : null;
  return info?.isFile() ? { file, info } : null;
};

const sendFile = async (res, base, rel) => {
  const { file, info } = (await found(base, rel)) ?? {};
  if (!file) return send(res, 404, 'Not found');
  res.writeHead(200, {
    'content-type': types[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control': 'no-store',
  });
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
};

const body = (req) =>
  new Promise((done, fail) => {
    let text = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (text.length > 16384) return;
      text += chunk;
      if (text.length > 16384) fail(new Error('too large'));
    });
    req.on('end', () => {
      try {
        done(JSON.parse(text));
      } catch (err) {
        fail(err);
      }
    });
    req.on('error', fail);
  });

// mock.mjs sends these through the hub while it runs, so its writes queue
// behind changes from the board instead of racing them.
const agentEdits = ['status', 'plan', 'flow', 'route', 'add', 'round', 'choose', 'tablet', 'comment', 'note', 'brief', 'system', 'hide', 'report', 'hold', 'built'];
const edit = (dir) => (board, { op, ...input }, exists) => (agentEdits.includes(op)
  ? iterationEdit(dir, op, input) ?? edits[op](board, input, exists)
  : `Unknown edit ${op}`);


// Each board on the list gets a file watcher and its own set of open pages.
// Every change its pages hear of takes the next number, so a page that was
// away can ask for what it missed.
const open = new Map();
let count = 0;
const event = (res, data) => res.write(`id: ${token}.${count}\ndata: ${JSON.stringify(data)}\n\n`);
const tell = (id, data) => {
  const board = open.get(id);
  if (!board) return;
  count += 1;
  if (data.type === 'board') board.at = count;
  else for (const p of data.paths ?? []) board.changed.set(p, count);
  for (const res of board.clients) event(res, data);
};

// The files changed, and every file that loaded one, directly or through
// another, such as a page whose stylesheet loads a changed font.
const reach = (users, files) => {
  const out = new Set(files);
  for (const file of out) for (const user of users.get(file) ?? []) out.add(user);
  return [...out];
};

const watchBoard = ({ id, dir }) => {
  let pending = new Set();
  let timer;
  // Each file a page or another file loaded, with what loaded it.
  const users = new Map();
  // The files already there when watching began, which pages opened before,
  // as before a restart, may use without this hub knowing.
  const old = new Set(readdirSync(dir, { recursive: true }).map((n) => n.split(sep).join('/')));
  const watcher = watch(dir, { recursive: true }, (_event, name) => {
    if (!name || name.split(sep).some((part) => part.startsWith('.'))) return;
    pending.add(name.split(sep).join('/'));
    clearTimeout(timer);
    timer = setTimeout(() => {
      const names = [...pending];
      pending = new Set();
      if (names.some((n) => n.startsWith('board.json'))) tell(id, { type: 'board' });
      // An editor's temp file, renamed over the real one at once, is gone by
      // now and was never loaded.
      const files = names.filter((n) => !n.startsWith('board.json') && (users.has(n) || existsSync(join(dir, n))));
      const paths = reach(users, files);
      // A shared file no page is known to use, though one opened before may,
      // reaches every page: '*' means all.
      if (files.some((n) => !n.endsWith('.html') && !users.has(n) && old.has(n))) {
        paths.push('*');
      }
      if (paths.length > 0) tell(id, { type: 'files', paths });
    }, 80);
  });
  return { dir, watcher, clients: new Set(), users, born: count, at: 0, changed: new Map() };
};

// Notes which page or file of a board asked for one of its files, as the
// browser names it in the Referer header.
const note = (board, id, rel, from) => {
  const prefix = `/b/${id}/f/`;
  let by;
  try {
    const at = new URL(from);
    if (!hosts().includes(at.host) || !at.pathname.startsWith(prefix)) return;
    by = decodeURIComponent(at.pathname.slice(prefix.length));
  } catch {
    return;
  }
  if (by === rel) return;
  if (!board.users.has(rel)) board.users.set(rel, new Set());
  board.users.get(rel).add(by);
};

// A page back from away names the last change it heard of. From this hub it
// hears each change since; from one that has since restarted, or before this
// board was watched, it reloads the board.
const catchUp = (res, board, since) => {
  const cut = since.lastIndexOf('.');
  const from = Number(since.slice(cut + 1));
  if (since.slice(0, cut) !== token || !(from >= board.born)) return event(res, { type: 'board' });
  if (board.at > from) event(res, { type: 'board' });
  const paths = [...board.changed].filter(([, n]) => n > from).map(([p]) => p);
  if (paths.length > 0) event(res, { type: 'files', paths });
};

const sync = () => {
  const list = boards();
  for (const b of list) {
    if (open.get(b.id)?.dir === b.dir) continue;
    open.get(b.id)?.watcher.close();
    open.set(b.id, watchBoard(b));
  }
  const ids = new Set(list.map((b) => b.id));
  for (const [id, was] of open) {
    if (ids.has(id)) continue;
    was.watcher.close();
    for (const res of was.clients) res.end();
    open.delete(id);
  }
  return list;
};

// Board edits (including cuts) change the file time without adding a mock.
const latestMock = (board) => {
  const visible = canvasView(board).rows.filter((row) => row.shown && !row.option.kind)
    .flatMap(({ option, rounds }) => rounds.filter((r) => r.shown).map((r) => ({ ...r, option })));
  const newest = visible.sort((a, b) => (b.round.addedAt ?? 0) - (a.round.addedAt ?? 0))[0];
  if (!newest) return null;
  const { option, round, n, sizes } = newest;
  const group = round.group && visible.filter((r) => r.round.group === round.group);
  return {
    cover: round.src,
    size: Object.values(sizes).reduce((a, b) => b[0] > a[0] ? b : a),
    at: round.addedAt ?? 0,
    id: option.id,
    name: option.name,
    n,
    comparison: group?.length > 1 ? group.map((r) => r.option.id).sort() : undefined,
  };
};

// What the home page and the switcher show for each board.
const card = async ({ id, dir }, shared, changed) => {
  const base = { id, dir, ...place(dir), changed };
  try {
    const data = await readBoard(dir);
    const board = shared ? preview(data, { comments: false }) : data;
    const why = flaw(board);
    if (why) throw new Error(why);
    const options = board.options.filter((o) => !o.hidden && optionStatus(o) !== 'archived');
    const front = options.find((o) => optionStatus(o) === 'kept') ?? options.find((o) => optionStatus(o) !== 'cut') ?? options[0];
    const lead = front && leadRound(front);
    const sizes = Object.values(front ? roundSizes(board, front, lead) : board.sizes ?? sizesDefault);
    return {
      ...base,
      title: board.title ?? id,
      latest: shared ? undefined : latestMock(board),
      state: boardState(board),
      brief: board.brief ?? '',
      cover: front ? front.rounds[lead].src : '',
      size: sizes.reduce((wide, size) => (size[0] > wide[0] ? size : wide)),
      options: options.length,
      kept: options.filter((o) => optionStatus(o) === 'kept').length,
      rounds: options.reduce((n, o) => n + (o.rounds?.length ?? 0), 0),
      comments: options.reduce((n, o) => n + (o.rounds ?? []).reduce((m, r) => m + (r.said?.length ?? 0), 0), 0),
    };
  } catch {
    return { ...base, title: id, brief: 'board.json has an error.', size: sizesDefault.desktop, cover: '', options: 0, kept: 0, rounds: 0, comments: 0 };
  }
};

let port = Number(opt('port') ?? await workspacePort());
const hosts = () => [`127.0.0.1:${port}`, `localhost:${port}`];

const fromHere = (req) => hosts().some((h) => req.headers.origin === `http://${h}`);

const change = async (req, res, dir, apply) => {
  if (!fromHere(req) || req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(res, 403, 'Forbidden');
  let input;
  try {
    input = await body(req);
  } catch {
    return send(res, 400, 'The request did not parse');
  }
  const { board, why, broken } = await changeBoard(dir, (now, exists) => apply(now, input, exists));
  if (why) return send(res, broken ? 409 : 400, why);
  sendJson(res, 200, board);
};

// The board's published link, from what the last publish saved.
const publishedLink = (dir) => {
  try {
    const { host, slug, signIn } = JSON.parse(readFileSync(join(dir, '.mach-share.json'), 'utf8'));
    return { link: `${host}/b/${slug}/`, signIn: signIn === true };
  } catch {
    return null;
  }
};

// Saves the reviewer's sliders as a new round: a copy of the page beside the
// original, with the new values written in. The original file stays as it was.
const tuneRound = (dir) => (board, { id, round, was, now }, exists) => {
  const at = resolveRound(board, `${id}/${round}`);
  if (!at) return `No round ${id}/${round}`;
  const { src } = at.round;
  const file = filePart(src);
  const inside = () => `${realpathSync(dirname(join(dir, file)))}${sep}`.startsWith(realpathSync(dir) + sep);
  if (remote(src) || !/\.html?$/i.test(file) || !safeRel(file) || !exists(file) || !inside()) return 'Only a page in the board folder can be tuned.';
  let made;
  try {
    made = tuned(readFileSync(join(dir, file), 'utf8'), was, now);
  } catch (err) {
    return err.message;
  }
  if (made.why) return made.why;
  const stem = file.replace(/(-r\d+)?\.html?$/i, '');
  let n = at.option.rounds.length + 1;
  while (existsSync(join(dir, `${stem}-r${n}.html`))) n += 1;
  const copy = `${stem}-r${n}.html`;
  writeFileSync(join(dir, copy), made.page, { flag: 'wx' });
  const why = edits.round(board, { id, src: copy + src.slice(file.length), note: made.note, from: `${id}/${round}` }, exists);
  if (why) rmSync(join(dir, copy));
  else at.option.rounds.at(-1).tuned = true;
  return why;
};

// Publish runs the same command an agent would, one at a time per board.
const publishing = new Map();
const runMock = (command, dir) => {
  const run = () => new Promise((done) => {
    const child = spawn(process.execPath, [join(shell, 'mock.mjs'), command, dir], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, MACH_NO_UPDATE_CHECK: '1' } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', (err) => done({ code: 1, out: err.message }));
    child.on('close', (code) => done({ code, out: out.trim() }));
  });
  const turn = (publishing.get(dir) ?? Promise.resolve()).then(run);
  publishing.set(dir, turn.catch(() => {}));
  return turn;
};
// The link plus how many files differ from what was last published.
const publishedState = async (res, dir) => {
  const { code, out } = await runMock('published', dir);
  try {
    if (code === 0) return sendJson(res, 200, JSON.parse(out.split('\n').pop()));
  } catch {}
  sendJson(res, 200, publishedLink(dir) ?? { link: null });
};
const publishBoard = async (req, res, dir) => {
  if (!hosts().some((h) => req.headers.origin === `http://${h}`) || req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(res, 403, 'Forbidden');
  let input;
  try {
    input = await body(req);
  } catch {
    return send(res, 400, 'The request did not parse');
  }
  const command = input?.remove === true ? 'unpublish' : 'publish';
  const { code, out } = await runMock(command, dir);
  if (code !== 0) return send(res, 400, out || `Could not ${command}.`);
  sendJson(res, 200, { ...(publishedLink(dir) ?? { link: null }), changed: 0 });
};

// Iterate stays on this machine. Anyone else with a link can only leave feedback.
// Waiting is a POST too, so another site cannot open a line and take a request.
const iterateRoute = async (req, res, { id, dir }, path) => {
  if (path === '/api/iterate' && req.method === 'GET') {
    res.setHeader('X-Mach-Selection', '1');
    return sendJson(res, 200, readRun(dir));
  }
  if (req.method !== 'POST') return send(res, 405, 'Method not allowed');
  if (!fromHere(req) || req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(res, 403, 'Forbidden');
  let input;
  try {
    input = await body(req);
  } catch {
    return send(res, 400, 'The request did not parse');
  }
  const changed = () => tell(id, { type: 'iterate' });
  const file = join(dir, 'board.json');
  if (path === '/api/iterate/wait') return withLock(file, () => hold(dir, res, changed));
  if (path !== '/api/iterate') return send(res, 404, 'Not found');
  const run = await withLock(file, async () => act(dir, input ?? {}, await readBoard(dir)));
  if (typeof run === 'string') return send(res, 409, run);
  changed();
  sendJson(res, 200, run);
};

const boardRoute = async (req, res, { id, dir }, path, shared) => {
  if (path.startsWith('/api/iterate')) return shared ? send(res, 403, 'Forbidden') : iterateRoute(req, res, { id, dir }, path);
  if (req.method === 'POST') {
    if (path === '/api/publish') return publishBoard(req, res, dir);
    if (path === '/api/pick') return change(req, res, dir, edits.pick);
    if (path === '/api/walkthrough') return change(req, res, dir, edits.walkthrough);
    if (path === '/api/edit') return change(req, res, dir, edit(dir));
    if (path === '/api/tune') return change(req, res, dir, tuneRound(dir));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (shared) {
    if (path === '/api/board') return sendJson(res, 200, preview(await readBoard(dir), { comments: false }));
    if (path === '/api/events') return send(res, 204, '');
    if (path === '/api/published') return send(res, 403, 'Forbidden');
    const file = path.match(/^\/(f|still)\/(.*)$/);
    if (file) {
      const [, route, rel] = file;
      if (!reviewFile(rel) || (route === 'still' && !/\.html$/i.test(rel))) return send(res, 404, 'Not found');
      const real = await realpath(join(dir, rel)).catch(() => '');
      if (!real.startsWith(await realpath(dir) + sep)) return send(res, 404, 'Not found');
    }
  }

  if (path === '/') return sendFile(res, shell, 'index.html');
  if (path.startsWith('/f/')) {
    note(open.get(id), id, path.slice(3), req.headers.referer);
    return sendFile(res, dir, path.slice(3));
  }
  // Older tabs switch to live frames on 204.
  if (path.startsWith('/still/')) return send(res, 204, '');
  if (path === '/api/board') return sendFile(res, dir, 'board.json');
  if (path === '/api/published') return publishedState(res, dir);
  if (path === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 1000\n\n');
    const board = open.get(id);
    const since = req.headers['last-event-id'] ?? new URL(req.url, 'http://x').searchParams.get('since');
    if (since) catchUp(res, board, since);
    // Says where the stream stands, so the page can name it when it comes back.
    event(res, { type: 'at' });
    board.clients.add(res);
    req.on('close', () => board.clients.delete(res));
    return;
  }
  send(res, 404, 'Not found');
};

// Check file metadata before reading. Watch events are debounced and a client
// can request the index immediately after a save, before the watcher fires.
const indexCards = async (req, res, shared) => {
  const version = createHash('sha256').update(shared ? 'shared' : 'local');
  const cards = [];
  for (const entry of sync()) {
    const { id, dir } = entry;
    const file = statSync(join(dir, 'board.json'), { throwIfNoEntry: false });
    if (!file) continue;
    const key = JSON.stringify([id, dir, file.ino, file.size, file.mtimeMs, file.ctimeMs]);
    version.update(key);
    const board = open.get(id);
    if (board.cache?.key !== key) board.cache = { key };
    const view = shared ? 'shared' : 'local';
    board.cache[view] ??= card(entry, shared, file.mtimeMs);
    cards.push(board.cache[view]);
  }
  const tag = '"' + version.digest('hex') + '"';
  res.setHeader('ETag', tag);
  if (req.headers['if-none-match'] === tag) return send(res, 304);
  const list = await Promise.all(cards);
  return sendJson(res, 200, shared ? list.map(({ dir, brief, ...item }) => item) : list);
};

const route = async (req, res) => {
  const host = req.headers.host;
  const shared = !hosts().includes(host);
  const proto = req.headers['x-forwarded-proto']?.split(',').at(-1).trim();
  if (shared) {
    if (proto !== 'https' || stamp()?.share !== `https://${host}`) return send(res, 403, 'Forbidden');
    if (!['GET', 'HEAD'].includes(req.method)) return send(res, 403, 'Forbidden');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Referrer-Policy', 'same-origin');
  } else if (proto || req.headers['x-forwarded-host'] || req.headers['x-forwarded-for']) {
    return send(res, 403, 'Forbidden');
  }
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!shared && req.method === 'GET' && (path === '/api/boards' || path.endsWith('/api/board'))) {
    const share = stamp()?.share;
    if (share) res.setHeader('X-Mock-Share', share);
  }

  const [, id, rest] = path.match(/^\/b\/([^/]+)(\/.*)?$/) ?? [];
  if (id) {
    const board = sync().find((b) => b.id === id);
    if (!board) return send(res, 404, 'No such board');
    if (!rest) {
      res.writeHead(302, { location: `/b/${id}/` });
      return res.end();
    }
    return boardRoute(req, res, board, rest, shared);
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (path === '/') return sendFile(res, shell, 'home.html');
  if (path.startsWith('/_shell/') && shellFiles.includes(path.slice(8))) return sendFile(res, shell, path.slice(8));
  if (path === '/api/boards') {
    if (!shared) res.setHeader('x-hub', token);
    if (req.method === 'HEAD') return send(res, 200, '');
    return indexCards(req, res, shared);
  }
  if (path === '/favicon.ico') return send(res, 204, '');
  send(res, 404, 'Not found');
};

const server = createServer((req, res) => {
  route(req, res).catch(() => {
    if (!res.headersSent) send(res, 400, 'Bad request');
  });
});

setInterval(() => {
  for (const { clients } of open.values()) for (const res of clients) res.write(': ping\n\n');
}, 25000).unref();

const fixed = opt('port') !== undefined;
let tries = 0;
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && !fixed && tries < 20) {
    tries += 1;
    port += 1;
    server.listen(port, '127.0.0.1');
    return;
  }
  console.error(err.code === 'EADDRINUSE' ? `Port ${port} is in use.` : err.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  mkdirSync(home, { recursive: true });
  writeFileSync(stampFile, JSON.stringify({ port, token, pid: process.pid, build: boardBuild() }));
  if (mine) console.log(`Board: ${boardLink(port, mine)}`);
  console.log(allBoards(port, dirArg && place(resolve(dirArg)).project));
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    server.closeAllConnections();
    rmSync(stampFile, { force: true });
    process.exit(0);
  });
}
