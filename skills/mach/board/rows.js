// The rows on the canvas: one per option, holding a panel per round with its
// frames. This module owns a row's markup and the words and states on it.
import { el, here, url } from './dom.js';
import { cellsOf, inView, orderedIds } from './shape.mjs';

// `frames` makes the box that shows the round's page.
const buildFrame = (o, { key, size, dims, src }, i, frames) => {
  const real = key !== size;
  const label = `${o.id} ${o.name}, ${size}, round ${i + 1}${real ? ', built page' : ''}`;
  const name = el('figcaption', {}, [
    el('b', { text: `${size.charAt(0).toUpperCase()}${size.slice(1)}${real ? ' · Built' : ''}` }),
    el('strong', { class: 'hint', text: 'Active' }),
    el('span', { class: 'hint', text: 'Esc to leave' }),
  ]);
  return el(
    'figure',
    {
      class: 'frame',
      'data-size': key,
      'data-src': src,
      'data-dims': dims.join('x'),
      'data-round': i + 1,
      'oai-annotatable': label,
      'oai-annotation-metadata': JSON.stringify({ option: o.id, round: i + 1, size, src }),
    },
    [name, frames.make({ file: src, size: dims, label })],
  );
};

// Each size of a round, with the real page beside the mock once it is built.
const viewsOf = (round, sizes) => Object.entries(sizes).flatMap(([size, dims]) => [
  { key: size, size, dims, src: round.src },
  ...(round.built?.url ? [{ key: `${size}-built`, size, dims, src: round.built.url }] : []),
]);

// A round is one panel: its label and buttons, what changed, and its frames.
// `fill` puts the words and states on it.
const buildRound = (o, round, i) => {
  const act = (cls, name, text) => el('button', { class: cls, type: 'button', 'data-act': name, text });
  const talk = act('talk', 'talk');
  talk.setAttribute('aria-pressed', 'false');
  // Shown once the page has loaded and lists values to change.
  const tune = act('tune', 'tune', 'Tune');
  tune.hidden = true;
  tune.title = 'Change how this round moves';
  tune.setAttribute('aria-pressed', 'false');
  const page = el('a', { class: 'open', href: url(round.src), target: '_blank', rel: 'noopener', 'aria-label': `Open round ${i + 1} alone in a new tab`, title: 'Open this round alone in a new tab', text: 'Open page' });
  // Drawn, because phones turn the ↗ character into an emoji.
  page.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8"/></svg>');
  // A revision sits in the place of the round it replaced, so name that round too.
  const was = round.slot && round.slot !== i + 1 ? round.slot : null;
  return el('article', { class: 'round', 'data-round': i + 1, 'data-src': round.src, 'data-from': round.from, 'aria-label': `${o.id} ${o.name}, round ${i + 1}${was ? `, revises round ${was}` : ''}` }, [
    el('header', { class: 'head' }, [
      el('strong', {}, ['Round ', ...(was ? [el('span', { class: 'was', text: `${was} → ` })] : []), String(i + 1)]),
      el('span', { class: 'done', text: 'Built' }),
      page,
      el('a', { class: 'link', 'data-act': 'link', title: 'Copy a link to this round on the board', text: 'Copy link' }),
      talk,
      tune,
      el('div', { class: 'seg' }, [act('keep', 'kept'), act('cut', 'cut', 'Cut')]),
      act('back', 'open', 'Restore'),
    ]),
    el('p', { class: 'why' }),
    el('div', { class: 'frames' }),
  ]);
};

// Some boards include the frame number in the saved name.
const frameLabel = (id, name) => name.startsWith(`${id} · `) ? name.slice(id.length + 3) : name;

const buildRow = (o) =>
  el('section', { class: 'row', 'data-id': o.id, 'data-name': o.name, 'aria-label': `${o.id} ${frameLabel(o.id, o.name)}` }, [
    el('header', { class: 'opt' }, [
      el('span', { class: 'id' }),
      el('h2'),
      el('button', { class: 'more', type: 'button', 'data-act': 'fold' }),
      el('a', { class: 'link', 'data-act': 'row-link', title: 'Copy a link to this row on the board', text: 'Copy link' }),
      el('p', { class: 'axis' }),
    ]),
    el('p', { class: 'holds' }),
    el('div', { class: 'rounds' }),
  ]);

