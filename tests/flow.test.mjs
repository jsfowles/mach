import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { canvasView, cellsOf, comingOptions, edits, flaw, orderedIds, preview, resolveRound, routeOf } from '../skills/mach/board/shape.mjs';
import { makeWorld } from './world.mjs';

const directions = [{ id: 'list', name: 'List' }, { id: 'drawer', name: 'Drawer' }, { id: 'page', name: 'Full page' }];
const step = (id, name) => ({ id, name, frames: Object.fromEntries(directions.map((d) => [d.id, `${id}-${d.id}`])) });
const home = step('home', 'Home');
const checkout = step('pay', 'Checkout');
const flow = { steps: [home, checkout], directions };
const input = (id) => ({ id, name: id, axis: 'Layout', src: `${id}.html` });
const yes = () => true;

test('planned pages and reserved frames stay put in either arrival order, including across a restart', () => {
  for (const ids of [['01', '03', '02'], ['03', '02', '01']]) {
    let b = { options: [] };
    const order = ['01', '02', '03'];
    assert.equal(edits.plan(b, { options: order.map(input) }), null);
    for (const id of ids) {
      b = JSON.parse(JSON.stringify(b));
      assert.equal(edits.add(b, input(id), yes), null);
      assert.deepEqual(orderedIds(b, comingOptions(b)), order);
    }
    assert.deepEqual(b.options.map((o) => o.id), order);
    assert.equal(b.plan, undefined);
  }
  const board = { options: [] };
  assert.equal(edits.flow(board, { flow }), null);
  const ids = [...cellsOf(flow).keys()];
  for (const i of [2, 0, 5, 4, 3]) assert.equal(edits.add(board, input(ids[i]), yes), null);
  assert.deepEqual(comingOptions(board).map((o) => o.id), ['home-drawer']);
  assert.equal(edits.add(board, input(ids[1]), yes), null);
  assert.match(edits.add(board, input(ids[1]), yes), /already exists/);
  assert.deepEqual(orderedIds(board, comingOptions(board)), ids);
  assert.equal(flaw(board), null);
  assert.match(flaw({ ...board, flow: { ...flow, presentation: 'unknown' } }), /presentation/);
  assert.match(flaw({ ...board, route: { direction: 'list' } }), /chosen path/);
});

test('reordering and inserting steps preserves links and feedback and refuses ambiguous mappings', () => {
  const b = { options: [] };
  edits.flow(b, { flow });
  const id = 'home-drawer';
  edits.add(b, input(id), yes);
  edits.pick(b, { id, round: 1, status: 'kept' });
  edits.comment(b, { id, round: 1, text: 'Keep this' });
  const before = structuredClone(b.options);
  const after = { directions, steps: [checkout, step('confirm', 'Confirmation'), home] };
  assert.equal(edits.flow(b, { flow: after }), null);
  assert.equal(cellsOf(b.flow).get(id).row, 3);
  assert.equal(resolveRound(b, `${id}/1`).round.said[0], 'Keep this');
  assert.deepEqual(b.options, before);
  assert.match(edits.flow(b, { flow }), /Keep/);
  assert.match(edits.flow(b, { flow: { ...flow, steps: [home, { ...checkout, frames: home.frames }] } }), /unique/);
  assert.equal(b.flow, after);
  assert.equal(preview(b).flow.steps.length, 1);
  b.options[0].hidden = true;
  assert.equal(preview(b).flow, undefined);
});

test('section headings survive review export, omit hidden steps and keep frame identities', () => {
  const b = { options: [] };
  const steps = [{ ...home, section: 'Browse' }, { ...checkout, section: 'Buy' }];
  assert.equal(edits.flow(b, { flow: { directions, steps } }), null);
  for (const id of cellsOf(flow).keys()) edits.add(b, input(id), yes);
  assert.deepEqual(preview(b).flow.steps.map((s) => s.section), ['Browse', 'Buy']);
  for (const o of b.options) o.hidden = o.id.startsWith('home-');
  assert.deepEqual(preview(b).flow.steps.map((s) => s.section), ['Buy']);
  assert.equal(edits.flow(b, { flow }), null);
  assert.equal(resolveRound(b, 'pay-page/1').round.src, 'pay-page.html');
  assert.match(edits.flow(b, { flow: { directions, steps: [{ ...home, section: ' ' }] } }), /section/);
});

