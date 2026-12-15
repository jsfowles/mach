#!/usr/bin/env node
// The hub: one local server for every board on this machine.
//   node serve.mjs [board-dir] [--port 4310]
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readdirSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardBuild } from '../manifest.mjs';
import { boardLink, boards, home, hub, origin, place, register, stamp, stampFile } from './registry.mjs';
import { edits, flaw, leadRound, optionStatus, roundStatus, safeRel, sizesDefault } from './shape.mjs';
import { makeStills } from './stills.mjs';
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
if (dirArg) {
  const dir = resolve(dirArg);
  if (!existsSync(join(dir, 'board.json'))) {
    console.error(`No board.json in ${dir}. Run mock.mjs init first.`);
    process.exit(1);
  }
  mine = await register(dir);
}

const live = await hub();
if (live) {
  console.log(`${mine ? `Board: ${boardLink(live.port, mine)}` : `All boards: ${origin(live.port)}/`} (already running)`);
  process.exit(0);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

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
// behind the reviewer's picks and comments instead of racing them.
const agentEdits = ['status', 'add', 'round', 'comment', 'note', 'brief', 'system', 'hide', 'report'];
const edit = (board, { op, ...input }, exists) => (agentEdits.includes(op) ? edits[op](board, input, exists) : `Unknown edit ${op}`);

const stills = makeStills();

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
  else for (const p of data.paths) board.changed.set(p, count);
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
        stills.drop(id);
        paths.push('*');
      } else for (const p of paths) stills.drop(id, p);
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
    stills.drop(b.id);
    open.set(b.id, watchBoard(b));
  }
  for (const [id, was] of open) {
    if (list.some((b) => b.id === id)) continue;
    was.watcher.close();
    for (const res of was.clients) res.end();
    open.delete(id);
    stills.drop(id);
  }
  return list;
};

// What the home page and the switcher show for each board.
const card = async ({ id, dir }, shared) => {
  const base = { id, dir, ...place(dir), changed: statSync(join(dir, 'board.json')).mtimeMs };
  try {
    const data = await readBoard(dir);
    const board = shared ? preview(data) : data;
    const why = flaw(board);
    if (why) throw new Error(why);
    const options = board.options.filter((o) => !o.hidden);
    const front = options.find((o) => optionStatus(o) === 'kept') ?? options.find((o) => optionStatus(o) !== 'cut') ?? options[0];
    const sizes = Object.values(board.sizes ?? sizesDefault);
    return {
      ...base,
      title: board.title ?? id,
      brief: board.brief ?? '',
      cover: front ? front.rounds[leadRound(front)].src : '',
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

let port = Number(opt('port') ?? 4310);
const hosts = () => [`127.0.0.1:${port}`, `localhost:${port}`];

const change = async (req, res, dir, apply, shared = false) => {
  const sameOrigin = shared ? req.headers.origin === `https://${req.headers.host}` : hosts().some((h) => req.headers.origin === `http://${h}`);
  if (!sameOrigin || req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(res, 403, 'Forbidden');
  let input;
  try {
    input = await body(req);
  } catch {
    return send(res, 400, 'The request did not parse');
  }
  const { board, why, broken } = await changeBoard(dir, (now, exists) => {
    if (shared) {
      if (stamp()?.share !== req.headers.origin) return 'Sharing stopped.';
      const { id, round, status } = input ?? {};
      const option = now.options.find((o) => o.id === id && !o.hidden);
      if (!Number.isInteger(round) || !option?.rounds[round - 1]) return 'Round unavailable.';
      if (apply === edits.pick && (!['kept', 'open'].includes(status) || roundStatus(option, round - 1) === 'cut')) return 'Only Keep is available.';
    }
    return apply(now, input, exists);
  });
  if (why) return send(res, broken ? 409 : 400, why);
  sendJson(res, 200, shared ? preview(board) : board);
};

const shellFiles = [
  'mach.svg', 'mark.svg', 'geist.woff2', 'geist-mono.woff2',
  'board.css', 'board.js', 'camera.js', 'dom.js', 'frames.js', 'rows.js', 'shape.mjs', 'boards.js', 'home.css', 'home.js',
];

const still = async (req, res, id, dir, rel) => {
  if (!(await found(dir, rel))) return send(res, 404, 'Not found');
  const url = `${origin(port)}/b/${id}/f/${rel.split('/').map(encodeURIComponent).join('/')}`;
  const { code, headers, body } = await stills.reply({ id, path: rel, url, query: new URL(req.url, 'http://x').searchParams });
  res.writeHead(code, headers);
  res.end(body);
};

// GET and save responses expose the same review fields.
const preview = ({ title, sizes, options }) => ({
  title, sizes,
  options: options.filter((o) => !o.hidden).map((o) => ({
    id: o.id, name: o.name, axis: o.axis,
    rounds: o.rounds.map(({ src, note, said }, i) => ({ src, note, said, status: roundStatus(o, i) })),
  })),
});

const boardRoute = async (req, res, { id, dir }, path, shared) => {
  if (req.method === 'POST') {
    if (path === '/api/pick') return change(req, res, dir, edits.pick, shared);
    if (path === '/api/comment') return change(req, res, dir, edits.comment, shared);
    if (shared) return send(res, 403, 'Forbidden');
    if (path === '/api/edit') return change(req, res, dir, edit);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (shared) {
    if (path === '/api/board') return sendJson(res, 200, preview(await readBoard(dir)));
    if (path === '/api/events') return send(res, 204, '');
    const file = path.match(/^\/(f|still)\/(.*)$/);
    if (file) {
      const [, route, rel] = file;
      const ext = extname(rel).toLowerCase();
      if (!safeRel(rel) || !types[ext] || ['.txt', '.map', '.json'].includes(ext) || (route === 'still' && ext !== '.html')) return send(res, 404, 'Not found');
      const real = await realpath(join(dir, rel)).catch(() => '');
      if (!real.startsWith(await realpath(dir) + sep)) return send(res, 404, 'Not found');
    }
  }

  if (path === '/') return sendFile(res, shell, 'index.html');
  if (path.startsWith('/f/')) {
    note(open.get(id), id, path.slice(3), req.headers.referer);
    return sendFile(res, dir, path.slice(3));
  }
  if (path.startsWith('/still/')) return still(req, res, id, dir, path.slice(7));
  if (path === '/api/board') return sendFile(res, dir, 'board.json');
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

const route = async (req, res) => {
  const host = req.headers.host;
  const shared = !hosts().includes(host);
  const proto = req.headers['x-forwarded-proto']?.split(',').at(-1).trim();
  if (shared) {
    if (proto !== 'https' || stamp()?.share !== `https://${host}`) return send(res, 403, 'Forbidden');
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) return send(res, 403, 'Forbidden');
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
    const list = await Promise.all(sync().map((entry) => card(entry, shared)));
    return sendJson(res, 200, shared ? list.map(({ dir, brief, ...item }) => item) : list);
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
  console.log(`All boards: ${origin(port)}/`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  // Open requests end with no answer rather than an error, so boards ask for
  // their stills again once the hub is back.
  process.on(signal, async () => {
    server.close();
    server.closeAllConnections();
    rmSync(stampFile, { force: true });
    await Promise.race([stills.close(), new Promise((done) => setTimeout(done, 2000))]);
    process.exit(0);
  });
}