export const rowOf = (world, id) => world.querySelector(`:scope > [data-id="${CSS.escape(id)}"]:not([data-coming])`);

export const panelOf = (world, id, round) => rowOf(world, id)?.querySelector(`.round[data-round="${round}"]`);

// Selection changes leave the other rounds and their previews alone.
export const selectPanel = (world, id, round, talking) => {
  const previous = world.querySelector('.round.sel');
  const next = id && panelOf(world, id, round);
  if (previous && previous !== next) {
    previous.classList.remove('sel');
    previous.querySelector('.talk').setAttribute('aria-pressed', 'false');
  }
  if (next) {
    next.classList.add('sel');
    next.querySelector('.talk').setAttribute('aria-pressed', String(talking));
  }
};

// Which option and round a click or tap inside a row belongs to.
export const whereIs = (node) => ({ id: node.closest('.row').dataset.id, round: Number(node.closest('.round')?.dataset.round) });

const put = (node, text) => {
  node.textContent = text;
  node.hidden = text === '';
  node.title = text;
};

// A link to a row or round. The spot rides in the query as well as the hash,
// because a sign-in on a shared host keeps the query and loses the hash.
const spot = (reviewOrigin, at) => `${reviewOrigin ?? ''}${here}?at=${at}#${at}`;

// An option with one round on the canvas is a tile: its name, its idea and its
// buttons share one header. The System row keeps a row of its own.
const tileOf = ({ option: o, shown, rounds }) => {
  const on = rounds.filter((r) => r.shown);
  return shown && on.length === 1 && o.kind !== 'system' ? viewsOf(on[0].round, on[0].sizes) : null;
};

const elapsed = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// Where an option stands: a first pass, or done and how long it took in all.
export const stateOf = (o, spent) => {
  if (o.rounds.at(-1).draft) return el('b', { class: 'early', text: 'First pass, not finished yet' });
  if (spent < 1000) return null;
  const count = o.rounds.length;
  return el('span', { class: 'spent', title: 'Time spent making this option, all rounds together', text: `${elapsed(spent)} total${count > 1 ? `, ${count} rounds` : ''}` });
};

// The state starts the line under the name. On a tile, what a revision changed
// covers the idea, so the state starts that line instead.
const lead = (row, item, state) => {
  if (!state) return;
  const on = item.rounds.find((r) => r.shown);
  const revised = tileOf(item) && on.round.from && on.round.note;
  const line = revised ? row.querySelector(`.round[data-round="${on.n}"] .why`) : row.querySelector('.opt .axis');
  line.hidden = false;
  if (line.textContent) line.prepend(state, ' · ');
  else line.prepend(state);
};

const fill = (row, item, reviewOrigin) => {
  const { option: o, shown, early, unfolded, spent, rounds } = item;
  row.hidden = !shown;
  row.toggleAttribute('data-walkthrough-step', Boolean(item.walkthrough));
  row.classList.toggle('solo', Boolean(tileOf(item)));
  row.dataset.kind = o.kind ?? '';
  row.querySelector('.opt .id').textContent = o.id;
  row.querySelector('.opt h2').textContent = item.cell?.name ?? frameLabel(o.id, o.name);
  const axis = o.axis === item.cell?.label ? '' : o.axis;
  put(row.querySelector('.opt .axis'), [axis, o.note].filter(Boolean).join(' '));
  put(row.querySelector('.holds'), o.holds?.length ? `Must stay: ${o.holds.join(' · ')}` : '');
  const more = row.querySelector('.more');
  more.hidden = early === 0;
  more.textContent = unfolded ? 'Hide earlier' : `+${early} earlier`;
  more.setAttribute('aria-expanded', String(unfolded));
  row.querySelector('.opt .link').href = spot(reviewOrigin, encodeURIComponent(o.id));
  for (const { round, n, status, shown: on } of rounds) {
    if (!on) continue;
    const panel = row.querySelector(`.round[data-round="${n}"]`);
    const quotes = round.said ?? [];
    panel.dataset.status = status;
    panel.querySelector('.done').hidden = !round.built || status !== 'kept';
    panel.querySelector('.link').href = spot(reviewOrigin, `${encodeURIComponent(o.id)}/${n}`);
    const talk = panel.querySelector('.talk');
    talk.textContent = quotes.length ? `Comment ${quotes.length}` : 'Comment';
    talk.title = quotes.map((words) => `“${words}”`).join('\n');
    const keep = panel.querySelector('.keep');
    keep.textContent = status === 'kept' ? '✓ Kept' : 'Keep';
    keep.setAttribute('aria-pressed', String(status === 'kept'));
    put(panel.querySelector('.why'), round.note ?? '');
  }
  lead(row, item, stateOf(o, spent));
};

