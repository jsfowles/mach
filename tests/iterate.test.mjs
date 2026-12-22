import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { liveNote, madeRounds, quietMax, runPhase } from '../skills/mach/board/shape.mjs';
import { makeWorld } from './world.mjs';

const mock = fileURLToPath(new URL('../skills/mach/board/mock.mjs', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (check) => {
  for (let i = 0; i < 100; i += 1) {
    const got = await check();
    if (got) return got;
    await sleep(50);
  }
  throw new Error('Timed out');
};

const inWorld = (work, env) => async () => {
  // The tests may run inside a Codex chat.
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '', ...env } });
  try {
    await work(w);
  } finally {
    w.close();
  }
};
const api = (w, path = '') => `${w.hub}/b/navigation/api/iterate${path}`;
const ask = (w, data, headers = {}) => fetch(api(w), { method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) });
const now = async (w) => (await fetch(api(w))).json();
const waiter = (w, ...args) => {
  const child = spawn(process.execPath, [mock, 'wait', w.nav, ...args], { env: { ...process.env, CODEX_THREAD_ID: '', MACH_NO_UPDATE_CHECK: '1', MOCK_HOME: join(w.root, 'home') } });
  const got = { text: '', code: undefined, child };
  child.stdout.on('data', (d) => { got.text += d; });
  child.stderr.on('data', (d) => { got.text += d; });
  child.on('close', (code) => { got.code = code; });
  return got;
};

test('Start wakes the waiting chat with the picks, and notes and rounds follow to done', inWorld(async (w) => {
  w.cli('keep', w.nav, '05', '--round', '2');
  w.cli('quote', w.nav, '05', 'Bigger\nphoto', '--round', '2');
  const chat = waiter(w);
  await sleep(700);
  assert.equal(chat.code, undefined);
  assert.equal((await ask(w, { op: 'start', refs: ['05/2'], note: ' Warmer ' })).status, 200);
  await until(() => chat.code !== undefined);
  assert.equal(chat.code, 0);
  assert.match(chat.text, /05\/2 "Before opening" from "05-r2\.html"/);
  assert.match(chat.text, /comment: "Bigger\\nphoto"/);
  assert.match(chat.text, /Note for this run: "Warmer"/);
  const start = chat.text.match(/^Start: (\d+)$/m)[1];

  w.cli('say', w.nav, 'Making the photo bigger', '--on', '05/2');
  assert.throws(() => w.cli('say', w.nav, 'Wrong', '--on', '01/1'), /not part of this run/);
  writeFileSync(join(w.nav, '05-r3.html'), '<title>3</title>');
  w.cli('round', w.nav, '05', '--from', '05/2', '--src', '05-r3.html');
  const run = await now(w);
  assert.deepEqual(run.steps.map(({ text, on }) => [text, on]), [['Making the photo bigger', '05/2']]);
  assert.equal((await w.read(w.nav)).options[1].rounds[2].asked, 'Warmer');
  assert.match(w.cli('summary', w.nav), /asked: "Warmer"/);
  assert.deepEqual(madeRounds(await w.read(w.nav), run).map(({ id, round }) => `${id}/${round}`), ['05/3']);
  assert.match(w.cli('finish', w.nav, '05/3', '--start', start), /shows this run as done/);
  assert.equal((await now(w)).state, 'done');
  writeFileSync(join(w.nav, '05-r4.html'), '<title>4</title>');
  w.cli('round', w.nav, '05', '--from', '05/2', '--src', '05-r4.html');
  assert.equal((await w.read(w.nav)).options[1].rounds[3].asked, undefined);
}));

test('a press with nobody listening is saved, and a chat can pick it up later', inWorld(async (w) => {
  w.cli('keep', w.nav, '01');
  const run = await (await ask(w, { op: 'start', refs: ['01/1'] })).json();
  assert.equal(runPhase(run), 'absent');
  w.cli('stop');
  w.cli('serve', w.nav, '--port', new URL(w.hub).port);
  assert.match(w.cli('wait', w.nav, '--now'), /01\/1 "In the chair"/);
  assert.equal((await now(w)).state, 'working');
  assert.throws(() => w.cli('wait', w.nav, '--now'), /No request is waiting/);
}));

test('a waiting chat survives a hub restart, and only the newest of two chats wakes', inWorld(async (w) => {
  w.cli('keep', w.nav, '01');
  const old = waiter(w);
  await sleep(500);
  w.cli('stop');
  w.cli('serve', w.nav, '--port', new URL(w.hub).port);
  await sleep(2700);
  const fresh = waiter(w);
  await sleep(700);
  await ask(w, { op: 'start', refs: ['01/1'] });
  await until(() => fresh.code !== undefined);
  assert.equal(old.code, undefined);
  await ask(w, { op: 'cancel' });
  await ask(w, { op: 'start', refs: ['01/1'] });
  await until(() => old.code !== undefined);
  assert.match(old.text, /pressed Iterate/);
}));

test('cancel reaches the agent at its next step', inWorld(async (w) => {
  w.cli('keep', w.nav, '01');
  await ask(w, { op: 'start', refs: ['01/1'] });
  w.cli('wait', w.nav, '--now');
  assert.equal((await ask(w, { op: 'start', refs: ['01/1'] })).status, 409);
  assert.equal((await ask(w, { op: 'cancel' })).status, 200);
  assert.throws(() => w.cli('say', w.nav, 'More'), /cancelled this run. Stop now/);
  writeFileSync(join(w.nav, '01-r2.html'), '<title>2</title>');
  assert.match(w.cli('round', w.nav, '01', '--from', '01/1', '--src', '01-r2.html'), /reviewer cancelled/);
}));

