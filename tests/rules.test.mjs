// The board's rules, checked without a browser: picks on rounds, what the
// canvas shows, which frames run, and safe writes to board.json.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { files, source, version } from '../skills/mach/manifest.mjs';
import { boardState, canvasView, cellsOf, comingOptions, edits, flaw, leadRound, optionStatus, preview, problems, quietMax, roundStatus, sinceKeep, timeSpent } from '../skills/mach/board/shape.mjs';
import { changeBoard, readBoard, writeBoard } from '../skills/mach/board/store.mjs';

const option = (id, rounds, more = {}) => ({ id, name: `Option ${id}`, axis: 'x', note: '', rounds: Array.from({ length: rounds }, (_, i) => ({ src: `${id}-${i + 1}.html` })), ...more });
const board = (...options) => ({ title: 'Test', brief: 'A test board.', options, log: [] });
const picks = (o) => o.rounds.map((_, i) => roundStatus(o, i)).join();
const onCanvas = (view) => view.rows.filter((row) => row.shown).map((row) => `${row.option.id}:${row.rounds.filter((r) => r.shown).map((r) => r.n).join('')}`).join(' ');
const yes = () => true;

test('a pick on the option, from an older board, reads as picks on its rounds', () => {
  const kept = option('01', 2, { status: 'kept' });
  const cut = option('02', 2, { status: 'cut' });
  assert.equal(picks(kept), 'open,kept');
  assert.equal(picks(cut), 'cut,cut');
  assert.deepEqual([optionStatus(kept), optionStatus(cut), optionStatus(option('03', 1))], ['kept', 'cut', 'open']);
  assert.deepEqual([leadRound(kept), leadRound(cut)], [1, 1]);
});

test('a pick lands on one round, moves an old board onto its rounds, and is logged', () => {
  const b = board(option('01', 3, { status: 'kept' }));
  assert.equal(edits.pick(b, { id: '01', round: 1, status: 'cut' }), null);
  assert.equal(picks(b.options[0]), 'cut,open,kept');
  assert.equal(b.options[0].status, undefined);
  assert.deepEqual(b.log.map((l) => [l.id, l.round, l.status]), [['01', 1, 'cut']]);
  assert.equal(edits.pick(b, { id: '01', status: 'open' }), null);
  assert.equal(picks(b.options[0]), 'cut,open,open');
  assert.match(edits.pick(b, { id: '01', round: 9, status: 'cut' }), /no round 9/);
  assert.match(edits.pick(b, { id: 'zz', status: 'cut' }), /No option/);
  assert.match(edits.pick(b, { id: '01', status: 'maybe' }), /open, kept or cut/);
});

test('keep with no round marks the latest; cut and open mark every round', () => {
  const b = board(option('01', 3));
  edits.status(b, { id: '01', status: 'kept' });
  assert.equal(picks(b.options[0]), 'open,open,kept');
  edits.status(b, { id: '01', status: 'cut' });
  assert.equal(picks(b.options[0]), 'cut,cut,cut');
  edits.status(b, { id: '01', round: 2, status: 'open' });
  assert.equal(picks(b.options[0]), 'cut,open,cut');
  assert.equal(optionStatus(b.options[0]), 'open');
  assert.equal(leadRound(b.options[0]), 1);
});

test('a new round arrives open and leaves earlier picks alone', () => {
  const b = board(option('01', 2, { status: 'kept' }));
  assert.equal(edits.round(b, { id: '01', src: 'new.html' }, yes), null);
  assert.equal(picks(b.options[0]), 'open,kept,open');
  assert.deepEqual(problems(b, yes), []);
});

test('an option cannot register the same local page twice or change its earlier picks', () => {
  const b = board(option('01', 2, { status: 'kept' }));
  const before = structuredClone(b);
  const next = (src) => edits.round(b, { id: '01', src }, yes);
  assert.match(next('01-2.html'), /round 2/);
  assert.deepEqual(b, before);
  assert.equal(next('01-2.html?variant=other'), null);
  assert.equal(next('http://localhost:3000/'), null);
  assert.equal(next('http://localhost:3000/'), null);
  assert.deepEqual(problems(b, yes), []);
  b.options[0].rounds.push({ src: '01-2.html' });
  assert.match(problems(b, yes).join(), /round 6.*round 2/);
});

test('a small board shows every round that is not cut', () => {
  const b = board(option('01', 2), option('02', 1), option('03', 1, { hidden: true }));
  edits.pick(b, { id: '01', round: 1, status: 'cut' });
  edits.pick(b, { id: '02', round: 1, status: 'cut' });
  const view = canvasView(b);
  assert.equal(onCanvas(view), '01:2');
  assert.deepEqual(view.counts, { open: 1, kept: 0, cut: 2 });
  assert.equal(onCanvas(canvasView(b, { showCut: true })), '01:12 02:1');
});

test('a big board folds each option to its kept rounds and its newest round', () => {
  const b = board(option('01', 6), option('02', 6), option('03', 2));
  edits.pick(b, { id: '01', round: 2, status: 'kept' });
  edits.pick(b, { id: '02', round: 6, status: 'cut' });
  const view = canvasView(b);
  assert.equal(onCanvas(view), '01:26 02:5 03:2');
  assert.deepEqual(view.rows.map((row) => row.early), [4, 4, 1]);
  assert.equal(onCanvas(canvasView(b, { unfolded: new Set(['01']) })), '01:123456 02:5 03:2');
  assert.equal(onCanvas(canvasView(b, { unfolded: new Set(['02']), showCut: true })), '01:26 02:123456 03:2');
});

test('cutting rounds until a board is small again unfolds it', () => {
  const b = board(option('01', 7), option('02', 6));
  assert.equal(onCanvas(canvasView(b)), '01:7 02:6');
  edits.pick(b, { id: '01', round: 1, status: 'cut' });
  assert.equal(onCanvas(canvasView(b)), '01:234567 02:123456');
});