// Leave unchanged panels mounted so appending a round keeps the reviewer's
// scroll, focus and input in the previous round.
const syncRounds = (row, { option: o, rounds }, frames) => {
  const panels = row.querySelector('.rounds');
  const visible = new Map(rounds.filter((r) => r.shown).map((r) => [r.n, r]));
  for (const panel of [...panels.children]) {
    const item = visible.get(Number(panel.dataset.round));
    if (item?.round.src !== panel.dataset.src) panel.remove();
  }
  let at = 0;
  for (const { round, n, sizes } of visible.values()) {
    let panel = panels.children[at];
    if (Number(panel?.dataset.round) !== n) {
      panel = buildRound(o, round, n - 1);
      panels.insertBefore(panel, panels.children[at] ?? null);
    }
    at++;
    // Keep and tablet can insert a viewport between two existing frames.
    const strip = panel.querySelector('.frames');
    const views = viewsOf(round, sizes);
    for (const frame of [...strip.children]) {
      const view = views.find(({ key }) => key === frame.dataset.size);
      if (view?.dims.join('x') !== frame.dataset.dims || view.src !== frame.dataset.src) frame.remove();
    }
    views.forEach((view, j) => {
      const next = strip.children[j];
      if (next?.dataset.size !== view.key) strip.insertBefore(buildFrame(o, view, n - 1, frames), next ?? null);
    });
    while (strip.childElementCount > views.length) strip.lastElementChild.remove();
  }
};

// Left, top, width and height of each block in a skeleton, in percent of the page.
const wideSketch = [[5, 5, 11, 3], [73, 5, 6, 3], [81, 5, 6, 3], [89, 5, 6, 3], [5, 27, 40, 9], [5, 39, 29, 9], [5, 55, 36, 2.6], [5, 60, 32, 2.6], [5, 70, 15, 7.5], [54, 18, 41, 70]];
const tallSketch = [[6, 4, 26, 2.4], [84, 4, 10, 2.4], [6, 12, 88, 38], [6, 55, 78, 5], [6, 62, 52, 5], [6, 71, 88, 1.8], [6, 75, 80, 1.8], [6, 84, 88, 7]];

const buildComing = ({ id, name, axis }, sizes) =>
  el('section', { class: 'row solo', 'data-id': id, 'data-coming': '' }, [
    el('header', { class: 'opt' }, [
      el('span', { class: 'id', text: id }),
      el('h2', { text: frameLabel(id, name) }),
      el('p', { class: 'axis', text: axis, title: axis }),
    ]),
    el('p', { class: 'doing' }),
    el('div', { class: 'frames' }, Object.entries(sizes).map(([size, [w, h]]) =>
      el('div', { class: 'frame' }, [
        el('figcaption', {}, [el('b', { text: `${size.charAt(0).toUpperCase()}${size.slice(1)}` })]),
        el('div', { class: 'view', style: `width: ${w}px; height: ${h}px` }, [
          el('div', { class: 'sketch', 'aria-hidden': 'true' }, (w > h ? wideSketch : tallSketch).map(([x, y, bw, bh], i) =>
            el('i', { style: `left: ${x}%; top: ${y}%; width: ${bw}%; height: ${bh}%; --at: ${i}` }))),
        ]),
      ]))),
  ]);

const isComing = (row) => 'coming' in row.dataset;