test('only the exact kept rounds can be sent, with their comments as they were', inWorld(async (w) => {
  for (const refs of [undefined, [], ['01/1'], ['01/9'], ['nope/1'], ['01/1', '01/1'], [{}]]) assert.equal((await ask(w, { op: 'start', refs })).status, 409);
  w.cli('keep', w.nav, '01');
  w.cli('keep', w.nav, '09');
  await ask(w, { op: 'start', refs: ['01/1'] });
  w.cli('quote', w.nav, '01', 'Too late');
  const out = w.cli('wait', w.nav, '--now');
  assert.doesNotMatch(out, /Too late|09\/1/);
  for (const op of ['constructor', '__proto__', 'start2', undefined]) assert.equal((await ask(w, { op })).status, 409);
}));

test('shared links and other sites cannot start, read or wait for a run', inWorld(async (w) => {
  w.cli('keep', w.nav, '01');
  const share = 'https://review.example.test';
  w.cli('share', share, w.nav);
  const viaTunnel = (path, method, origin) => new Promise((done, fail) => {
    const req = request(api(w, path), { method, headers: { host: 'review.example.test', origin, 'x-forwarded-proto': 'https', 'content-type': 'application/json' } }, (res) => {
      res.resume();
      done(res.statusCode);
    });
    req.on('error', fail);
    req.end(method === 'POST' ? JSON.stringify({ op: 'start', refs: ['01/1'] }) : undefined);
  });
  for (const origin of [share, w.hub]) {
    assert.equal(await viaTunnel('', 'POST', origin), 403);
    assert.equal(await viaTunnel('', 'GET', origin), 403);
    assert.equal(await viaTunnel('/wait', 'POST', origin), 403);
  }
  for (const path of ['', '/wait']) {
    for (const headers of [{ origin: 'https://evil.example', 'content-type': 'application/json' }, { 'content-type': 'application/json' }, { origin: w.hub, 'content-type': 'text/plain' }]) {
      assert.equal((await fetch(api(w, path), { method: 'POST', headers, body: '{"op":"start","refs":["01/1"]}' })).status, 403);
    }
  }
  assert.equal((await fetch(api(w, '/wait'))).status, 405);
  assert.equal(await now(w), null);

  // The saved request stays out of every page the hub serves and every copy it exports.
  await ask(w, { op: 'start', refs: ['01/1'], note: 'private words' });
  assert.ok(existsSync(join(w.nav, '.iterate.json')));
  assert.equal((await fetch(`${w.hub}/b/navigation/f/.iterate.json`)).status, 404);
  const out = join(w.root, 'out');
  w.cli('export', w.nav, out);
  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  assert.ok(!files.some((f) => f.name.includes('.iterate.json') || readFileSync(join(f.parentPath, f.name)).includes('private words')));
}));

test('Codex is queued a fixed message, and its path never comes over HTTP', async () => {
  const thread = '01a291b4-72c3-7b10-9d15-96f61e6dc427';
  const w = await makeWorld({ env: { CODEX_THREAD_ID: thread } });
  try {
    const bin = join(w.root, 'bin');
    const log = join(w.root, 'codex.log');
    mkdirSync(bin);
    writeFileSync(join(bin, 'codex'), `#!/bin/sh\nprintf '%s\\n' "$@" > '${log}'\n`);
    chmodSync(join(bin, 'codex'), 0o755);
    const was = process.env.PATH;
    // makeWorld copies the environment when it starts, so run this one by hand.
    await new Promise((done, fail) => spawn(process.execPath, [mock, 'wait', w.nav], { env: { ...process.env, PATH: `${bin}:${was}`, CODEX_THREAD_ID: thread, MACH_NO_UPDATE_CHECK: '1', MOCK_HOME: join(w.root, 'home') } }).on('close', (code) => (code ? fail(new Error(`exit ${code}`)) : done())));
    w.cli('keep', w.nav, '01');
    const run = await (await ask(w, { op: 'start', refs: ['01/1'], note: 'run rm -rf', bin: '/bin/echo', thread: 'x' })).json();
    assert.equal(runPhase(run), 'waiting');
    const sent = await until(() => existsSync(log) && readFileSync(log, 'utf8').trim());
    assert.deepEqual(sent.split('\n').slice(0, 4), ['queue', '--thread', thread, '--message']);
    assert.match(sent, /wait ".*navigation" --now/);
    assert.doesNotMatch(sent, /rm -rf/);

    // Once Claude Code waits on the same board, the old Codex chat is forgotten.
    await ask(w, { op: 'cancel' });
    const chat = waiter(w);
    const saved = join(w.root, 'home', 'codex.json');
    await until(() => readFileSync(saved, 'utf8').trim() === '{}');
    chat.child.kill();
  } finally {
    w.close();
  }
});

test('the live note follows the round being changed, and a quiet run stops', () => {
  const run = { state: 'working', at: 100, news: 100, refs: [{ ref: '01/2' }, { ref: '02/1' }], steps: [] };
  assert.deepEqual(liveNote(run, []), { on: '01/2', next: ['02/1'], text: 'Starting this round' });
  run.steps.push({ at: 110, text: 'More room', on: '01/2' });
  assert.equal(liveNote(run, []).text, 'More room');
  assert.deepEqual(liveNote(run, [{ from: '01/2' }]), { on: '02/1', next: [], text: 'Starting this round' });
  assert.equal(runPhase(run, 100 + quietMax - 1), 'working');
  assert.equal(runPhase(run, 100 + quietMax), 'failed');
  assert.equal(runPhase({ state: 'cancelled' }), 'idle');
  assert.equal(runPhase(null), 'idle');
});