test('an open alternative in a legacy comparison can be revised once without replacing its sibling', () => {
  const b = { options: [] };
  edits.add(b, { ...input('a'), group: 'batch' }, yes);
  edits.round(b, { id: 'a', src: 'second.html', group: 'batch' }, yes);
  const change = { id: 'a', from: 'a/1', expect: 'a/1', src: 'new.html' };
  assert.equal(edits.round(b, change, yes), null);
  assert.equal(b.options[0].rounds[0].archived, true);
  assert.ok(!b.options[0].rounds[1].archived);
  assert.match(edits.round(b, change, yes), /no longer current/);
  assert.equal(edits.round(b, { ...change, from: 'a/2', expect: 'a/2', src: 'again.html' }, yes), null);
});

test('links from Compare, Follow and Chosen path resolve to the intended scope without writing', async (t) => {
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '' } });
  t.after(w.close);
  const dir = w.nav;
  const file = join(w.root, 'layout.json');
  writeFileSync(file, JSON.stringify({ directions, steps: [{ ...home, frames: { list: '01', drawer: '05', page: '09' } }] }));
  w.cli('flow', dir, file);
  const { link } = JSON.parse(w.cli('compare', dir, 'home'));
  const locate = (...args) => JSON.parse(w.cli('locate', dir, ...args)).ref;
  assert.throws(() => locate(link + '/+'), /No pinned revision/);
  w.cli('route', dir, 'drawer');
  w.cli('round', dir, '05', '--from', '05/2', '--src', 'tall.html');
  const saved = await w.read(dir);
  assert.throws(() => locate(link), /Which frame/);
  assert.equal(locate(link, '--direction', 'Drawer'), '05/3');
  assert.equal(locate('#~home/drawer'), '05/3');
  assert.equal(locate(link + '/drawer'), '05/3');
  assert.equal(locate(link + '/+'), '05/2');
  assert.equal(locate('#05/2'), '05/2');
  assert.equal(locate('#05/2/behind'), '05/2');
  assert.throws(() => locate(link + '/drawer', '--direction', 'list'), /No matching frame/);
  assert.throws(() => locate(link + '/drawer/extra'), /Check the step link/);
  assert.deepEqual(await w.read(dir), saved);
});

test('mapped export projects exact revisions and their assets and leaves the original and previous export intact', async (t) => {
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '' } });
  t.after(w.close);
  const dir = w.nav;
  const out = join(w.root, 'review');
  const map = join(w.root, 'map.json');
  const data = await w.read(dir);
  data.options[1].rounds[0] = { src: '05.html?view=one#content', status: 'kept', said: ['Private feedback'] };
  data.options[1].rounds[1] = { src: '05-r2.html?view=two', status: 'open', note: 'Private note' };
  data.options[0].rounds[0].status = 'cut';
  data.options[2].rounds[0].archived = true;
  data.options.push({ id: 'hidden', name: 'Hidden', axis: 'Hidden', hidden: true, rounds: [{ src: '09.html' }] });
  w.save(dir, data);
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, '05.html'), '<link href="assets/site.css" rel="stylesheet"><script type="module" src="ui.js"></script><main>First</main>');
  writeFileSync(join(dir, 'ui.js'), 'import "./nested.js";');
  writeFileSync(join(dir, 'nested.js'), 'export const a = true;');
  writeFileSync(join(dir, 'assets/site.css'), 'body { background: url(icon.svg) }');
  for (const file of ['icon.svg', 'runtime.svg', 'unrelated.svg']) writeFileSync(join(dir, 'assets', file), '<svg/>');
  symlinkSync(join(dir, 'board.json'), join(dir, 'assets/metadata.svg'));
  const source = readFileSync(join(dir, 'board.json'), 'utf8');
  const config = { presentation: 'comparison', directions: directions.slice(0, 2), steps: [{ ...home, section: 'Browse', frames: { list: '05/1', drawer: '05/2' } }], assets: ['assets/runtime.svg'] };
  const exportMap = (next, to = out) => {
    writeFileSync(map, JSON.stringify(next));
    return w.cli('export', dir, to, '--flow', map);
  };
  assert.match(exportMap(config), /2 mapped rounds/);
  const written = join(out, 'api/board');
  const original = readFileSync(written, 'utf8');
  const view = JSON.parse(original);
  assert.equal(view.flow.presentation, 'comparison');
  assert.equal(view.flow.steps[0].section, 'Browse');
  assert.deepEqual(view.options.map((o) => [o.id, o.rounds[0].src, o.rounds[0].status]), [
    ['05-1', '05.html?view=one#content', 'kept'], ['05-2', '05-r2.html?view=two', 'open'],
  ]);
  assert.doesNotMatch(original, /Private|brief|said|\/Users\//);
  assert.deepEqual(readdirSync(join(out, 'f')).sort(), ['05-r2.html', '05.html', 'assets', 'nested.js', 'ui.js']);
  assert.deepEqual(readdirSync(join(out, 'f/assets')).sort(), ['icon.svg', 'runtime.svg', 'site.css']);
  for (const ref of ['05/1', '01/1', '09/1', 'hidden/1', '05/3', '05/01', '05']) {
    assert.throws(() => exportMap({ ...config, steps: [{ ...config.steps[0], frames: { list: '05/1', drawer: ref } }] }), /unique valid reference|missing or unavailable/);
  }
  assert.throws(() => exportMap({ ...config, assets: ['assets/metadata.svg'] }), /existing board asset paths/);
  assert.throws(() => exportMap(config, join(dir, '.export')), /outside the board files/);
  assert.equal(readFileSync(written, 'utf8'), original);
  assert.equal(readFileSync(join(dir, 'board.json'), 'utf8'), source);
  assert.match(exportMap(config), /2 mapped rounds/);
  assert.equal(readFileSync(written, 'utf8'), original);
});