// A skeleton holds the place of each option still to come. Call after drawRows, and
// again each second while one is being made.
export const drawComing = (world, coming, { at, sizes }) => {
  const old = new Map([...world.children].filter(isComing).map((row) => [row.dataset.id, row]));
  for (const item of coming) {
    let row = old.get(item.id);
    if (!row) {
      row = buildComing(item, sizes);
      world.append(row);
    }
    old.delete(item.id);
    row.dataset.coming = item.state;
    const words = { now: `Building ${elapsed(Date.now() - at)}`, next: 'Up next', stopped: 'Not finished', reserved: 'Reserved' }[item.state];
    const doing = row.querySelector('.doing');
    if (doing.textContent !== words) doing.textContent = words;
    row.setAttribute('aria-busy', String(item.state === 'now'));
    row.setAttribute('aria-label', `${item.id} ${item.name}, ${{ now: 'being built', next: 'up next', stopped: 'not finished', reserved: 'reserved' }[item.state]}`);
  }
  for (const [id, row] of old) {
    // A finished option keeps the sketch behind its page until the page has loaded.
    const views = [...(rowOf(world, id)?.querySelectorAll('.view') ?? [])];
    const sketches = [...row.querySelectorAll('.sketch')];
    row.remove();
    if (views.length === sketches.length) views.forEach((view, i) => 'page' in view.dataset || view.prepend(sketches[i]));
  }
};

// How many tiles the board has and how wide the widest one is, in page pixels.
const measure = (world, view, coming, sizes) => {
  const tiles = [...view.rows.map(tileOf).filter(Boolean).map((views) => views.map(({ dims }) => dims[0])), ...coming.map(() => Object.values(sizes).map(([w]) => w))];
  const sum = (widths) => widths.reduce((all, w) => all + w, 0);
  const widest = tiles.reduce((most, widths) => (sum(widths) > sum(most) ? widths : most), []);
  const wide = sum(widest);
  world.style.setProperty('--tile', `calc(${wide}px + ${Math.max(0, widest.length - 1) * 10.4} * var(--u, 1px))`);
  return { count: tiles.length, wide };
};

export const drawRows = (world, view, reviewOrigin, frames, { coming = [], sizes = {} } = {}) => {
  const old = new Map([...world.children].filter((row) => row.dataset.id && !isComing(row)).map((row) => [row.dataset.id, row]));
  for (const item of view.rows) {
    const o = item.option;
    let row = old.get(o.id);
    if (row?.dataset.name !== o.name) {
      const fresh = buildRow(o);
      if (row) row.replaceWith(fresh);
      else world.append(fresh);
      row = fresh;
    }
    old.delete(o.id);
    syncRounds(row, item, frames);
    fill(row, item, reviewOrigin);
  }
  for (const stale of old.values()) stale.remove();
  return measure(world, view, coming, sizes);
};

// Count declared screens so filtering doesn't turn a walkthrough lane into a
// single-step alternative.
const stepAlternatives = (flow, visible) => {
  const counts = new Map();
  for (const step of flow.steps) {
    for (const direction of Object.keys(step.frames)) counts.set(direction, (counts.get(direction) ?? 0) + 1);
  }
  const steps = new Set(visible.filter((cell) => counts.get(cell.direction) > 1).map((cell) => cell.step));
  const alternatives = new Map();
  for (const cell of visible) {
    if (!steps.has(cell.step) || counts.get(cell.direction) !== 1) continue;
    if (!alternatives.has(cell.step)) alternatives.set(cell.step, []);
    alternatives.get(cell.step).push(cell);
  }
  return alternatives;
};

const overviewColumns = 4;

