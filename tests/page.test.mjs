import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { copy, files, source } from '../skills/mach/manifest.mjs';
import { canvasView } from '../skills/mach/board/shape.mjs';
import { makeWorld, salon } from './world.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const listen = async (w, query, signal, slug = 'navigation') => {
  const res = await fetch(`${w.hub}/b/${slug}/api/events${query}`, { signal });
  const heard = [];
  (async () => {
    const text = new TextDecoder();
    let buf = '';
    for await (const chunk of res.body) {
      buf += text.decode(chunk, { stream: true });
      for (let cut = buf.indexOf('\n\n'); cut >= 0; cut = buf.indexOf('\n\n')) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        const data = block.match(/^data: (.*)$/m)?.[1];
        if (data) heard.push({ id: block.match(/^id: (.*)$/m)?.[1], ...JSON.parse(data) });
      }
    }
  })().catch(() => {});
  return heard;
};

const race = async (w) => {
  const base = `${w.hub}/b/navigation`;
  const post = (path, data) => fetch(base + path, { method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify(data) });
  let lost = 0;
  let bad = 0;
  for (let round = 0; round < 20; round += 1) {
    const want = ['01', '05', '09'].map((id, i) => ({ id, status: ['kept', 'cut', 'open'][(round + i) % 3] }));
    const res = await Promise.all([...want.map((pick) => post('/api/pick', pick)), post('/api/edit', { op: 'comment', id: '05', round: 1, text: `c${round}` })]);
    bad += res.filter((r) => r.status !== 200).length;
    const board = await (await fetch(`${base}/api/board`)).json();
    for (const pick of want) if (board.options.find((o) => o.id === pick.id).rounds.at(-1).status !== pick.status) lost += 1;
    if (board.options[1].rounds[0].said?.at(-1) !== `c${round}`) lost += 1;
  }
  assert.deepEqual({ lost, bad }, { lost: 0, bad: 0 });
};

// A shared file that was there before the hub began watching may be used by a
// page opened earlier, as before a hub restart, so its change reaches every
// page, though the hub has since seen other pages load other files.
const restarted = async (w) => {
  writeFileSync(join(w.nav, 'shared.css'), 'p{color:red}');
  writeFileSync(join(w.nav, 'own.css'), 'p{color:blue}');
  writeFileSync(join(w.nav, 'own.html'), '<!doctype html><link rel="stylesheet" href="own.css"><p>Own</p>');
  w.cli('stop');
  w.cli('serve', w.nav, '--port', new URL(w.hub).port);
  const stop = new AbortController();
  const heard = await listen(w, '', stop.signal);
  await fetch(`${w.hub}/b/navigation/f/own.css`, { headers: { referer: `${w.hub}/b/navigation/f/own.html` } });
  const next = async (from) => {
    for (let i = 0; i < 30 && !heard.slice(from).some((m) => m.type === 'files'); i += 1) await sleep(100);
    return heard.slice(from).find((m) => m.type === 'files')?.paths ?? [];
  };
  let from = heard.length;
  writeFileSync(join(w.nav, 'shared.css'), 'p{color:green}');
  assert.ok((await next(from)).includes('*'), 'a shared file no page is known to use reaches every page');
  from = heard.length;
  writeFileSync(join(w.nav, 'own.css'), 'p{color:green}');
  assert.deepEqual((await next(from)).toSorted(), ['own.css', 'own.html'], 'a file a page is known to use reaches that page');
  from = heard.length;
  writeFileSync(join(w.nav, 'fresh.css'), 'p{color:green}');
  assert.ok(!(await next(from)).includes('*'), 'a file made since watching began reaches no other page');
  stop.abort();
};

const inWorld = (run, opts) => async () => {
  const w = await makeWorld(opts);
  try {
    await run(w);
  } finally {
    w.close();
  }
};

test('simultaneous boards with the same name get distinct links', inWorld(async (w) => {
  const dirs = Array.from({ length: 10 }, (_, i) => join(w.root, String(i), 'review'));
  for (const dir of dirs) w.save(dir, salon());
  const replies = await Promise.all(dirs.map((dir) => w.run('serve', dir)));
  const links = replies.map(({ stdout }) => stdout.split(' ')[1]);
  assert.equal(new Set(links).size, dirs.length);
  const list = w.cli('list');
  dirs.forEach((dir, i) => assert.ok(list.includes(`${links[i]}  ${dir}`)));
}));