test('choosing one of three and tweaking it twice preserves the source, votes and other comparisons', () => {
  const o = option('07', 1);
  const b = board(o, option('06', 1));
  const revise = (from, group) => edits.round(b, { id: o.id, src: 'r' + (o.rounds.length + 1) + '.html', from, group }, yes);
  for (const group of ['grain', 'grain', 'grain', 'type', 'type']) assert.equal(revise('07/1', group), null);
  edits.comment(b, { id: '07', round: 2, text: 'Less grain' });
  for (const round of [2, 3]) edits.pick(b, { id: '07', round, status: 'kept' });
  assert.equal(onCanvas(canvasView(b)), '07:23456 06:1');
  assert.equal(edits.choose(b, { ref: '07/3' }), null);
  assert.equal(onCanvas(canvasView(b)), '07:356 06:1');
  assert.equal(revise('07/3'), null);
  assert.equal(revise('07/7'), null);
  assert.equal(onCanvas(canvasView(b)), '07:856 06:1');
  assert.equal(o.rounds[7].group, 'grain');
  assert.equal(o.rounds[7].from, '07/7');
  assert.equal(o.rounds[1].status, 'kept');
  const linked = canvasView(b, { reveal: '07/2' });
  assert.equal(onCanvas(linked), '07:2856 06:1');
  assert.deepEqual(linked.rows[0].rounds[1].round.said, ['Less grain']);
  assert.equal(onCanvas(canvasView(b, { unfolded: new Set(['07']) })), '07:12378456 06:1');
  const before = structuredClone(b);
  assert.match(revise('07/9'), /No round/);
  assert.match(revise('06/1'), /same option/);
  assert.match(edits.choose(b, { ref: '07/0' }), /No round/);
  assert.deepEqual(b, before);
  assert.equal(edits.add(b, { id: '08', name: 'New', axis: 'New direction', src: 'new.html', from: '07/8', group: 'new' }, yes), null);
  assert.equal(onCanvas(canvasView(b)), '07:56 06:1 08:1');
  assert.equal(onCanvas(canvasView(b, { reveal: '07/8' })), '07:856 06:1 08:1');
});

test('a mobile-first pick adds desktop only to the pick and its edits, preserving legacy sizes', () => {
  const b = board(option('01', 2));
  const views = () => canvasView(b).rows[0].rounds.filter((r) => r.shown).map((r) => Object.keys(r.sizes).join());
  assert.deepEqual(views(), ['phone,tablet,desktop', 'phone,tablet,desktop']);
  b.sizes = { phone: [390, 844] };
  b.polish = 'desktop';
  const pick = (status) => edits.pick(b, { id: '01', round: 1, status });
  pick('kept');
  assert.deepEqual(views(), ['phone,desktop', 'phone']);
  pick('open');
  assert.deepEqual(views(), ['phone', 'phone']);
  pick('kept');
  edits.round(b, { id: '01', from: '01/1', src: 'r3.html' }, yes);
  assert.deepEqual(views(), ['phone,desktop', 'phone']);
  const both = canvasView(b, { reveal: '01/1' });
  assert.equal(onCanvas(both), '01:132');
  assert.deepEqual(both.rows[0].rounds.map((item) => Object.keys(item.sizes).join()), ['phone,desktop', 'phone,desktop', 'phone']);
  b.sizes = { component: [320, 120] };
  assert.deepEqual(views(), ['component', 'component']);
});

// frames.js runs in a page, where it reads the page's address as it loads.
globalThis.location ??= new URL('http://127.0.0.1/b/test/');
globalThis.document = { baseURI: location.href };
const { plan } = await import('../skills/mach/board/frames.js');
delete globalThis.document;

test('a flow reads across designs in separate rows and restarts at each section', async () => {
  const { flowGrid } = await import('../skills/mach/board/rows.js');
  const flow = {
    directions: [{ id: 'a', name: 'List' }, { id: 'b', name: 'Grid' }],
    steps: [
      { id: 'enter', name: 'Sign in', section: 'Find', frames: { b: 'b1' } },
      { id: 'home', name: 'Home', section: 'Find', frames: { a: 'a2', b: 'b2' } },
      { id: 'search', name: 'Search', section: 'Find', frames: { a: 'a3', b: 'b3' } },
      { id: 'reply', name: 'Reply', section: 'Feedback', frames: { a: 'a4' } },
    ],
  };
  const cells = [...cellsOf(flow).values()];
  const grid = flowGrid(flow, cells, 1);
  assert.equal(grid.columns, 3);
  assert.deepEqual([...grid.slots].map(([id, { row, col }]) => [id, row, col]), [
    ['a2', 3, 3], ['a3', 3, 4],
    ['b1', 4, 2], ['b2', 4, 3], ['b3', 4, 4],
    ['a4', 6, 2],
  ]);
  assert.deepEqual(grid.headings.map((h) => h.section ?? h.label), ['Find', 'List', 'Grid', 'Feedback', 'List']);
  assert.equal(flowGrid(flow, cells.slice(1, 3)), null);
});

test('drawing skips hidden history, opens a single link and leaves unchanged frames mounted', async (t) => {
  const { drawRows } = await import('../skills/mach/board/rows.js');
  const element = (tag) => {
    const children = [];
    const attrs = {};
    const all = () => children.flatMap((child) => [child, ...child.all()]);
    return {
      tag, children, attrs, all, dataset: {},
      classList: { toggle() {} },
      style: { setProperty() {} },
      get childElementCount() { return children.length; },
      get lastElementChild() { return children.at(-1); },
      setAttribute(key, val) {
        attrs[key] = String(val);
        if (key.startsWith('data-')) this.dataset[key.slice(5)] = String(val);
      },
      toggleAttribute(key, on) {
        if (on) this.setAttribute(key, '');
        else {
          delete attrs[key];
          if (key.startsWith('data-')) delete this.dataset[key.slice(5)];
        }
      },
      append(...kids) { for (const kid of kids) this.insertBefore(typeof kid === 'string' ? element('#text') : kid, null); },
      prepend(...kids) { children.unshift(...kids.map((kid) => { kid.remove(); return kid; })); },
      insertAdjacentHTML() {},
      insertBefore(kid, next) {
        children.splice(next ? children.indexOf(next) : children.length, 0, kid);
        kid.remove = () => children.splice(children.indexOf(kid), 1);
      },
      querySelector(selector) {
        return selector.split(' ').reduce((parent, part) => parent.all().find((node) => {
          const [name, n] = part.split('[data-round="');
          const match = name.startsWith('.') ? node.attrs.class === name.slice(1) : node.tag === name;
          return match && (!n || node.dataset.round === n.slice(0, -2));
        }), this);
      },
    };
  };
  globalThis.document = { createElement: element };
  t.after(() => { delete globalThis.document; });
  const world = element('main');
  const b = board(option('07', 7), option('06', 7), option('05', 3, { hidden: true }));
  b.sizes = { desktop: [1440, 900] };
  b.polish = 'phone';
  edits.pick(b, { id: '07', round: 4, status: 'cut' });
  let made = 0;
  const frames = { make: () => { made++; return element('preview'); } };
  const draw = (reveal) => drawRows(world, canvasView(b, { reveal }), null, frames);
  draw();
  const current = world.querySelector('preview');
  assert.equal(made, 2);
  draw('07/4');
  assert.equal(made, 3);
  assert.equal(world.querySelector('.round[data-round="4"]').dataset.status, 'cut');
  draw();
  assert.equal(world.querySelector('preview'), current);
  edits.pick(b, { id: '07', round: 7, status: 'kept' });
  draw();
  const marker = world.querySelector('.round[data-round="7"] .done');
  assert.equal(marker.hidden, true);
  edits.built(b, { ref: '07/7' });
  draw();
  assert.equal(marker.hidden, false);
  assert.deepEqual(world.all().filter((node) => node.attrs.class === 'done' && !node.hidden), [marker]);
  edits.built(b, { ref: '07/7', drop: true });
  draw();
  assert.equal(marker.hidden, true);
  assert.equal(made, 4);
  assert.equal(world.querySelector('preview'), current);
  assert.equal(world.all().filter((node) => node.tag === 'preview').length, 3);
  const phone = world.querySelector('.frames').lastElementChild;
  edits.tablet(b);
  draw();
  assert.equal(made, 6);
  assert.equal(world.querySelector('preview'), current);
  assert.equal(world.querySelector('.frames').lastElementChild, phone);

  const o = option('01', 1);
  b.options = [o];
  for (const src of ['a', 'b', 'c']) edits.round(b, { id: '01', src, from: '01/1', group: 'grain' }, yes);
  draw();
  const panels = world.querySelector('.rounds').children;
  const [a, , c] = panels;
  edits.round(b, { id: '01', src: 'b2', from: '01/3' }, yes);
  draw();
  assert.deepEqual(panels.map((p) => p.dataset.round), ['2', '5', '4']);
  assert.equal(panels[0], a);
  assert.equal(panels[2], c);
  edits.choose(b, { ref: '01/2' });
  edits.pick(b, { id: '01', round: 2, status: 'cut' });
  assert.equal(leadRound(o), 1);
});