export const flowGrid = (flow, visible, leading = 0, walkthroughs = new Map(), overview = false) => {
  const alternatives = overview ? stepAlternatives(flow, visible) : new Map();
  const detached = new Set([...alternatives.values()].flat());
  const groups = [];
  for (const cell of visible) {
    if (detached.has(cell)) continue;
    const { section } = flow.steps[cell.row - 1];
    let group = groups.at(-1);
    const newSection = !group || group.section !== section;
    const wraps = overview && !newSection && group.screens.length === overviewColumns && group.screens.at(-1).step !== cell.step;
    if (newSection || wraps) {
      group = { section, newSection, screens: [], lanes: new Map() };
      groups.push(group);
    }
    if (group.screens.at(-1)?.step !== cell.step) group.screens.push(cell);
    if (!group.lanes.has(cell.direction)) group.lanes.set(cell.direction, []);
    group.lanes.get(cell.direction).push({ id: cell.id, col: group.screens.length + 1 });
  }
  if (!groups.length || (!walkthroughs.size && groups.length === 1 && groups[0].screens.length === 1)) return null;
  const slots = new Map();
  const headings = [];
  const sections = [];
  let columns = 0;
  let row = leading;
  for (const { section, newSection, screens, lanes } of groups) {
    columns = Math.max(columns, screens.length);
    const multiple = lanes.size > 1;
    const header = { section: newSection ? section : undefined, screens, multiple, row: ++row, continuation: !newSection, nested: Boolean(section) };
    headings.push(header);
    for (const dir of flow.directions) {
      const lane = lanes.get(dir.id);
      if (!lane) continue;
      header.first ??= lane[0].id;
      const hideLabel = overview && lanes.size === 1 && (section === dir.name || flow.directions.length === 1);
      const label = lane.length === 1 ? frameLabel(lane[0].id, dir.name) : dir.name;
      headings.push({ first: lane[0].id, label, hideLabel, direction: dir.id, row: ++row });
      for (const { id, col } of lane) slots.set(id, { col, row, multiple });
    }
    if (overview && newSection) sections.push({ row: header.row, first: header.first, columns: 0 });
    if (overview) {
      const band = sections.at(-1);
      band.end = row;
      band.columns = Math.max(band.columns, screens.length);
    }
  }
  for (const options of alternatives.values()) {
    const section = `${options[0].stepLabel} alternatives`;
    const width = Math.min(overviewColumns, options.length);
    const band = { row: row + 1, first: options[0].id, columns: width };
    columns = Math.max(columns, width);
    for (let start = 0; start < options.length; start += overviewColumns) {
      const screens = options.slice(start, start + overviewColumns);
      const continuation = start > 0;
      headings.push({
        section: continuation ? undefined : section, screens, first: screens[0].id,
        row: ++row, alternatives: true, continuation, nested: true,
      });
      row++;
      screens.forEach((cell, index) => slots.set(cell.id, { col: index + 2, row }));
    }
    sections.push({ ...band, end: row });
  }
  return { slots, headings, sections, columns, last: row };
};

const drawHeading = ({ section, screens, multiple, label, hideLabel, row, alternatives, continuation, nested }, walkthrough) => {
  const style = 'grid-row: ' + row;
  if (!screens) {
    if (!walkthrough) return hideLabel ? null : el('p', { 'data-flow-heading': 'direction', style, text: label });
    const status = walkthrough.status ?? 'open';
    const button = (act, name, text) => el('button', {
      type: 'button', class: act, 'data-act': name, 'aria-pressed': String(status === name),
      'aria-label': `${text} ${label} walkthrough`, text,
    });
    return el('div', { 'data-flow-heading': 'direction', 'data-walkthrough': walkthrough.id, 'data-status': status, style }, [
      ...(hideLabel ? [] : [el('span', { text: label })]),
      el('div', { class: 'seg' }, [button('keep', 'kept', status === 'kept' ? '✓ Kept' : 'Keep'), button('cut', 'cut', 'Cut')]),
    ]);
  }
  return el('div', { 'data-flow-heading': 'screens', 'data-continuation': continuation ? '' : null, style }, [
    ...(section ? [el('h2', { class: 'flow-section' }, [el('span', { text: section })])] : []),
    ...screens.map((cell, i) => el(nested ? 'h3' : 'h2', { class: 'flow-screen', style: 'grid-column: ' + (i + 2) }, [
      ...(multiple ? [] : [el('span', { class: 'id', text: cell.id })]),
      el('span', { text: alternatives ? frameLabel(cell.id, cell.label) : cell.stepLabel }),
    ])),
  ]);
};

const drawSectionBounds = ({ row, end, columns }) => el('div', {
  'data-flow-heading': 'bounds', 'aria-hidden': 'true',
  style: `grid-area: ${row} / 1 / ${end + 1} / ${columns + 2}`,
});