test('one command reserves a new flow and keeps named transitions after reordering', async (t) => {
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '' } });
  t.after(w.close);
  const dir = join(w.pricing, '..', 'journey');
  const map = join(w.root, 'steps.json');
  const failure = { id: 'failure', name: 'Failure', actions: [{ name: 'Retry', step: 'send' }, { name: 'Cancel', step: 'draft' }], frames: { list: 'fx' } };
  const send = { id: 'send', name: 'Send', actions: [{ name: 'Failed', step: 'failure' }, { name: 'Sent', step: 'sent' }], frames: { list: 'run' } };
  const draft = { id: 'draft', name: 'Draft', actions: [{ name: 'Send', step: 'send' }], frames: { list: 'draft' } };
  const sent = { id: 'sent', name: 'Sent', actions: [], frames: { list: 'done' } };
  const save = (steps) => writeFileSync(map, JSON.stringify({ steps, directions: directions.slice(0, 1) }));
  save([draft, send, failure, sent]);
  const result = w.cli('start', dir, '--title', 'Journey', '--brief', 'Send and retry', '--flow', map, '--view', 'desktop', '--no-brand');
  const initial = JSON.parse(result.trim().split('\n').at(-1));
  assert.equal(initial.link, `${w.hub}/b/journey/#~draft`);
  assert.deepEqual(initial.missing, ['draft', 'run', 'fx', 'done']);
  assert.equal((await w.read(dir)).options.length, 0);
  for (const id of ['fx', 'draft', 'done']) {
    writeFileSync(join(dir, `${id}.html`), `<main>${id}</main>`);
    w.cli('add', dir, id, '--name', id, '--axis', 'Layout', '--src', `${id}.html`);
  }
  w.cli('route', dir, 'list');
  save([failure, sent, send, draft]);
  w.cli('flow', dir, map);
  const route = JSON.parse(w.cli('route', dir));
  assert.deepEqual(route.map(({ ref }) => ref), ['fx/1', 'done/1', null, 'draft/1']);
  assert.deepEqual(route[0].actions, failure.actions);
  w.cli('handoff', dir, '--route', '--scope', 'Send and retry');
  const handoff = readFileSync(join(dir, 'handoff.md'), 'utf8');
  assert.match(handoff, /Retry → Send \(send\) · Unresolved/);
  assert.match(handoff, /Cancel → Draft \(draft\)/);
  assert.match(handoff, /Sent → Sent \(sent\)/);
  save([{ ...failure, actions: [{ name: 'Retry', step: 'missing' }] }, sent, send, draft]);
  assert.throws(() => w.cli('flow', dir, map), /existing step/);
});