test('a plan holds a place for each option until it lands, stalls or the batch ends', () => {
  const b = board(option('01', 1));
  const two = [{ id: '02', name: 'On stage', axis: 'One fills the window' }, { id: '03', name: 'In a row', axis: 'Side by side' }];
  assert.match(edits.plan(b, { options: [{ id: '01', name: 'Taken', axis: 'Taken' }] }), /already exists/);
  assert.match(edits.plan(b, { options: [{ id: '02', name: 'No idea' }] }), /axis/);
  assert.match(edits.plan(b, { options: [two[0], two[0]] }), /twice/);
  assert.equal(b.plan, undefined);
  assert.equal(edits.plan(b, { options: two }), null);
  assert.equal(flaw(b), null);
  assert.deepEqual(comingOptions(b).map(({ id, state }) => [id, state]), [['02', 'now'], ['03', 'next']]);
  assert.deepEqual(comingOptions(b, b.plan.at + quietMax).map(({ state }) => state), ['stopped', 'stopped']);
  assert.equal(edits.add(b, { ...two[0], src: '02.html' }, yes), null);
  assert.deepEqual(comingOptions(b).map(({ id, state }) => [id, state]), [['03', 'now']]);
  assert.equal(edits.add(b, { ...two[1], src: '03.html' }, yes), null);
  assert.equal(b.plan, undefined);
  assert.deepEqual(b.options.map((o) => o.rounds[0].draft), [undefined, true, true]);
  assert.equal(preview(b).options[1].rounds[0].draft, true);
  assert.equal(edits.report(b, { refs: ['02/1'], start: b.options[1].rounds[0].addedAt - 1000, data: { tools: ['Mach CLI'] } }, yes), null);
  assert.deepEqual(b.options.map((o) => o.rounds[0].draft), [undefined, undefined, true]);
  edits.plan(b, { options: [{ id: '04', name: 'Last', axis: 'Never made' }] });
  edits.plan(b, {});
  assert.deepEqual(comingOptions(b), []);
});