export const pinHeadings = (world, { k, x, y }) => {
  if (!world.hasAttribute('data-matrix')) return;
  const focused = world.querySelector(':scope > [data-focused-row]:not([hidden])');
  const pane = world.parentElement;
  const close = focused && focused.offsetWidth * k >= pane.clientWidth * 0.55
    && focused.offsetLeft * k + x < pane.clientWidth && (focused.offsetLeft + focused.offsetWidth) * k + x > 0
    && focused.offsetTop * k + y < pane.clientHeight && (focused.offsetTop + focused.offsetHeight) * k + y > 0;
  world.toggleAttribute('data-close-matrix', Boolean(close));
  const left = !close && x < 12 && x + world.offsetWidth * k > 0;
  world.toggleAttribute('data-pin-left', left);
  if (left) world.style.setProperty('--rail', (12 - x) / k + 'px');
  const bands = [...world.querySelectorAll(':scope > [data-flow-heading="screens"]')];
  const top = Math.max(0, -y / k);
  const next = bands.findIndex((band) => band.offsetTop > top);
  const active = close ? null : next === -1 ? bands.at(-1) : bands[next - 1];
  const prior = world.querySelector(':scope > [data-pinned]');
  if (prior && prior !== active) {
    prior.removeAttribute('data-pinned');
    prior.style.translate = '';
  }
  if (!active) return;
  const bottom = bands[next]?.offsetTop ?? world.querySelector('[data-flow-heading="concepts"]')?.offsetTop ?? world.offsetHeight;
  const shift = Math.max(0, Math.min(top, bottom - active.offsetHeight) - active.offsetTop);
  active.toggleAttribute('data-pinned', shift > 0);
  active.style.translate = shift ? `0 ${shift}px` : '';
};

const placeTileControls = (row, previewFirst) => {
  if (!previewFirst && !row.hasAttribute('data-preview-first')) return;
  const more = row.querySelector('.more');
  if (!more) return;
  row.toggleAttribute('data-preview-first', previewFirst);
  const header = row.querySelector('.opt');
  if (more.parentElement !== (previewFirst ? row : header)) {
    const focused = document.activeElement === more;
    if (previewFirst) row.append(more);
    else header.querySelector('h2').after(more);
    if (focused) more.focus({ preventScroll: true });
  }
  for (const round of row.querySelectorAll('.rounds > .round')) {
    const controls = round.querySelector('.head');
    if (previewFirst && controls !== round.lastElementChild) round.append(controls);
    if (!previewFirst && controls !== round.firstElementChild) round.prepend(controls);
  }
};