test('a selected open frame is independent of 21 picks and cannot be overwritten by a stale response', async (t) => {
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '' } });
  t.after(w.close);
  const dir = w.nav;
  const data = await w.read(dir);
  const kept = Array.from({ length: 21 }, (_, i) => ({ id: `k${i}`, name: 'Other', axis: 'Other', rounds: [{ src: '09.html', status: 'kept' }] }));
  data.options.push(...kept);
  w.save(dir, data);
  const path = join(w.root, 'order.json');
  writeFileSync(path, JSON.stringify({ directions, steps: [{ ...home, frames: { list: '01', drawer: '05', page: '09' } }] }));
  assert.equal(JSON.parse(w.cli('flow', dir, path)).frames, 3);
  const before = readFileSync(join(dir, 'board.json'), 'utf8');
  assert.throws(() => w.cli('locate', dir, 'Home'), /Which frame/);
  assert.equal(JSON.parse(w.cli('locate', dir, 'Home', '--direction', 'Drawer')).ref, '05/2');
  assert.equal(JSON.parse(w.cli('locate', dir, `${w.hub}/b/navigation/#05/1`)).src, '05.html');
  assert.throws(() => w.cli('locate', dir, `${w.hub}/b/wheel/#05/2`), /different board/);
  assert.equal(readFileSync(join(dir, 'board.json'), 'utf8'), before);
  const ask = (input) => fetch(`${w.hub}/b/navigation/api/iterate`, {
    method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify({ op: 'start', ...input }),
  });
  const caps = await fetch(`${w.hub}/b/navigation/api/iterate`);
  assert.equal(caps.headers.get('x-mach-selection'), '1');
  const target = '05/2';
  assert.equal((await ask({ refs: [target] })).status, 409);
  assert.equal((await ask({ refs: [target, '01/1'], target })).status, 409);
  assert.equal((await ask({ refs: [target], target, note: 'Just this heading' })).status, 200);
  assert.match(w.cli('wait', dir, '--now'), /Revise only 05\/2/);
  assert.throws(() => w.cli('round', dir, '01', '--from', '01/1', '--src', 'tall.html'), /only for 05\/2/);
  w.cli('round', dir, '05', '--from', target, '--src', 'tall.html');
  assert.throws(() => w.cli('round', dir, '05', '--from', target, '--src', '09.html'), /no longer current/);
  const saved = await w.read(dir);
  assert.equal(saved.options[1].rounds[2].asked, 'Just this heading');
  assert.equal(saved.options[1].rounds[2].status, 'open');
  assert.equal(saved.options[1].rounds[1].src, '05-r2.html');
  assert.deepEqual(saved.options.slice(3), kept);
  assert.deepEqual(canvasView(saved, { reveal: target }).rows[1].rounds.filter((r) => r.shown).map((r) => r.n), [2, 3]);
});