test('plan and add name the one option to write next', () => {
  const home = mkdtempSync(join(tmpdir(), 'mach-next-'));
  const folder = join(home, 'project', '.mocks', 'hero');
  const env = { ...process.env, MOCK_HOME: join(home, 'mocks'), MACH_NO_UPDATE_CHECK: '1' };
  const run = (...args) => spawnSync(process.execPath, [join(source, 'board/mock.mjs'), ...args], { encoding: 'utf8', env });
  const add = (id) => {
    writeFileSync(join(folder, `${id}.html`), '<p>hi');
    return run('add', folder, id, '--name', `Option ${id}`, '--axis', 'x', '--src', `${id}.html`).stdout;
  };
  mkdirSync(join(home, 'project'));
  try {
    assert.equal(run('init', folder, '--title', 'Hero').status, 0);
    const planned = run('plan', folder, '01', 'One', 'x', '02', 'Two', 'x', '03', 'Three', 'x');
    assert.match(planned.stdout, /Next: write only 01 One, .*Leave 02, 03 for later/, planned.stderr);
    assert.match(add('01'), /Next: write only 02 Two, .*Leave 03 for later/);
    assert.match(add('02'), /Next: write only 03 Three, and add it in the same command\.\n/);
    assert.match(add('03'), /Every option is up.*then run finish/);
    assert.doesNotMatch(run('plan', folder, '--drop').stdout, /Next:/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('an option totals its own time and an even share of the rest of each run', () => {
  const b = board(option('01', 2), option('02', 1), option('03', 1));
  const [one, two, three] = b.options;
  b.runs = [{ totalMs: 100000, count: 2 }, { totalMs: 30000, count: 1 }];
  Object.assign(one.rounds[0], { run: 0, took: 50000 });
  Object.assign(two.rounds[0], { run: 0, took: 20000 });
  Object.assign(one.rounds[1], { run: 1 });
  assert.deepEqual([one, two, three].map((o) => timeSpent(b, o)), [95000, 35000, 0]);
  // A plan left over from an earlier chat can hold more time than the run did.
  one.rounds[0].took = 9000000;
  assert.deepEqual([one, two].map((o) => timeSpent(b, o)), [80000, 50000]);
});

const spot = (more = {}) => ({ seen: true, wide: 400, d: 0, idle: Infinity, ...more });

test('only the nearest watchable preview runs and user interaction takes priority', () => {
  assert.deepEqual(plan([spot({ d: 10 }), spot(), spot({ wide: 800 })]), ['asleep', 'asleep', 'awake']);
  assert.deepEqual(plan([spot(), spot({ live: true, wide: 120 })]), ['asleep', 'live']);
});

test('Fit keeps visible previews and pauses small frames even on large boards', () => {
  const items = Array.from({ length: 24 }, () => spot({ wide: 120 }));
  assert.deepEqual(plan(items), Array(24).fill('asleep'));
  assert.deepEqual(plan([spot({ seen: false }), spot({ wide: 239 })]), ['none', 'asleep']);
});

test('folded and expired frames unload, recent pages use spare slots in order', () => {
  const away = (idle, hidden = false) => spot({ seen: false, page: true, idle, hidden });
  const items = [spot(), away(10000), away(0, true), away(8000), away(20)];
  assert.deepEqual(plan(items), ['awake', 'none', 'none', 'asleep', 'asleep']);
  assert.deepEqual(plan(items, 2), ['awake', 'none', 'none', 'none', 'asleep']);
});

test('the store saves a change whole, refuses a bad one, and loses none sent together', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mock-store-test-'));
  try {
    await writeBoard(dir, board(option('01', 1)));
    const done = await changeBoard(dir, (b) => edits.note(b, { id: '01', text: 'first' }));
    assert.equal(done.board.options[0].note, 'first');
    const refused = await changeBoard(dir, (b, exists) => edits.round(b, { id: '01', src: 'missing.html' }, exists));
    assert.ok(refused.why);
    assert.equal((await readBoard(dir)).options[0].rounds.length, 1);
    await Promise.all(Array.from({ length: 25 }, (_, i) => changeBoard(dir, (b) => edits.comment(b, { id: '01', text: `c${i}` }))));
    assert.equal((await readBoard(dir)).options[0].rounds[0].said.length, 25);
    writeFileSync(join(dir, 'board.json'), '{ not json');
    assert.equal((await changeBoard(dir, () => null)).broken, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a standalone install works without other skills, preserves edits and checks both destinations first', () => {
  const home = mkdtempSync(join(tmpdir(), 'mock profile '));
  const env = { HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: join(home, 'custom claude') };
  const codex = join(home, '.agents/skills/mach');
  const claude = join(env.CLAUDE_CONFIG_DIR, 'skills/mach');
  const run = (...args) => execFileSync(process.execPath, args, { env, encoding: 'utf8', stdio: 'pipe' });
  const install = (...args) => run(join(source, '../../install.mjs'), ...args);
  try {
    const link = join(home, 'linked source');
    symlinkSync(join(source, '../..'), link, 'junction');
    const linked = join(link, 'install.mjs');
    assert.match(run(linked, '--help'), /Usage: node install/);
    assert.match(run(linked, '--claude'), /Installed/);
    assert.ok(!existsSync(codex));
    const doc = join(claude, 'SKILL.md');
    writeFileSync(doc, 'My custom instructions');
    assert.throws(() => install(), /Existing skill/);
    assert.equal(readFileSync(doc, 'utf8'), 'My custom instructions');
    assert.ok(!existsSync(codex));
    install('--codex');
    for (const file of files) assert.deepEqual(readFileSync(join(codex, file)), readFileSync(join(source, file)));
    assert.ok(!existsSync(join(codex, 'board/test')));
    assert.match(install('--codex'), /Already installed/);
    const cli = join(codex, 'board/mock.mjs');
    const status = run(cli, 'doctor');
    assert.match(status, /Core ready/);
    assert.doesNotMatch(status, /Chromium|Playwright/);
    const help = run(cli, 'help');
    assert.match(help, /^Usage: node mock\.mjs/);
    assert.doesNotMatch(help, /shots|Chromium|Playwright/);
    assert.match(run(cli, 'doctor', '--preflight'), /Hub: available/);
    assert.ok(!existsSync(join(home, '.mocks')));
    rmSync(join(codex, 'example/02.html'));
    assert.throws(() => run(cli, 'doctor'), /example\/02.html/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('both apps can share a previously empty skills directory', () => {
  const home = mkdtempSync(join(tmpdir(), 'mock shared '));
  const shared = join(home, '.agents/skills');
  const claude = join(home, '.claude');
  try {
    mkdirSync(shared, { recursive: true });
    mkdirSync(claude);
    symlinkSync(shared, join(claude, 'skills'), 'junction');
    const env = { HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: claude };
    const install = () => execFileSync(process.execPath, [join(source, '../../install.mjs')], { env, encoding: 'utf8', stdio: 'pipe' });
    assert.match(install(), /Installed/);
    assert.ok(existsSync(join(claude, 'skills/mach/SKILL.md')));
    assert.match(install(), /Already installed/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('a run times exactly the named rounds and keeps one record even across options', () => {
  const b = board(option('01', 1), option('02', 1));
  const start = Date.now() - 4000;
  b.options[0].rounds[0].addedAt = start + 2000;
  b.options[1].rounds[0].addedAt = start + 1000;
  const input = { refs: ['01/1', '02/1'], start, data: { skills: ['Mock'], agents: ['Design reviewer'], tools: ['Browser'], guides: ['Mach · UX reasoning'], passed: ['Phone'], input: 20, cached: 18, output: 2 } };
  const before = structuredClone(b);
  for (const bad of [{ refs: ['01/1', '02/2'] }, { refs: ['01/1', '01/1'] }, { start: start + 1800 },
    { data: { tools: ['Mock'], cached: 2, input: 1 } }, { data: { tools: ['Mock'], costUsd: -1 } },
    { data: { tools: ['Browser'], skills: 'Mock' } }, { data: { tools: ['Browser'], agents: [{}] } },
    { data: { tools: ['Mock'], raw: 'Private' } }, { data: { tools: [{}] } }]) {
    assert.ok(edits.report(b, { ...input, ...bad }, yes));
    assert.deepEqual(b, before);
  }
  assert.equal(edits.report(b, input, yes), null);
  assert.deepEqual(b.options.map((o) => o.rounds[0].run), [0, 0]);
  assert.equal(b.runs.length, 1);
  assert.deepEqual(b.runs[0].skills, ['Mock']);
  assert.deepEqual(b.runs[0].agents, ['Design reviewer']);
  assert.equal(b.runs[0].firstMs, 1000);
  assert.equal(b.runs[0].allMs, 2000);
  assert.ok(b.runs[0].totalMs >= 4000);
  assert.equal(edits.round(b, { id: '02', src: 'later.html' }, yes), null);
  assert.equal(b.options[1].rounds[1].run, undefined);
  assert.equal(edits.pick(b, { id: '02', round: 1, status: 'kept' }), null);
  b.runs[0].costUsd = 0.03;
  assert.deepEqual(problems(b, yes), []);
  assert.ok(edits.report(b, input, yes));
  assert.equal(b.runs.length, 1);
});

test('start returns while the daily check is pending and cached notices repeat weekly', async (t) => {
  assert.equal(version, JSON.parse(readFileSync(join(source, '../../package.json'))).version);
  const home = mkdtempSync(join(tmpdir(), 'mach-update-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const file = join(home, 'update.json');
  const gate = join(home, 'ready');
  const latest = '999.10.0';
  const stub = String.raw`import { existsSync, appendFileSync } from 'node:fs';
    Date.now = () => 1700000000000 + Number(process.env.DAY) * 86400000;
    globalThis.fetch = async (url, opts) => {
      appendFileSync(process.env.GATE + '.log', url + '\n');
      for (let i = 0; i < 120 && !existsSync(process.env.GATE); i++) await new Promise(r => setTimeout(r, 10));
      if (!existsSync(process.env.GATE) || !opts.signal) throw Error('offline');
      return Response.json({ version: process.env.LATEST });
    }`;
  const run = (day, extra = {}) => {
    const result = spawnSync(process.execPath, [join(source, 'board/mock.mjs'), 'start'], {
      env: { ...process.env, MOCK_HOME: home, CI: '', MACH_NO_UPDATE_CHECK: '', DAY: String(day), LATEST: latest,
        NODE_OPTIONS: '--import=data:text/javascript,' + encodeURIComponent(stub), GATE: gate, ...extra }, encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout.trim(), /^\d+$/);
    return result.stderr;
  };
  assert.equal(run(0, { MACH_NO_UPDATE_CHECK: '1' }), '');
  assert.equal(run(0, { CI: 'true' }), '');
  assert.equal(existsSync(file), false);
  assert.equal(run(0), '');
  assert.equal(JSON.parse(readFileSync(file)).release, undefined);
  writeFileSync(gate, 'ready');
  for (let i = 0; i < 100 && !JSON.parse(readFileSync(file)).release; i++) await new Promise((done) => setTimeout(done, 20));
  const notice = run(0);
  assert.ok(notice.includes(`Mach ${latest} is available (installed ${version})`));
  assert.equal(run(0), '');
  assert.equal(readFileSync(gate + '.log', 'utf8').trim(), 'https://raw.githubusercontent.com/jsfowles/mach/main/package.json');
  const state = JSON.parse(readFileSync(file));
  const advance = (day, release = latest) => writeFileSync(file, JSON.stringify({ ...state, checked: state.checked + day * 86400000, release }));
  advance(6);
  assert.equal(run(6), '');
  advance(7);
  assert.equal(run(7), notice);
  for (const release of [version, '0.9.9', '999.0.0-beta', '']) {
    advance(7, release);
    assert.equal(run(7), '');
  }
});

test('preflight distinguishes blocked loopback from an unreachable existing hub', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mach blocked '));
  const env = { HOME: dir, USERPROFILE: dir, MOCK_HOME: dir, MACH_NO_UPDATE_CHECK: '1' };
  const blocked = join(dir, 'blocked.mjs');
  const run = (...args) => execFileSync(process.execPath, ['--import', blocked, join(source, 'board/mock.mjs'), ...args],
    { env, encoding: 'utf8', stdio: 'pipe' });
  try {
    writeFileSync(blocked, `import { Server } from 'node:net';
      const deny = () => { throw Object.assign(new Error('Denied'), { code: 'EPERM' }); };
      Server.prototype.listen = deny;
      globalThis.fetch = deny;`);
    assert.match(run('doctor', '--preflight'), /Hub: unavailable.*offline/);
    writeFileSync(join(dir, 'hub.json'), JSON.stringify({ port: 4310 }));
    writeFileSync(join(dir, 'board.json'), JSON.stringify(board(option('A', 1))));
    assert.match(run('doctor', '--preflight'), /Hub: unreachable.*read-only/);
    assert.match(run('summary', dir, '--local'), /read-only[\s\S]*Option A/);
    assert.throws(() => run('keep', dir, 'A'), /Cannot reach/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an unknown command and a failed command each exit with one clear message', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mach errors '));
  const env = { HOME: dir, USERPROFILE: dir, MOCK_HOME: dir, MACH_NO_UPDATE_CHECK: '1' };
  const run = (...args) => spawnSync(process.execPath, [join(source, 'board/mock.mjs'), ...args], { env, encoding: 'utf8' });
  try {
    const unknown = run('constructor', dir);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /^Unknown command constructor\./);
    const board = join(dir, 'site', '.mocks', 'hero');
    assert.equal(run('init', board, '--title', 'Test', '--view', 'desktop').status, 0);
    const again = run('init', board, '--title', 'Test', '--view', 'desktop');
    assert.equal(again.status, 1);
    assert.equal(again.stderr, `${join(board, 'board.json')} already exists. Run start without --title and --brief to add to it.\n`);
    for (const stray of [join(dir, 'Documents', 'mocks', 'hero'), join(dir, '.mocks', 'hero')]) {
      const refused = run('init', stray, '--title', 'Test', '--view', 'desktop');
      assert.equal(refused.status, 2);
      assert.match(refused.stderr, /project's own \.mocks folder/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('offline comparison preserves local rounds and excludes hidden, cut and remote pages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mach offline '));
  const run = (...args) => execFileSync(process.execPath, [join(source, 'board/mock.mjs'), 'offline', dir, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
  try {
    const a = option('A', 3, { name: '<unsafe>' });
    a.rounds[0].src = 'a page.html?mode=1&x=2#top';
    a.rounds[2].status = 'cut';
    const b = option('B', 1, { hidden: true });
    const c = option('C', 1);
    c.rounds[0].src = 'https://example.com/';
    const save = () => writeFileSync(join(dir, 'board.json'), JSON.stringify(board(a, b, c)));
    save();
    for (const page of ['a page.html', 'A-2.html', 'A-3.html', 'B-1.html']) writeFileSync(join(dir, page), 'ok');
    assert.throws(() => run(), /local HTML/);
    const html = readFileSync(run('--only', 'A'), 'utf8');
    assert.equal(html.match(/<iframe/g).length, 6);
    assert.match(html, /a%20page.html\?mode=1&amp;x=2#top/);
    assert.match(html, /&lt;unsafe&gt;/);
    assert.doesNotMatch(html, /A-3|B-1|<unsafe>/);
    a.rounds[0].src = '../outside.html';
    save();
    assert.throws(() => run('--only', 'A'), /inside the board/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('wheel zoom eases at the pointer, reverses immediately and leaves plain scrolling alone', async (t) => {
  const { createCamera } = await import('../skills/mach/board/camera.js');
  const events = {};
  const reduced = { matches: false };
  let paint;
  globalThis.requestAnimationFrame = (fn) => { paint = fn; };
  globalThis.matchMedia = () => reduced;
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.matchMedia;
  });
  const stage = { addEventListener: (key, fn) => { events[key] = fn; }, classList: { add() {}, remove() {} } };
  const pane = { style: {}, getBoundingClientRect: () => ({ left: 10, top: 20, height: 600 }) };
  const world = { style: { getPropertyValue() {}, setProperty() {} }, hasAttribute: () => false, querySelectorAll: () => [] };
  const cam = createCamera({ stage, pane, world, placed() {} });
  const scroll = (deltaY, ctrlKey = true) => events.wheel({
    preventDefault() {}, ctrlKey, deltaMode: 0, deltaX: 0, deltaY, clientX: 210, clientY: 120,
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(performance, 'now', () => 0);
  scroll(100);
  assert.equal(cam.view.k, 1);
  paint(16);
  assert.ok(cam.view.k > 0.92 && cam.view.k < 1);
  const first = cam.view.k;
  scroll(100);
  paint(32);
  assert.ok(cam.view.k < first);
  const second = cam.view.k;
  scroll(-100);
  paint(48);
  assert.ok(cam.view.k > second);
  paint(160);
  assert.ok(Math.abs(cam.view.x + 200 * cam.view.k - 200) < 1e-6);
  reduced.matches = true;
  cam.zoomAt(0, 0, 1);
  scroll(500);
  paint(161);
  assert.ok(Math.abs(cam.view.k - Math.exp(-0.15)) < 1e-6);
  const before = cam.view;
  scroll(40, false);
  assert.equal(cam.view.k, before.k);
  assert.equal(cam.view.y, before.y - 40);
});

test('newly visible frames start loading during movement and survive a quick return', async (t) => {
  const { createFrames } = await import('../skills/mach/board/frames.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let left = 900;
  let loads = 0;
  globalThis.addEventListener = () => {};
  globalThis.ResizeObserver = class { observe() {} };
  globalThis.document = { createElement: () => ({
    dataset: {}, isConnected: true, setAttribute() {}, append() {}, addEventListener() {}, querySelector() {},
    remove() {}, insertBefore() { loads++; },
    getBoundingClientRect: () => ({ left, right: left + 400, top: 0, bottom: 400, width: 400 }),
  }) };
  t.after(() => {
    delete globalThis.addEventListener;
    delete globalThis.ResizeObserver;
    delete globalThis.document;
  });
  const pane = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 }) };
  const frames = createFrames({ pane });
  const box = frames.make({ file: '01.html', size: [400, 400] });
  frames.placed(false, true);
  assert.equal(loads, 0);
  left = 100;
  frames.placed(true, false);
  t.mock.timers.tick(80);
  assert.equal(loads, 1);
  assert.equal(box.dataset.level, 'asleep');
  left = 900;
  frames.placed(true, false);
  t.mock.timers.tick(80);
  left = 100;
  frames.placed(false, false);
  assert.equal(box.dataset.level, 'awake');
  assert.equal(loads, 1);
});

test('handoff writes one file for a kept round and refuses an open one or a missing scope', () => {
  const home = mkdtempSync(join(tmpdir(), 'mock handoff '));
  const dir = join(home, 'board');
  const env = { ...process.env, HOME: home, USERPROFILE: home, MOCK_HOME: join(home, '.mocks') };
  const run = (...args) => spawnSync(process.execPath, [join(source, 'board/mock.mjs'), 'handoff', dir, ...args], { env, encoding: 'utf8' });
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '01.html'), '<h1>Hi</h1>');
    writeFileSync(join(dir, '01-r2.html'), '<style>h1 { color: #a84e35; }</style><section data-part="Hero"><h1>Hi</h1></section><section data-part="Hero"></section><div data-part="PriceCard"></div>');
    writeFileSync(join(dir, 'rules.md'), '- Styles live in a colocated module file.');
    writeFileSync(join(dir, 'board.json'), JSON.stringify(board({ ...option('01', 1), rounds: [
      { src: '01.html', note: 'First pass', said: ['Keep the headline'] },
      { src: '01-r2.html?variant=b#form', note: 'Warmer', from: '01/1', status: 'kept', asked: 'Calmer button' },
    ] })));
    assert.match(run('01/2').stderr, /needs --scope/);
    assert.match(run('01/1', '--scope', 'One screen').stderr, /not kept/);
    assert.match(run('01/2', '--scope', 'One screen: /pricing', '--rules', join(dir, 'rules.md')).stdout, /2 marked parts, 2 rounds/);
    const text = readFileSync(join(dir, 'handoff.md'), 'utf8');
    for (const want of ['One screen: /pricing', '**01/1** First pass', 'Said: "Keep the headline"', '- Hero\n- PriceCard', 'colocated module file', '`#a84e35`', '01-r2.html`. Open it with `?variant=b#form` on the end', 'Asked for: "Calmer button"', '- [ ] PriceCard:', 'built "']) assert.ok(text.includes(want), want);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('audit measures a round, and sheet adds one System row above the options', () => {
  const home = mkdtempSync(join(tmpdir(), 'mock system '));
  const dir = join(home, 'board');
  const env = { ...process.env, HOME: home, USERPROFILE: home, MOCK_HOME: join(home, '.mocks') };
  const run = (...args) => execFileSync(process.execPath, [join(source, 'board/mock.mjs'), ...args], { env, encoding: 'utf8', stdio: 'pipe' });
  try {
    mkdirSync(join(dir, 'system'), { recursive: true });
    writeFileSync(join(dir, 'site.css'), 'h1 { color: #a84e35; font-size: 32px; transition: opacity 0.3s ease-out; }\np { color: #a94f36; padding: 16px 15px; }');
    writeFileSync(join(dir, '01.html'), '<link rel="stylesheet" href="site.css"><style>body { background: #f4f2ee; gap: 16px; }</style><h1 style="margin: 8px">Hi</h1>');
    writeFileSync(join(dir, 'board.json'), JSON.stringify(board({ ...option('01', 1), rounds: [{ src: '01.html', status: 'kept' }] })));
    assert.match(run('audit', dir, '01/1'), /colour/);
    const audit = readFileSync(join(dir, 'system/audit.md'), 'utf8');
    for (const value of ['#a84e35', '32px', '0.3s', 'ease-out', '16px']) assert.ok(audit.includes(`\`${value}\``), value);
    assert.match(audit, /Near duplicates \(1\): `#a84e35` and `#a94f36`/);

    writeFileSync(join(dir, 'system/tokens-r1.css'), ':root {\n  /* Colour. */\n  --ink: #111;\n}');
    writeFileSync(join(dir, 'system/logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    assert.match(run('sheet', dir, '--tokens', 'system/tokens-r1.css', '--from', '01/1', '--logo', 'system/logo.svg'), /Round: S\/1/);
    writeFileSync(join(dir, 'system/tokens-r2.css'), ':root { --ink: #000; }');
    assert.match(run('sheet', dir, '--tokens', 'system/tokens-r2.css'), /Round: S\/2/);
    const saved = JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8'));
    const [row, first] = saved.options;
    assert.deepEqual([row.id, row.kind, row.source, first.id], ['S', 'system', '01/1', '01']);
    assert.deepEqual(row.rounds.map((r) => [r.src, r.from]), [['system-r1.html', undefined], ['system-r2.html', 'S/1']]);
    assert.equal(first.rounds[0].archived, undefined);
    assert.match(readFileSync(join(dir, 'system-r2.html'), 'utf8'), /data-tokens="system\/tokens-r2.css"/);
    assert.match(readFileSync(join(dir, 'system-r2.html'), 'utf8'), /data-logo="system\/logo.svg"/);
    assert.deepEqual(problems(saved, (rel) => existsSync(join(dir, rel))), []);
    assert.match(edits.add(saved, { id: 'T', name: 'Again', axis: 'x', src: '01.html', kind: 'system' }, yes), /already has a system row/);
    assert.match(problems({ ...saved, options: [{ ...row, kind: 'theme' }, first] }, yes).join(), /kind must be system/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('sketch makes one lasting board for a project, also from its worktree, and keeps its drawings', () => {
  const home = mkdtempSync(join(tmpdir(), 'mach-sketch-'));
  const project = join(home, 'project');
  const tree = join(home, 'tree');
  const env = { ...process.env, MOCK_HOME: join(home, 'mocks'), MACH_NO_UPDATE_CHECK: '1' };
  const git = (...args) => execFileSync('git', ['-C', project, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { stdio: 'pipe' });
  const run = (...args) => spawnSync(process.execPath, [join(source, 'board/mock.mjs'), ...args], { encoding: 'utf8', env });
  mkdirSync(project);
  try {
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'start');
    git('worktree', 'add', '-q', tree);
    const first = run('sketch', project);
    assert.match(first.stdout, /Next: 01/, first.stderr);
    const folder = first.stdout.match(/^Folder: (.+)$/m)[1];
    assert.match(folder, /project\/\.mocks\/sketches$/);
    assert.ok(existsSync(join(folder, 'kit.js')));
    writeFileSync(join(folder, '01.html'), '<p>hi');
    assert.equal(run('add', folder, '01', '--name', 'How', '--axis', 'So', '--src', '01.html').status, 0);
    const again = run('sketch', tree);
    assert.match(again.stdout, /Next: 02/, again.stderr);
    assert.ok(again.stdout.includes(folder));
    assert.equal(git('status', '--porcelain').toString(), '');
  } finally {
    run('stop');
    rmSync(home, { recursive: true, force: true });
  }
});

test('a new board from a worktree lives in the main checkout, and later chats in any worktree reach it', () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'mach-shared-')));
  const project = join(home, 'project');
  const [one, two] = [join(home, 'worktrees', 'one', 'project'), join(home, 'worktrees', 'two', 'project')];
  const env = { ...process.env, MOCK_HOME: join(home, 'mocks'), MACH_NO_UPDATE_CHECK: '1' };
  const git = (...args) => execFileSync('git', ['-C', project, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { stdio: 'pipe' }).toString();
  const run = (cwd, ...args) => spawnSync(process.execPath, [join(source, 'board/mock.mjs'), ...args], { encoding: 'utf8', env, cwd });
  const fresh = ['--title', 'Hero', '--brief', 'Book', '--view', 'desktop', '--no-brand', '--local'];
  mkdirSync(join(project, 'site'), { recursive: true });
  try {
    git('init', '-q');
    writeFileSync(join(project, 'site', 'a.txt'), 'a');
    git('add', '.');
    git('commit', '-q', '-m', 'start');
    git('worktree', 'add', '-q', '-b', 'one', one);
    git('worktree', 'add', '-q', '-b', 'two', two);

    const made = run(one, 'start', '.mocks/hero', ...fresh);
    assert.equal(made.status, 0, made.stderr);
    const folder = join(project, '.mocks', 'hero');
    assert.ok(made.stdout.includes(`Shared by every worktree: ${folder}`), made.stdout);
    writeFileSync(join(one, '.mocks/hero/01.html'), '<p>hi');
    assert.equal(run(one, 'add', '.mocks/hero', '01', '--name', 'A', '--axis', 'B', '--src', '01.html').status, 0);
    assert.ok(existsSync(join(folder, '01.html')));

    assert.match(run(two, 'start', '.mocks/hero', ...fresh).stderr, /already exists\. Run start without/);
    assert.match(run(two, 'start', '.mocks/hero', '--no-brand', '--local').stdout, /01 A/);
    assert.ok(existsSync(join(two, '.mocks/hero/01.html')));
    for (const cwd of [project, one, two]) assert.equal(execFileSync('git', ['-C', cwd, 'status', '--porcelain']).toString(), '');

    // A project in a subfolder keeps its place in the main checkout.
    assert.equal(run(join(one, 'site'), 'start', '.mocks/nav', ...fresh).status, 0);
    assert.ok(existsSync(join(project, 'site/.mocks/nav/board.json')));

    // A board made in a worktree before this rule stays there.
    mkdirSync(join(two, '.mocks/old'));
    writeFileSync(join(two, '.mocks/old/board.json'), JSON.stringify(board(option('01', 1))));
    assert.ok(run(two, 'summary', '.mocks/old', '--local').stdout.includes(`Folder: ${join(two, '.mocks/old')}`));

    // Without write access to the main checkout, the board stays in the worktree.
    mkdirSync(join(project, '.mocks'), { recursive: true });
    chmodSync(join(project, '.mocks'), 0o500);
    assert.equal(run(one, 'start', '.mocks/boxed', ...fresh).status, 0);
    chmodSync(join(project, '.mocks'), 0o700);
    assert.ok(existsSync(join(one, '.mocks/boxed/board.json')));

    assert.equal(run(two, 'serve', '.mocks/hero').status, 0);
    assert.match(run(one, 'list', '.').stdout, /^Hero \(Needs a pick\)  http.+hero$/m);
    assert.doesNotMatch(run(home, 'list', home).stdout, /Hero/);

    rmSync(join(one, '.mocks/boxed'), { recursive: true });
    git('worktree', 'remove', one);
    assert.ok(existsSync(join(folder, '01.html')));
  } finally {
    run(home, 'stop');
    rmSync(home, { recursive: true, force: true });
  }
});

test('holds stay with an option, reach a new one made from it, and stop at six short lines', () => {
  const b = board(option('01', 1));
  assert.equal(edits.hold(b, { id: '01', text: 'The old swarm' }), null);
  assert.equal(edits.hold(b, { id: '01', text: 'The old swarm' }), null);
  assert.deepEqual(b.options[0].holds, ['The old swarm']);
  assert.match(edits.hold(b, { id: '01', text: 'two\nlines' }), /one short line/);
  assert.equal(edits.add(b, { id: '02', name: 'B', axis: 'B', src: '02.html', from: '01/1' }, () => true), null);
  assert.deepEqual(b.options[1].holds, ['The old swarm']);
  assert.equal(edits.hold(b, { id: '02', drop: 1 }), null);
  assert.deepEqual([b.options[0].holds, b.options[1].holds], [['The old swarm'], []]);
  assert.match(edits.hold(b, { id: '01', drop: 4 }), /no hold 4/);
  for (const n of [2, 3, 4, 5, 6]) assert.equal(edits.hold(b, { id: '01', text: `Part ${n}` }), null);
  assert.match(edits.hold(b, { id: '01', text: 'Part 7' }), /Six/);
});

test('rounds without a Keep add up until a Keep or a fresh set of alternatives', () => {
  const b = board(option('01', 1));
  const next = (from, group) => assert.equal(edits.round(b, { id: '01', src: `01-r${b.options[0].rounds.length + 1}.html`, from, group }, () => true), null);
  next('01/1');
  next('01/2');
  assert.deepEqual(sinceKeep(b, '01/3'), { tries: 3, kept: false });
  next('01/3', 'g');
  next('01/3', 'g');
  assert.equal(sinceKeep(b, '01/5').tries, 1);
  next('01/5');
  assert.equal(sinceKeep(b, '01/6').tries, 2);
  edits.pick(b, { id: '01', round: 5, status: 'kept' });
  assert.deepEqual(sinceKeep(b, '01/6'), { tries: 1, kept: true });
  assert.deepEqual(sinceKeep(b, '01/5'), { tries: 0, kept: true });
});

test('a board in an app wears its accent and passes its shortcuts back, and listens to no one else', async () => {
  const styles = new Map();
  const root = { dataset: {}, style: { setProperty: (name, value) => styles.set(name, value), removeProperty: (name) => styles.delete(name) } };
  const sent = [];
  const parent = { postMessage: (...args) => sent.push(args) };
  let hear;
  Object.assign(globalThis, { window: {}, parent, document: { baseURI: 'http://127.0.0.1:4310/b/nav/', documentElement: root }, addEventListener: (_type, run) => (hear = run) });
  try {
    const { passKey } = await import('../skills/mach/board/dom.js?framed');
    assert.deepEqual(sent.shift(), [{ machReady: true }, '*']);
    const say = (data, source = parent) => hear({ source, origin: 'http://127.0.0.1:7777', data });
    const press = () => passKey({ metaKey: true, code: 'KeyU', preventDefault() {} });

    say({ machKeys: ['meta+KeyU'], machAccent: '#6fd3e0' }, {});
    press();
    assert.deepEqual([root.dataset, styles.size, sent.length], [{}, 0, 0]);

    say({ machKeys: ['meta+KeyU'], machAccent: '#6fd3e0' });
    press();
    assert.equal(root.dataset.framed, 'colored');
    assert.match(styles.get('--accent'), /, #6fd3e0\)$/);
    assert.deepEqual(sent, [[{ machKey: 'meta+KeyU' }, 'http://127.0.0.1:7777']]);

    say({ machKeys: [], machAccent: 'url(//example.com)' });
    assert.deepEqual([root.dataset.framed, styles.size], ['', 0]);
  } finally {
    for (const name of ['window', 'parent', 'document', 'addEventListener']) delete globalThis[name];
  }
});

test('a board says what it waits for, and only a kept round can be built', () => {
  const b = board(option('01', 2), option('02', 1));
  assert.equal(boardState(b), 'Needs a pick');
  assert.match(edits.built(b, { ref: '01/2' }), /not kept/);
  edits.pick(b, { id: '01', round: 2, status: 'kept' });
  assert.equal(boardState(b), 'Picked');
  assert.match(edits.built(b, { ref: '01/2', url: 'javascript:alert(1)' }), /full address/);
  assert.match(edits.built(b, { ref: '01/9' }), /No round/);
  assert.equal(edits.built(b, { ref: '01/2', url: 'http://localhost:3000/pricing' }), null);
  assert.equal(boardState(b), 'Built');
  assert.deepEqual(problems(b, yes), []);
  assert.equal('built' in preview(b).options[0].rounds[1], false);
  edits.pick(b, { id: '01', round: 2, status: 'open' });
  assert.equal(boardState(b), 'Needs a pick');
  edits.pick(b, { id: '01', round: 2, status: 'kept' });
  edits.built(b, { ref: '01/2', drop: true });
  assert.equal(boardState(b), 'Picked');
  assert.equal(boardState({ ...board(option('01', 1)), sizes: { drawing: [960, 600] } }), '');
  assert.equal(boardState(board(option('01', 1, { status: 'cut' }))), '');
  assert.equal(boardState(board()), '');
});

test('editing a pick says so, and new alternatives ask for a new pick', () => {
  const b = board(option('01', 1), option('02', 1));
  const next = (from, group) => assert.equal(edits.round(b, { id: '01', src: `01-r${b.options[0].rounds.length + 1}.html`, from, group }, yes), null);
  next('01/1');
  assert.equal(boardState(b), 'Needs a pick');
  edits.pick(b, { id: '01', round: 2, status: 'kept' });
  next('01/2');
  next('01/3');
  assert.equal(boardState(b), 'Picked, then changed');
  edits.pick(b, { id: '01', round: 4, status: 'kept' });
  assert.equal(boardState(b), 'Picked');
  next('01/4', 'g');
  next('01/4', 'g');
  assert.equal(boardState(b), 'Needs a pick');
});