// Keep keyboard order in sync with the visible grid. New arrivals move into their
// own slots instead of remounting all the pages that came before them.
export const placeRows = (world, board, coming, projection, walkthroughs, showCut) => {
  const { mode, width } = projection;
  const focus = document.activeElement;
  const focusDirection = focus?.closest('[data-walkthrough]')?.dataset.walkthrough;
  const focusAct = focus?.dataset.act;
  for (const node of world.querySelectorAll(':scope > [data-flow-heading]')) node.remove();
  const nodes = new Map([...world.children].map((node) => [node.dataset.id, node]));
  const cells = cellsOf(board.flow);
  const overview = !mode;
  const mixed = overview && walkthroughs.size > 0;
  const concepts = new Set(mixed ? [...nodes].filter(([id, node]) => !cells.has(id) && node.dataset.kind !== 'system'
    && (isComing(node) || !node.hidden)).map(([id]) => id) : []);
  const comparison = board.flow?.presentation === 'comparison';
  const leading = !mode && board.options.some((o) => o.kind === 'system' && !o.hidden) ? 1 : 0;
  const compare = mode === 'compare';
  const sideBySide = compare || (overview && (comparison || board.flow?.steps.length === 1));
  const visible = [...cells.values()].filter((cell) => {
    const node = nodes.get(cell.id);
    if (!inView(cell, projection) || !node) return false;
    return isComing(node) ? showCut || walkthroughs.get(cell.direction)?.status !== 'cut' : !node.hidden;
  });
  const matrix = board.flow && !comparison && !compare && mode !== 'chosen' ? flowGrid(board.flow, visible, leading, walkthroughs, overview) : null;
  const lanes = compare ? visible.map((cell) => cell.direction) : board.flow?.directions.map((d) => d.id) ?? [];
  const narrow = !matrix && ((mode && !compare) || width < 320 * lanes.length);
  const cols = matrix?.columns ?? (mixed && !visible.length ? Math.max(1, Math.min(concepts.size, board.flow.steps.length, overviewColumns))
    : board.flow ? (narrow ? 1 : Math.max(1, lanes.length)) : 0);
  let position = leading;
  let extra = matrix?.last ?? leading + (visible.length ? board.flow.steps.length : 0);
  let firstConcept;
  let conceptHeader;
  let conceptCol = 0;
  world.toggleAttribute('data-flow', Boolean(cols));
  world.toggleAttribute('data-comparison', comparison);
  if (cols) world.style.setProperty('--cols', cols);
  const order = orderedIds(board, coming);
  const ids = matrix ? [
    ...order.slice(0, leading), ...matrix.slots.keys(),
    ...order.slice(leading).filter((id) => !matrix.slots.has(id)),
  ] : order;
  ids.forEach((id, i) => {
    const node = nodes.get(id);
    const cell = cells.get(id);
    if (!node) return;
    if (isComing(node)) node.hidden = !showCut && walkthroughs.get(cell?.direction)?.status === 'cut';
    if (!inView(cell, projection)) node.hidden = true;
    const col = compare && cell ? lanes.indexOf(cell.direction) + 1 : cell?.col;
    const slot = matrix?.slots.get(id);
    node.toggleAttribute('data-matrix-cell', Boolean(slot));
    node.toggleAttribute('data-multi-lane', Boolean(slot?.multiple));
    const tile = (cell && sideBySide) || (overview && (slot || concepts.has(id)));
    const previewFirst = tile && !world.hasAttribute('data-shared') && node.classList.contains('solo') && !node.querySelector('.early');
    placeTileControls(node, previewFirst);
    node.style.gridColumn = slot ? String(slot.col) : col ? String(narrow ? 1 : col) : matrix ? '1 / -1' : '';
    let row = '';
    if (cols && !node.hidden) {
      if (i < leading) row = 1;
      else if (concepts.has(id)) {
        if (!firstConcept) {
          firstConcept = node;
          conceptHeader = ++extra;
          extra++;
        }
        const wide = !node.classList.contains('solo');
        if (conceptCol >= cols || (wide && conceptCol > 0)) {
          extra++;
          conceptCol = 0;
        }
        node.style.gridColumn = wide ? '1 / -1' : String(conceptCol + (matrix ? 2 : 1));
        conceptCol = wide ? cols : conceptCol + 1;
        row = extra;
      } else if (narrow) row = ++position;
      else if (cell) row = compare ? 1 : slot?.row ?? cell.row + leading;
      else row = ++extra;
    }
    node.style.gridRow = row;
    if (cell) {
      node.dataset.step = cell.step;
      const label = frameLabel(id, cell.label);
      const name = `${id} · ${label} · ${cell.stepLabel}`;
      const heading = node.querySelector('.opt h2');
      heading.title = name;
      heading.setAttribute('aria-label', name);
      if (comparison || slot || narrow || compare) {
        const detail = comparison ? board.flow.steps[cell.row - 1].state ?? cell.stepLabel : cell.stepLabel;
        const title = slot && !slot.multiple ? `${id} · ${label}` : label;
        heading.replaceChildren(el('span', { text: title }), el('span', { class: 'step-title', text: detail }));
      } else heading.textContent = `${cell.stepLabel} · ${label}`;
      node.setAttribute('aria-label', name);
    }
    if (node !== world.children[i]) {
      if (world.moveBefore) world.moveBefore(node, world.children[i] ?? null);
      else world.insertBefore(node, world.children[i] ?? null);
    }
  });
  const labeled = new Set();
  for (const heading of matrix?.headings ?? []) {
    const group = walkthroughs.get(heading.direction);
    const controls = group && !labeled.has(group.id) ? group : null;
    if (controls) labeled.add(group.id);
    const node = drawHeading(heading, controls);
    if (node) world.insertBefore(node, nodes.get(heading.first));
  }
  for (const band of matrix?.sections ?? []) {
    world.insertBefore(drawSectionBounds(band), nodes.get(band.first));
  }
  if (firstConcept) {
    world.insertBefore(el('h2', {
      class: 'flow-section', 'data-flow-heading': 'concepts', style: 'grid-row: ' + conceptHeader, text: 'Original concepts',
    }), firstConcept);
    if (matrix) world.insertBefore(drawSectionBounds({ row: conceptHeader, end: extra, columns: cols }), firstConcept);
  }
  if (focusDirection && focusAct) world.querySelector(`[data-walkthrough="${CSS.escape(focusDirection)}"] [data-act="${CSS.escape(focusAct)}"]`)
    ?.focus({ preventScroll: true });
  world.toggleAttribute('data-matrix', Boolean(matrix));
  world.toggleAttribute('data-layout-overview', Boolean(matrix && overview));
  return cols;
};
