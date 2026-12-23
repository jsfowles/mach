// The rows on the canvas: one per option, holding a panel per round with its
// frames. This module owns a row's markup and the words and states on it.
import { el, here, url } from './dom.js';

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

const buildRow = (o) =>
  el('section', { class: 'row', 'data-id': o.id, 'data-name': o.name, 'aria-label': `${o.id} ${o.name}` }, [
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
const stateOf = (o, spent) => {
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
  line.prepend(state, ' · ');
};

const fill = (row, item, reviewOrigin) => {
  const { option: o, shown, early, unfolded, spent, rounds } = item;
  row.hidden = !shown;
  row.classList.toggle('solo', Boolean(tileOf(item)));
  row.dataset.kind = o.kind ?? '';
  row.querySelector('.opt .id').textContent = o.id;
  row.querySelector('.opt h2').textContent = o.name;
  put(row.querySelector('.opt .axis'), [o.axis, o.note].filter(Boolean).join(' '));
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
      el('h2', { text: name }),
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
    const words = { now: `Building ${elapsed(Date.now() - at)}`, next: 'Up next', stopped: 'Not finished' }[item.state];
    const doing = row.querySelector('.doing');
    if (doing.textContent !== words) doing.textContent = words;
    row.setAttribute('aria-busy', String(item.state === 'now'));
    row.setAttribute('aria-label', `${item.id} ${item.name}, ${{ now: 'being built', next: 'up next', stopped: 'not finished' }[item.state]}`);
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
  const old = new Map([...world.children].filter((row) => !isComing(row)).map((row) => [row.dataset.id, row]));
  const rows = view.rows.map((item) => {
    const o = item.option;
    let row = old.get(o.id);
    if (row?.dataset.name !== o.name) {
      const fresh = buildRow(o);
      if (row) row.replaceWith(fresh);
      else world.insertBefore(fresh, [...world.children].find(isComing) ?? null);
      row = fresh;
    }
    old.delete(o.id);
    syncRounds(row, item, frames);
    fill(row, item, reviewOrigin);
    return row;
  });
  for (const stale of old.values()) stale.remove();
  // Moving a frame reloads its page, so rows move only when their order changed.
  if (rows.some((row, i) => world.children[i] !== row)) world.prepend(...rows);
  return measure(world, view, coming, sizes);
};