test('summary respects the scope and leaves forgotten boards unlisted', inWorld(async (w) => {
  const summary = w.cli('summary', w.nav, '--only', '05');
  assert.match(summary, /05 Before opening/);
  assert.doesNotMatch(summary, /In the chair|Two clients/);
  assert.throws(() => w.cli('summary', w.nav, '--only', 'absent'), /No matching option/);
  w.cli('forget', w.wheel);
  assert.match(w.cli('summary', w.wheel), /not served/);
  assert.ok(!w.cli('list').includes(w.wheel));
}));

test('a board whose folder goes missing comes back, and gives up its link only when another needs it', inWorld(async (w) => {
  const away = `${w.wheel}-away`;
  const add = async (at) => {
    const dir = join(w.root, at);
    w.save(dir, salon());
    return (await w.run('serve', dir)).stdout.split(' ')[1];
  };
  const link = (dir) => w.cli('list').split('\n').find((line) => line.endsWith(`  ${dir}`))?.split('  ')[0];
  const was = link(w.wheel);
  renameSync(w.wheel, away);
  await add('one/other');
  assert.equal(link(w.wheel), undefined);
  renameSync(away, w.wheel);
  assert.equal(link(w.wheel), was);
  renameSync(w.wheel, away);
  assert.equal(await add(`two/${basename(w.wheel)}`), was);
  renameSync(away, w.wheel);
  assert.ok(link(w.wheel) && link(w.wheel) !== was);
}));

test('one round is named the same way by every command', inWorld(async (w) => {
  w.cli('keep', w.nav, '05/1');
  w.cli('quote', w.nav, '05/1', 'Good photo');
  w.cli('cut', w.nav, '05/2');
  const { rounds } = (await w.read(w.nav)).options[1];
  assert.deepEqual(rounds.map((r) => r.status), ['kept', 'cut']);
  assert.deepEqual(rounds[0].said, ['Good photo']);
  assert.throws(() => w.cli('keep', w.nav, '05/1', '--round', '2'), /round once/);
  assert.throws(() => w.cli('keep', w.nav, '05/0'), /such as 01\/2/);
}));