test('a field request guards every writer and refuses a reply after another request takes over', async (t) => {
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '' } });
  t.after(w.close);
  const dir = w.nav;
  writeFileSync(join(dir, '05-r2.html'), '<p data-part="hero" data-field="title">Before</p>');
  const post = (path, input) => fetch(`${w.hub}/b/navigation/api/${path}`, {
    method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  const target = '05/2';
  const field = 'hero.title';
  const start = () => post('iterate', { op: 'start', refs: [target], target, field });
  const first = await (await start()).json();
  w.cli('wait', dir, '--now');
  const blocked = await post('edit', { op: 'round', id: '05', from: target, src: 'tall.html' });
  assert.equal(blocked.status, 400);
  assert.match(await blocked.text(), /Edit only hero.title/);
  assert.throws(() => w.cli('add', dir, 'new', '--name', 'New', '--axis', 'New', '--src', 'tall.html'), /Edit only hero.title/);
  await post('iterate', { op: 'cancel' });
  assert.throws(() => w.cli('field', dir, target, field, 'Late', '--request', String(first.at)), /cancelled/);
  const second = await (await start()).json();
  assert.match(w.cli('wait', dir, '--now'), new RegExp(`--request ${second.at}`));
  assert.throws(() => w.cli('field', dir, target, field, 'Late', '--request', String(first.at)), /no longer active/);
  assert.throws(() => w.cli('field', dir, target, 'hero.other', 'Wrong', '--request', String(second.at)), /only for 05\/2 hero.title/);
  const save = (value) => w.run('field', dir, target, field, value, '--request', String(second.at));
  const results = await Promise.allSettled([save('One'), save('Two')]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.match(results.find((r) => r.status === 'rejected').reason.stderr, /no longer current/);
  assert.equal((await w.read(dir)).options[1].rounds.length, 3);
});

test('the tally follows the step, direction or exact pinned revisions without changing other picks', () => {
  const b = { options: [] };
  edits.flow(b, { flow });
  for (const id of cellsOf(flow).keys()) edits.add(b, input(id), yes);
  edits.pick(b, { id: 'pay-page', round: 1, status: 'kept' });
  edits.pick(b, { id: 'pay-list', round: 1, status: 'cut' });
  const counts = (view) => canvasView(b, view).counts;
  assert.deepEqual(counts(), { open: 4, kept: 1, cut: 1 });
  assert.deepEqual(counts({ mode: 'compare', step: 'home' }), { open: 3, kept: 0, cut: 0 });
  assert.deepEqual(counts({ mode: 'compare', step: 'pay' }), { open: 1, kept: 1, cut: 1 });
  assert.deepEqual(counts({ mode: 'dir:page' }), { open: 1, kept: 1, cut: 0 });
  const pins = new Map([['home-drawer', 1], ['pay-page', 1]]);
  assert.equal(edits.round(b, { id: 'pay-page', from: 'pay-page/1', src: 'next.html' }, yes), null);
  assert.deepEqual(counts({ mode: 'chosen', pins }), { open: 1, kept: 1, cut: 0 });
  assert.deepEqual(counts({ mode: 'dir:page' }), { open: 2, kept: 0, cut: 0 });
});

test('try two more, add a step and pin a mixed route without archiving any alternative', () => {
  const b = { options: [] };
  edits.flow(b, { flow: structuredClone(flow) });
  for (const id of cellsOf(flow).keys()) edits.add(b, { ...input(id), group: 'same' }, yes);
  const initial = structuredClone(b.options);
  const extra = [{ id: 'modal', name: 'Modal', frame: 'a' }, { id: 'panel', name: 'Panel', frame: 'b' }];
  assert.equal(edits.flow(b, { beside: 'home-drawer', flow: extra }), null);
  assert.deepEqual([...cellsOf(b.flow).keys()].slice(0, 5), ['home-list', 'home-drawer', 'a', 'b', 'home-page']);
  for (const id of ['a', 'b']) edits.add(b, { ...input(id), from: 'home-drawer/1' }, yes);
  assert.equal(edits.route(b, { direction: 'drawer', exceptions: { pay: 'page' } }), null);
  assert.deepEqual(routeOf(b).map((r) => r.ref), ['home-drawer/1', 'pay-page/1']);
  assert.deepEqual(b.options.slice(0, 6), initial);
  assert.equal(edits.flow(b, { after: 'pay', flow: step('confirm', 'Confirmation') }), null);
  assert.deepEqual(routeOf(b).map((r) => r.next), ['pay', 'confirm', null]);
  assert.equal(routeOf(b)[2].ref, null);
  assert.match(edits.route(b, { direction: 'drawer', exceptions: { typo: 'page' } }), /exception/);
  assert.equal(edits.round(b, { id: 'pay-page', from: 'pay-page/1', src: 'next.html' }, yes), null);
  assert.equal(routeOf(b)[1].ref, 'pay-page/1');
  const pinned = canvasView(b, { pins: new Map([['pay-page', 1]]) }).rows.find((r) => r.option.id === 'pay-page');
  assert.deepEqual(pinned.rounds.filter((r) => r.shown).map((r) => r.n), [1]);
  assert.equal(pinned.early, 0);
  assert.equal(edits.choose(b, { ref: 'home-list/1' }), null);
  assert.equal(b.options[1].rounds[0].archived, undefined);
  assert.equal(preview(b).route, undefined);
});

test('text instances apply state last, scope revisions, undo and leave an interrupted batch intact', async (t) => {
  const w = await makeWorld({ env: { CODEX_THREAD_ID: '' } });
  t.after(w.close);
  const dir = w.pricing;
  const put = (name, text) => {
    const path = join(dir, name);
    writeFileSync(path, typeof text === 'string' ? text : JSON.stringify(text));
    return path;
  };
  const states = ['Available', 'Reserved'];
  const steps = states.map((state, i) => ({ id: 'seat' + i, name: 'Seat', state, frames: { drawer: `seat${i}-drawer`, page: `seat${i}-page` } }));
  const frames = steps.flatMap((s) => Object.values(s.frames));
  const layout = put('layout.json', { presentation: 'comparison', steps, directions: directions.slice(1) });
  const overview = JSON.parse(w.cli('flow', dir, layout));
  assert.equal(overview.link, `${w.hub}/b/pricing/`);
  assert.deepEqual(overview.missing, frames);
  const template = 'event.html';
  const node = '<p data-part="show" data-field="time">7 pm</p>';
  put(template, `<!--${node}--><script>const demo = '${node}'</script>${node}<button data-part="show" data-field="action">Reserve</button>`);
  const recipe = put('recipe.json', { template, frames, directions: { drawer: { 'show.time': '6:30 pm', 'show.action': 'Book' } },
    states: { Reserved: { 'show.action': 'Release' } } });
  const get = (ref) => JSON.parse(w.cli('fields', dir, ref)).fields;
  const a = 'seat0-drawer', r = 'seat1-drawer';
  w.cli('compose', dir, recipe);
  assert.equal(preview(await w.read(dir)).flow.presentation, 'comparison');
  assert.deepEqual(get(a + '/1'), { 'show.time': '6:30 pm', 'show.action': 'Book' });
  assert.deepEqual(get(r + '/1'), { 'show.time': '6:30 pm', 'show.action': 'Release' });
  put(template, 'This later template must not change the old versions.');
  w.cli('field', dir, r + '/1', 'show.time', '6:45 pm');
  assert.equal(JSON.parse(w.cli('locate', dir, '#~seat1/drawer')).ref, r + '/2');
  assert.equal(JSON.parse(w.cli('locate', dir, '#' + r + '/1')).ref, r + '/1');
  assert.equal(get(r + '/2')['show.time'], '6:45 pm');
  assert.equal(get(a + '/1')['show.time'], '6:30 pm');
  w.cli('undo', dir, r + '/2');
  assert.deepEqual(get(r + '/3'), get(r + '/1'));
  const before = await w.read(dir);
  assert.throws(() => w.cli('field', dir, a + '/1', 'show.time', '7', '--refs', r + '/1'), /no longer current/);
  assert.throws(() => w.cli('field', dir, a + '/1', 'show.time', '7', '--refs', 'seat1-page/1'), /same direction/);
  assert.deepEqual(await w.read(dir), before);
  const value = '<b>Doors & music</b>';
  w.cli('field', dir, a + '/1', 'show.time', value, '--refs', r + '/3');
  assert.equal(get(r + '/4')['show.time'], value);
  assert.equal(get(a + '/2')['show.time'], value);
  assert.match(readFileSync(join(dir, a + '-r2.html'), 'utf8'), /&lt;b&gt;Doors &amp; music&lt;\/b&gt;/);
  put(r + '-r5.html', 'existing draft');
  assert.throws(() => w.cli('field', dir, a + '/2', 'show.time', '8', '--refs', r + '/4'), /EEXIST/);
  assert.equal(existsSync(join(dir, a + '-r3.html')), false);
  assert.equal(readFileSync(join(dir, r + '-r5.html'), 'utf8'), 'existing draft');
  assert.equal(JSON.stringify(preview(await w.read(dir))).includes('event.html'), false);
  assert.match(w.cli('route', dir, 'drawer', '--except', 'seat1=page'), /seat1-page\/1/);
  w.cli('handoff', dir, '--route', '--scope', 'Seat flow');
  const handoff = readFileSync(join(dir, 'handoff.md'), 'utf8');
  assert.match(handoff, /seat0-drawer\/2/);
  assert.match(handoff, /seat1-page\/1/);
  assert.doesNotMatch(handoff, /seat1-drawer/);
});