test('a second installation recognizes the same hub and warns when versions differ', inWorld(async (w) => {
  const other = join(w.root, 'second install');
  copy(source, other, files);
  const env = { HOME: w.root, USERPROFILE: w.root, MACH_NO_UPDATE_CHECK: '1', MOCK_HOME: join(w.root, 'home') };
  const run = (...args) => {
    const result = spawnSync(process.execPath, [join(other, 'board/mock.mjs'), ...args], { env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stderr;
  };
  const original = w.cli('list');
  assert.doesNotMatch(run('doctor'), /different version/);
  appendFileSync(join(other, 'board/serve.mjs'), '\n// Updated hub\n');
  assert.match(run('doctor'), /different version.*idle.*stop/);
  assert.match(run('serve', w.nav), /different version/);
  assert.equal(w.cli('list'), original);
  const start = w.cli('start').trim();
  run('round', w.nav, '01', '--src', 'tall.html');
  w.cli('quote', w.nav, '01', 'Keep the heading');
  run('report', w.nav, '01/2', '--start', start, '--data', '{"tools":["Mock"]}');
  const board = await w.read(w.nav);
  assert.equal(board.options[0].rounds[1].run, 0);
  assert.deepEqual(board.options[0].rounds[1].said, ['Keep the heading']);
  assert.ok(board.runs[0].allMs >= 0);
}));

test('the board has no comment endpoint and cut rounds can be restored', inWorld(async (w) => {
  const post = (op, data) => fetch(`${w.hub}/b/navigation/api/${op}`, {
    method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify(data),
  });
  const ref = { id: '01', round: 1 };
  assert.equal((await post('comment', { ...ref, text: 'Feedback' })).status, 405);
  for (const status of ['cut', 'open']) {
    const response = await post('pick', { ...ref, status });
    assert.equal(response.status, 200);
    const view = canvasView(await response.json());
    assert.equal(view.rows[0].rounds[0].shown, status === 'open');
  }
}));

test('the project index links to the newest visible round across worktrees', inWorld(async (w) => {
  const board = salon();
  board.options[0].rounds[0].addedAt = 10;
  board.options[0].rounds[0].status = 'kept';
  board.options[1].rounds[0].addedAt = 20;
  Object.assign(board.options[1].rounds[1], { addedAt: 30, archived: true });
  Object.assign(board.options[2].rounds[0], { addedAt: 40, status: 'cut' });
  w.save(w.nav, board);
  const cards = await (await fetch(w.hub + '/api/boards')).json();
  const site = cards.filter((b) => b.project === 'site');
  assert.deepEqual(site.map((b) => b.tree).sort(), ['nav-task', 'wheel-task']);
  const { latest } = site.find((b) => b.id === 'navigation');
  assert.equal(latest.cover, '05.html');
  assert.equal(latest.at, 20);
  assert.equal(latest.n, 1);
  assert.ok(w.cli('list', join(w.nav, '..', '..')).includes(w.hub + '/?project=site'));
}));

test('the project index reuses unchanged cards and refreshes after a save', inWorld(async (w) => {
  const endpoint = w.hub + '/api/boards';
  const first = await fetch(endpoint);
  const headers = { 'if-none-match': first.headers.get('etag') };
  const before = await first.json();
  assert.ok(headers['if-none-match']);
  const same = await fetch(endpoint, { headers });
  assert.equal(same.status, 304);
  assert.equal(await same.text(), '');

  const board = await w.read(w.nav);
  board.title = 'New navigation';
  w.save(w.nav, board);
  const update = await fetch(endpoint, { headers });
  assert.equal(update.status, 200);
  assert.notEqual(update.headers.get('etag'), headers['if-none-match']);
  const after = await update.json();
  assert.equal(after.find((b) => b.id === 'navigation').title, board.title);
  assert.deepEqual(after.find((b) => b.id === 'wheel'), before.find((b) => b.id === 'wheel'));
}));

test('a live review link is read-only and omits comments', inWorld(async (w) => {
  const host = 'mock.ngrok.app';
  const origin = 'https://' + host;
  const get = (path, headers = {}, method = 'GET', body) => new Promise((resolve, reject) => {
    const req = request(w.hub + path, { method, headers: { host, 'x-forwarded-proto': 'https', ...headers } }, (res) => {
      let data = '';
      res.setEncoding('utf8').on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ code: res.statusCode, data, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });
  const path = '/b/navigation/';
  const post = (op, input, headers) => get(path + 'api/' + op, { origin, 'content-type': 'application/json', ...headers }, 'POST', JSON.stringify(input));
  w.cli('quote', w.nav, '01', 'First impression');
  w.cli('keep', w.nav, '05', '--round', '1');
  w.cli('cut', w.nav, '05', '--round', '2');
  w.cli('hide', w.nav, '09');
  w.cli('note', w.nav, '01', 'Local note');
  w.cli('report', w.nav, '01/1', '--data', '{"tools":["Mock"],"model":"Local only","firstMs":1,"allMs":1,"totalMs":2}');
  const original = await w.read(w.nav);
  symlinkSync(w.wheel, join(w.nav, 'outside'), 'junction');
  assert.equal((await get('/')).code, 403);
  for (const bad of ['http://' + host, 'https://' + host + path]) assert.throws(() => w.cli('share', bad), /HTTPS origin/);
  w.cli('share', 'https://' + host);
  assert.ok(w.cli('summary', w.nav).includes(`Review link: ${origin}${path}`));
  assert.equal((await get('/', { host: 'other.ngrok.app' })).code, 403);
  assert.equal((await get('/', { host: new URL(w.hub).host })).code, 403);
  assert.equal((await get('/', { 'x-forwarded-proto': 'https, http' })).code, 403);
  for (const url of ['/', path, '/_shell/board.js', path + 'f/01.html']) assert.equal((await get(url)).code, 200);
  const local = await fetch(w.hub + '/api/boards');
  await local.json();
  const cards = await get('/api/boards', { 'if-none-match': local.headers.get('etag') });
  assert.equal(cards.code, 200);
  assert.notEqual(cards.headers.etag, local.headers.get('etag'));
  assert.equal(JSON.parse(cards.data).length, 3);
  const nav = JSON.parse(cards.data).find((card) => card.id === 'navigation');
  assert.equal(nav.cover, '05.html');
  assert.equal(nav.kept, 1);
  assert.equal(nav.comments, 0);
  assert.equal(nav.brief, undefined);
  assert.equal(nav.latest, undefined);
  assert.equal(cards.headers['x-hub'], undefined);
  assert.ok(!cards.data.includes(w.root));
  const board = await get(path + 'api/board');
  const review = JSON.parse(board.data);
  assert.equal(review.options.length, 2);
  assert.equal(review.runs, undefined);
  assert.equal(review.options[0].rounds[0].run, undefined);
  assert.equal(review.options[0].rounds[0].said, undefined);
  assert.equal(review.options[1].rounds[0].status, 'kept');
  assert.equal((await get(path + 'api/published')).code, 403);
  for (const file of ['f/board.json', 'f/outside/01.html', 'still/board.json']) assert.equal((await get(path + file)).code, 404);
  for (const op of ['pick', 'comment', 'edit']) assert.equal((await get(path + 'api/' + op, { origin: w.hub }, 'POST')).code, 403);
  const pick = { id: '01', round: 1, status: 'kept' };
  const comment = { id: '05', round: 1, text: 'Keep the first layout ☀️\n"Round one"' };
  for (const headers of [{ origin: 'https://other.ngrok.app' }, { origin: 'null' }, { 'content-type': 'text/plain' }]) {
    assert.equal((await post('comment', comment, headers)).code, 403);
  }
  assert.equal((await post('edit', { op: 'hide', id: '01' })).code, 403);
  for (const status of ['kept', 'cut', 'open']) {
    assert.equal((await post('pick', { ...pick, status })).code, 403);
    assert.equal((await post('walkthrough', { direction: 'one', status })).code, 403);
  }
  assert.equal((await post('comment', comment)).code, 403);
  assert.equal(board.code, 200);
  assert.equal(review.brief, undefined);
  assert.equal(review.log, undefined);
  assert.ok(!board.data.includes('Local note'));
  assert.deepEqual(await w.read(w.nav), original);
  w.cli('unshare');
  assert.equal((await get(path)).code, 403);
  assert.equal((await post('comment', comment)).code, 403);
  assert.equal((await fetch(w.hub + path)).status, 200);
}));

test('a malformed round cannot change picks or post to the latest round', inWorld(async (w) => {
  const before = await w.read(w.nav);
  assert.throws(() => w.cli('cut', w.nav, '05', '--round'), /round/);
  assert.throws(() => w.cli('cut', w.nav, '05', '--roun', '1'), /roun/);
  assert.throws(() => w.cli('quote', w.nav, '05', 'Oops', '--round', 'NaN'), /round/);
  assert.deepEqual(await w.read(w.nav), before);
}));

test('the local hub refuses writes from another site', inWorld(async (w) => {
  const before = await w.read(w.nav);
  const json = 'application/json';
  for (const headers of [{ origin: 'https://other.example', 'content-type': json }, { 'content-type': json }, { origin: w.hub, 'content-type': 'text/plain' }]) {
    const res = await fetch(`${w.hub}/b/navigation/api/edit`, { method: 'POST', headers, body: JSON.stringify({ op: 'brief', text: 'Changed' }) });
    assert.equal(res.status, 403);
  }
  assert.deepEqual(await w.read(w.nav), before);
}));

test('system and feedback save together, and only files can be used as sources', inWorld(async (w) => {
  const css = 'system/tokens.css';
  mkdirSync(join(w.nav, 'system'));
  writeFileSync(join(w.nav, css), 'body { color: navy }');
  const comment = { op: 'comment', id: '01', round: 1, text: 'Keep the type' };
  const [response] = await Promise.all([
    fetch(w.hub + '/b/navigation/api/edit', {
      method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify(comment),
    }),
    w.run('system', w.nav, css),
    w.run('keep', w.nav, '01', '--round', '1'),
  ]);
  assert.equal(response.status, 200);
  const board = await w.read(w.nav);
  assert.equal(board.system, css);
  assert.deepEqual(board.options[0].rounds[0].said, [comment.text]);
  assert.equal(board.options[0].rounds[0].status, 'kept');
  assert.match(w.cli('summary', w.nav, '--only', '01'), /System: system\/tokens.css/);
  assert.throws(() => w.cli('system', w.nav, 'system'), /system file/);
  assert.throws(() => w.cli('round', w.nav, '01', '--src', 'system'), /system.*file/);
  assert.throws(() => w.cli('round', w.nav, '01', '--src', '01.html'), /round 1/);
  assert.deepEqual(await w.read(w.nav), board);
  board.options[0].rounds[0].src = 'system';
  w.save(w.nav, board);
  assert.throws(() => w.cli('check', w.nav), /system.*file/);
}));

test('picks and comments sent together all save', inWorld(race));
test('a shared file changed after a hub restart reaches every page', inWorld(restarted));

test('older tabs receive the signal to use live frames', inWorld(async (w) => {
  const res = await fetch(`${w.hub}/b/navigation/still/01.html?w=390&h=844`);
  assert.equal(res.status, 204);
  assert.equal(await res.text(), '');
}));

test('first use asks before creating anything, then remembers the answer across projects', inWorld(async (w) => {
  const dir = join(w.root, 'other', '.mocks', 'new-board');
  const start = (folder, ...args) => w.cli('start', folder, '--title', 'New page', '--brief', 'Choose a plan', '--local', ...args);
  assert.match(start(dir), /First use: Which view/);
  await assert.rejects(w.read(dir), /ENOENT/);
  assert.throws(() => w.cli('view', 'tablet'), /desktop, mobile or both/);
  start(dir, '--view', 'both', '--tablet');
  assert.deepEqual(Object.keys((await w.read(dir)).sizes), ['desktop', 'phone', 'tablet']);
  assert.match(w.cli('view'), /Which view/);
  w.cli('view', 'mobile');
  const other = join(w.root, 'third', '.mocks', 'new-board');
  assert.match(start(other), /Start: \d+/);
  w.cli('demo');
  for (const folder of [other, join(w.root, 'home/examples/listening-room')]) {
    const board = await w.read(folder);
    assert.deepEqual(board.sizes, { phone: [390, 844] });
    assert.equal(board.polish, 'desktop');
  }
  const fixed = join(w.root, 'other', '.mocks', 'fixed');
  start(fixed, '--view', 'desktop-only');
  assert.deepEqual((await w.read(fixed)).sizes, { desktop: [1440, 900] });
  assert.equal((await w.read(fixed)).polish, undefined);
  assert.match(w.cli('view'), /Starting view: mobile/);
  assert.throws(() => w.cli('start', w.nav, '--view', 'mobile'), /Existing boards/);
  assert.match(w.cli('summary', w.nav), /Sizes: phone 390x844, desktop 1440x900/);
  w.cli('tablet', other);
  assert.deepEqual(Object.keys((await w.read(other)).sizes), ['phone', 'tablet']);
}));

test('the demo opens a writable copy and reopening keeps feedback', inWorld(async (w) => {
  const dir = join(w.root, 'home/examples/listening-room');
  assert.ok(w.cli('demo').includes(w.hub + '/b/listening-room/'));
  assert.match(w.cli('check', dir), /is valid/);
  w.cli('keep', dir, '01', '--round', '2');
  w.cli('quote', dir, '01', 'Bring back the blue', '--round', '2');
  w.cli('demo');
  const latest = (await w.read(dir)).options[0].rounds[1];
  assert.equal(latest.status, 'kept');
  assert.deepEqual(latest.said, ['Bring back the blue']);
  assert.match(w.cli('summary', dir), /Bring back the blue/);
}));

test('start, add and finish serve a responsive example and track only the requested rounds', inWorld(async (w) => {
  const dir = join(w.root, 'other', '.mocks', 'listening');
  copy(join(source, 'example'), dir, ['01.html', 'room.css', 'room.js', 'system/tokens.css']);
  w.cli('view', 'desktop');
  const initial = w.cli('start', dir, '--title', 'Listening Room', '--brief', 'Reserve a seat');
  assert.ok(initial.includes(w.hub + '/b/listening/'));
  const start = initial.match(/Start: (\d+)/)[1];
  const original = await w.read(dir);
  assert.deepEqual(Object.keys(original.sizes), ['desktop']);
  assert.equal(original.polish, 'phone');
  assert.equal(original.system, undefined);
  const add = (id) => w.cli('add', dir, id, '--name', 'Record ' + id, '--axis', 'Vinyl', '--src', id + '.html', '--group', start);
  for (const file of ['room.css', 'room.js', 'system/tokens.css']) assert.ok(initial.includes(file));
  const stop = new AbortController();
  try {
    const heard = await listen(w, '', stop.signal, 'listening');
    assert.match(add('01'), /Round: 01\/1/);
    for (let i = 0; i < 60 && !heard.some((m) => m.type === 'board'); i++) await sleep(50);
    assert.ok(heard.some((m) => m.type === 'board'));
    const live = await (await fetch(w.hub + '/b/listening/api/board')).json();
    assert.deepEqual(live.options.map((o) => o.id), ['01']);
  } finally {
    stop.abort();
  }
  copyFileSync(join(source, 'example/02.html'), join(dir, '02.html'));
  assert.equal((await fetch(w.hub + '/b/listening/f/01.html')).status, 200);
  add('02');
  w.cli('finish', dir, '01/1', '--start', start);
  const pick = await fetch(w.hub + '/b/listening/api/pick', {
    method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' },
    body: JSON.stringify({ id: '01', round: 1, status: 'kept' }),
  });
  assert.equal(pick.status, 200);
  const sizes = (board) => canvasView(board).rows.flatMap((row) => row.rounds.filter((r) => r.shown).map((r) => Object.keys(r.sizes)));
  assert.deepEqual(sizes(await pick.json()), [['desktop', 'phone'], ['desktop']]);
  w.cli('choose', dir, '01/1');
  assert.deepEqual(sizes(await w.read(dir)), [['desktop', 'phone']]);
  w.cli('quote', dir, '01', 'Keep the sleeve', '--round', '1');
  const resume = w.cli('start', dir, '--from', '01/1');
  assert.match(resume, /Draft: 01-r2.html/);
  const read = (name) => readFileSync(join(dir, name), 'utf8');
  const html = read('01.html');
  assert.equal(read('01-r2.html'), html);
  const edit = html.replace('<h1>Blue Hour</h1>', '<h1>After Hours</h1>');
  assert.notEqual(edit, html);
  writeFileSync(join(dir, '01-r2.html'), edit);
  const again = w.cli('start', dir, '--from', '01/1');
  assert.match(again, /Draft: 01-r2.html\nThat draft was already there and differs from 01\/1/);
  assert.match(again, /Keep the sleeve/);
  assert.equal(read('01-r2.html'), edit);
  assert.equal(read('01.html'), html);
  assert.equal((await w.read(dir)).options[0].rounds.length, 1);
  for (const file of ['room.css', 'room.js', 'system/tokens.css']) {
    for (const page of [edit, html, read('02.html')]) assert.ok(page.includes(file));
    assert.equal(read(file), readFileSync(join(source, 'example', file), 'utf8'));
  }
  assert.match(resume, /kept[\s\S]*Keep the sleeve/);
  assert.doesNotMatch(resume, /Record 02/);
  assert.match(w.cli('round', dir, '01', '--from', '01/1', '--src', '01-r2.html'), /Round: 01\/2/);
  assert.deepEqual(sizes(await w.read(dir)), [['desktop', 'phone']]);
  const offline = readFileSync(w.cli('offline', dir).trim(), 'utf8');
  assert.equal(offline.match(/<iframe/g).length, 2);
  assert.doesNotMatch(offline, /01\.html|02\.html|tablet/);
  const second = resume.match(/Start: (\d+)/)[1];
  const finish = () => w.cli('finish', dir, '01/2', '--start', second, '--data', '{"skills":["Studio / Layout"],"input":120,"cached":80,"output":30}');
  assert.throws(() => w.cli('finish', dir, '01/2'), /--start/);
  const before = await w.read(dir);
  w.save(dir, { ...before, brief: '' });
  assert.throws(finish, /brief is missing/);
  assert.equal((await w.read(dir)).runs.length, 1);
  w.save(dir, before);
  finish();
  assert.throws(finish, /Already reported/);
  const board = await w.read(dir);
  assert.deepEqual(board.options[0].rounds.map((r) => r.run), [0, 1]);
  const next = w.cli('start', dir, '--local', '--from', '01/2');
  assert.match(next, /01\/1 \[kept\].*Keep the sleeve/);
  assert.doesNotMatch(next, /Record 02|01\.html/);
  assert.doesNotMatch(w.cli('summary', dir, '--local', '--refs', '01/2'), /Keep the sleeve/);
  assert.deepEqual(await w.read(dir), board);
  assert.equal(board.options[1].rounds[0].run, undefined);
  assert.deepEqual(board.runs[0].tools, ['Mach CLI']);
  assert.equal(board.runs[0].input, undefined);
  assert.deepEqual(board.runs[1].skills, ['Mach', 'Studio / Layout']);
  assert.equal(board.runs[1].cached, 80);
  assert.ok(board.runs[1].totalMs >= board.runs[1].firstMs);
  assert.deepEqual(board.options[0].rounds[0].said, ['Keep the sleeve']);
}));

test('published snapshots retain the exact round but leave feedback on the working board', inWorld(async (w) => {
  w.cli('quote', w.nav, '05', 'Working-board feedback', '--round', '2');
  const out = join(w.root, 'snapshot');
  w.cli('export', w.nav, out);
  const snapshot = JSON.parse(readFileSync(join(out, 'api', 'board'), 'utf8'));
  const chosen = snapshot.options.find((option) => option.id === '05').rounds[1];
  assert.equal(chosen.src, '05-r2.html');
  assert.ok(!Object.hasOwn(chosen, 'said'));
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /data-frozen/);
  const saved = await w.read(w.nav);
  assert.deepEqual(saved.options[1].rounds[1].said, ['Working-board feedback']);
}));

test('editing brings only the selected round and named references, with full history on request', inWorld(async (w) => {
  const dir = w.nav;
  w.cli('quote', dir, '05', 'Old note', '--round', '1');
  w.cli('quote', dir, '05', 'Selected note', '--round', '2');
  w.cli('quote', dir, '09', 'Use this copy');
  w.cli('system', dir, '01.html');
  const edit = w.cli('start', dir, '--local', '--from', '05/2', '--refs', '09/1');
  for (const item of ['Brief:', 'System: 01.html', 'Selected note', 'Use this copy', 'Draft: 05-r3.html']) assert.ok(edit.includes(item));
  assert.doesNotMatch(edit, /Old note|05\.html|In the chair/);
  const focus = w.cli('summary', dir, '--refs', '05/1');
  assert.match(focus, /Old note/);
  assert.doesNotMatch(focus, /Selected note|Use this copy/);
  assert.match(w.cli('summary', dir, '--only', '05'), /Old note[\s\S]*Selected note/);
  assert.throws(() => w.cli('start', dir, '--from', '01/1', '--refs', '09/8'), /No matching round/);
  assert.throws(() => readFileSync(join(dir, '01-r2.html')), /ENOENT/);
}));

test('a new brief can reuse decisions from just one prior board without copying feedback into it', inWorld(async (w) => {
  const before = salon();
  const [photo, product, type] = before.options;
  photo.status = 'kept';
  photo.note = 'Keep the same model';
  photo.rounds[0].said = ['Keep the crop'];
  product.rounds[0].archived = true;
  product.rounds[0].status = 'kept';
  product.rounds[0].said = ['Obsolete choice'];
  product.rounds[1].status = 'cut';
  product.rounds[1].said = ['Too much copy\nDraft: misleading'];
  type.hidden = true;
  type.rounds[0].said = ['Hidden idea'];
  w.save(w.nav, before);
  const dir = join(w.root, 'other', '.mocks', 'new-hero');
  const start = (...args) => w.cli('start', dir, '--title', 'Hero', '--brief', 'Book a visit', '--view', 'desktop', '--local', ...args);
  assert.throws(() => start('--prior', join(w.root, 'missing')), /ENOENT/);
  const out = start('--prior', w.nav);
  assert.match(out, /01\/1 \[kept\].*Photo-led.*Keep the same model.*Keep the crop/);
  assert.match(out, /05\/2 \[cut\].*Too much copy/);
  assert.doesNotMatch(out, /Hidden idea|Obsolete choice|\nDraft:|Feature wheel/);
  const decisions = w.cli('summary', w.nav, '--decisions');
  assert.match(decisions, /Keep the same model.*Keep the crop/);
  assert.doesNotMatch(decisions, /Hidden idea|Obsolete choice|\.html/);
  assert.throws(() => w.cli('summary', w.nav, '--decisions', '--refs', '01/1'), /--decisions/);
  assert.deepEqual(await w.read(w.nav), before);
  const fresh = await w.read(dir);
  assert.deepEqual(fresh.options, []);
  assert.equal(fresh.brief, 'Book a visit');
  assert.doesNotMatch(JSON.stringify(fresh), /crop|copy|Photo-led/);
  assert.doesNotMatch(w.cli('start', dir, '--local'), /Keep the crop/);
  assert.throws(() => w.cli('start', dir, '--local', '--prior', w.nav), /new board/);
}));

test('related feedback follows the chosen source through quiet edits and stops at hidden options', inWorld(async (w) => {
  const board = salon();
  const [photo, product, type] = board.options;
  Object.assign(photo.rounds[0], { archived: true, said: ['Keep the framing'], from: '09/1' });
  Object.assign(product.rounds[0], { archived: true, from: '01/1' });
  product.rounds[1].from = '05/1';
  type.hidden = true;
  Object.assign(type.rounds[0], { archived: true, said: ['Unrelated note'] });
  w.save(w.nav, board);
  const edit = w.cli('start', w.nav, '--local', '--refs', '05/2');
  const fresh = w.cli('start', join(w.root, 'other', '.mocks', 'new'), '--local', '--view', 'mobile', '--title', 'Hero', '--brief', 'Book', '--prior', w.nav);
  for (const out of [edit, fresh]) {
    assert.equal(out.match(/Keep the framing/g)?.length, 1);
    assert.doesNotMatch(out, /Unrelated note/);
  }
  w.cli('choose', w.nav, '01/1');
  assert.match(w.cli('start', w.nav, '--local', '--refs', '05/2'), /01\/1 \[kept\].*Keep the framing/);
  assert.equal(w.cli('start', w.nav, '--local').match(/Keep the framing/g)?.length, 1);
}));

test('a linked pick survives a crowded board of rejected alternatives', inWorld(async (w) => {
  const board = salon();
  const [photo, product, type] = board.options;
  Object.assign(photo.rounds[0], { archived: true, status: 'kept', said: ['Keep the crop'] });
  photo.rounds.push({ src: 'photo.html', from: '01/1' });
  product.status = 'cut';
  type.status = 'cut';
  type.rounds.push({ src: 'type.html', addedAt: 50, said: ['Too busy'] });
  w.save(w.nav, board);
  const out = w.cli('start', join(w.root, 'other', '.mocks', 'new'), '--local', '--view', 'mobile', '--title', 'Hero', '--brief', 'Book', '--prior', w.nav);
  assert.match(out, /Earlier source 01\/1 \[kept\].*Keep the crop/);
  assert.match(out, /09\/2 \[cut\].*Too busy/);
  assert.equal(out.match(/\[(kept|cut)\]/g)?.length, 4);
}));

test('drafts preserve nested paths and URL state, and require a precise local source', inWorld(async (w) => {
  const dir = w.nav;
  const start = (ref, ...args) => w.cli('start', dir, '--local', '--from', ref, ...args);
  assert.throws(() => start('05/0'), /Use --from/);
  assert.throws(() => start('05/1', '--only', '01'), /without --only/);
  assert.throws(() => start('05/9'), /No matching round/);
  const board = await w.read(dir);
  const first = board.options[1].rounds[0];
  first.src = 'https://example.org/mock.html';
  w.save(dir, board);
  assert.throws(() => start('05/1'), /local HTML/);
  symlinkSync(w.wheel, join(dir, 'outside'));
  first.src = 'outside/01.html';
  w.save(dir, board);
  assert.throws(() => start('05/1'), /local HTML/);
  mkdirSync(join(dir, 'pages'));
  writeFileSync(join(dir, 'pages/source.html'), 'round one');
  first.src = 'pages/source.html?theme=dark#hero';
  w.save(dir, board);
  assert.ok(start('05/1').includes('Draft: pages/05-r3.html?theme=dark#hero'));
  assert.equal(readFileSync(join(dir, 'pages/05-r3.html'), 'utf8'), 'round one');
}));
