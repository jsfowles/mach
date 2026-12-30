import { addSettings, boardHref, drawThumb, facts, fetchBoards, isFresh, markSeen, rememberProject, seen, syncItems } from './boards.js';
import { createCamera } from './camera.js';
import { el, passKey } from './dom.js';
import { createFrames } from './frames.js';
import { drawComing, drawRows, panelOf, pinHeadings, placeRows, rowOf, selectPanel, whereIs } from './rows.js';
import { canvasView, cellsOf, comingOptions, flaw, latestRound, roundStatus, routeOf, sizesDefault, walkthroughsOf } from './shape.mjs';

const byId = (id) => document.getElementById(id);
const stage = byId('stage');
const pane = byId('pane');
const world = byId('world');
const frozen = document.documentElement.hasAttribute('data-frozen');
// The local hub speaks HTTP. Only the review tunnel uses HTTPS.
const shared = frozen || location.protocol === 'https:';
world.toggleAttribute('data-shared', shared);
let reviewOrigin = null;
const behind = byId('behind');
const reportButton = byId('report');
const bar = document.querySelector('.bar');
// The panels open under the bar, however many lines it takes.
new ResizeObserver(() => document.documentElement.style.setProperty('--bar', `${bar.offsetHeight}px`)).observe(bar);
const notice = byId('notice');
const toast = byId('toast');
const tally = byId('cut-toggle');
const fullButton = byId('full');
const empty = byId('empty');
let showIntro = !shared && !Object.keys(seen()).length;
const intro = byId('intro');
let introChoices = [];
const journey = byId('journey');
const mode = byId('mode');
const step = byId('step');
const level = byId('zoom-level');

let board = null;
let sel = null;
let target = null;
let side = null;
let showCut = false;
let linked = null;
const unfolded = new Map();
let full = localStorage.getItem('mock-board-full') === 'yes';
let offline = false;
let placed = false;
const comparing = () => board?.flow?.presentation === 'comparison';

// Follow the step at the reviewer's zoom, or fit it automatically. A step link is
// #~home, while #frame/2 still opens that immutable revision on the full board.
let navKey;
const drawJourney = () => {
  journey.hidden = !board.flow || comparing();
  if (journey.hidden) {
    navKey = undefined;
    mode.value = '';
    return;
  }
  const route = routeOf(board);
  const one = board.flow.steps.length === 1;
  const first = one ? new Set(Object.values(board.flow.steps[0].frames)) : null;
  const redundant = one && [...shown(), ...comingOptions(board)].every((o) => first.has(o.id));
  const key = JSON.stringify([board.flow, route.map((s) => s.ref), mode.value === 'chosen', redundant]);
  if (key === navKey) return;
  navKey = key;
  const previous = [step.value, mode.value];
  const item = (value, text) => el('option', { value, text });
  step.parentElement.hidden = one;
  mode.replaceChildren(item('', 'All frames'), ...(redundant ? [] : [item('compare', 'Compare')]),
    ...board.flow.directions.map((d) => item('dir:' + d.id, d.name)),
    ...(route.length ? [item('chosen', 'Chosen path')] : []));
  mode.value = previous[1];
  if (mode.selectedIndex < 0) mode.selectedIndex = 0;
  step.replaceChildren();
  let group;
  for (const [i, s] of board.flow.steps.entries()) {
    if (!s.section) group = null;
    else if (group?.label !== s.section) {
      group = el('optgroup', { label: s.section });
      step.append(group);
    }
    const name = [s.name, s.state, mode.value === 'chosen' && !route[i]?.ref ? 'Unresolved' : ''].filter(Boolean).join(' · ');
    (group ?? step).append(item(s.id, `${i + 1}. ${name}`));
  }
  step.value = previous[0];
  if (step.selectedIndex < 0) step.selectedIndex = 0;
};

const trackStep = (id) => {
  if (!board.flow || !id) return;
  const cell = cellsOf(board.flow).get(id);
  if (cell) step.value = cell.step;
};
const project = () => {
  const pins = mode.value === 'chosen' ? new Map() : null;
  if (pins) for (const { ref } of routeOf(board)) {
    if (!ref) continue;
    const [id, n] = ref.split('/');
    pins.set(id, Number(n));
  }
  return { pins, mode: mode.value, step: step.value, width: pane.clientWidth };
};

const stepRows = () => {
  const frames = new Set(Object.values(board.flow.steps.find((s) => s.id === step.value)?.frames ?? {}));
  return [...world.children].filter((node) => !node.hidden && frames.has(node.dataset.id));
};

const trackVisibleStep = () => {
  const bounds = pane.getBoundingClientRect();
  const x = (bounds.left + bounds.right) / 2;
  const y = (bounds.top + bounds.bottom) / 2;
  let nearest = null;
  let distance = Infinity;
  for (const row of world.querySelectorAll(':scope > [data-step]:not([hidden])')) {
    const rect = row.getBoundingClientRect();
    if (rect.top >= bounds.bottom || rect.bottom <= bounds.top || rect.left >= bounds.right || rect.right <= bounds.left) continue;
    const offset = Math.hypot(Math.max(rect.left - x, x - rect.right, 0), Math.max(rect.top - y, y - rect.bottom, 0));
    if (offset >= distance) continue;
    nearest = row.dataset.step;
    distance = offset;
  }
  if (!nearest || nearest === step.value) return;
  step.value = nearest;
  if (mode.value.startsWith('dir:')) {
    if (location.hash.startsWith('#~')) writeStepLink();
    drawSelection();
  }
};

const goStep = (initial = false, ref = null) => {
  frames.leave();
  const [key, round] = ref?.split('/') ?? [];
  sel = key ?? null;
  target = round ? Number(round) : null;
  linked = ref;
  side = null;
  drawJourney();
  draw();
  drawSide();
  if (comparing()) {
    whole = false;
    return fit();
  }
  const visible = stepRows();
  if (!visible.length) {
    if (empty.hidden) tell(mode.value === 'chosen' ? 'No pinned revision for this step.' : 'No frame in this view for this step.');
    return;
  }
  if (initial || cam.auto) {
    whole = false;
    fit();
    if (mode.value) return;
  }
  const bounds = visible.map((node) => node.getBoundingClientRect());
  const first = bounds[0];
  const height = Math.max(...bounds.map((b) => b.bottom)) - first.top;
  const paneBox = pane.getBoundingClientRect();
  const width = Math.max(...bounds.map((b) => b.right)) - Math.min(...bounds.map((b) => b.left));
  const left = width > paneBox.width ? first.left : Math.min(...bounds.map((b) => b.left));
  const w = width > paneBox.width ? first.width : width;
  cam.panBy(paneBox.left + Math.max(32, (paneBox.width - w) / 2) - left,
    paneBox.top + Math.max(36, (paneBox.height - height) / 2) - first.top, cam.auto);
};
const writeStepLink = () => {
  const suffix = mode.value === 'chosen' ? '/+' : mode.value.startsWith('dir:') ? '/' + mode.value.slice(4) : '';
  const hash = mode.value ? '#~' + step.value + suffix : '';
  history.replaceState(null, '', location.pathname + hash);
};
const navigate = () => {
  writeStepLink();
  goStep();
};
mode.addEventListener('change', navigate);
step.addEventListener('change', navigate);

const viewKey = () => `mock-board-view ${location.pathname} ${board.title}`;
const shown = () => board.options.filter((o) => !o.hidden);

const say = (text) => {
  notice.textContent = text;
  notice.hidden = text === '';
};

const option = (id) => shown().find((o) => o.id === id);
// Leave space for the open panel on a wide canvas.
const right = () => (side && pane.clientWidth > 600 ? 378 : 32);
let wasMoving = false;

const cam = createCamera({
  stage,
  pane,
  world,
  press: (from) => {
    if (from.closest('.head, .more, .opt .link, .frame a, .cut, .empty button')) return false;
    frames.leave(from);
    return true;
  },
  tap: (from) => {
    if (frames.tap(from)) return;
    select(null);
    goHome();
  },
  placed: (view) => {
    const { k } = view;
    const zoom = `${Math.round(k * 100)}%`;
    if (level.value !== zoom) level.value = zoom;
    if (!cam.moving && board && shown().length > 0) {
      if (cam.auto) sessionStorage.removeItem(viewKey());
      else sessionStorage.setItem(viewKey(), JSON.stringify({ ...cam.view, width: innerWidth, height: innerHeight, horizontal: world.hasAttribute('data-matrix') }));
      if (wasMoving && !cam.auto && world.hasAttribute('data-matrix')) trackVisibleStep();
    }
    wasMoving = cam.moving;
    frames.placed(cam.moving, cam.auto);
    pinHeadings(world, view);
  },
});

// A link ending in #05/2 opens the board on option 05, round 2.
const linkTo = (id, round) => `#${encodeURIComponent(id)}/${round}`;

const focus = (id, round) => {
  const o = option(id);
  if (!o?.rounds[round - 1]) return;
  trackStep(id);
  frames.leave();
  const expand = linked || !panelOf(world, id, round);
  sel = id;
  target = round;
  if (expand) draw(`${id}/${round}`);
  else drawSelection();
  drawSide();
  cam.focus(closeUp(id, round), right());
};

// A tile shares one header, so bring all of it.
const closeUp = (id, round) => {
  const row = rowOf(world, id);
  return row.classList.contains('solo') ? rowBox(row) : panelOf(world, id, round);
};

// A link ending in #05 opens the board on option 05's row.
const focusRow = (id) => {
  frames.leave();
  side = null;
  sel = target = null;
  linked = null;
  draw();
  drawSide();
  const row = rowOf(world, id);
  if (row && !row.hidden) cam.focus(rowBox(row), right());
};

// Every row stretches to the widest one, so fit what this row shows: from its
// name down through its rounds, as wide as those rounds reach.
const rowBox = (row) => ({
  getBoundingClientRect: () => {
    const rounds = [...row.querySelectorAll('.rounds > .round')].map((r) => r.getBoundingClientRect()).filter((r) => r.width);
    const label = row.querySelector('.opt').getBoundingClientRect();
    const head = label.width ? label : row.getBoundingClientRect();
    if (!rounds.length) return head;
    const top = row.matches('[data-matrix-cell][data-focused-row]') ? Math.min(head.top, row.querySelector('.opt h2').getBoundingClientRect().top) : head.top;
    const left = Math.min(...rounds.map((r) => r.left));
    const right = Math.max(...rounds.map((r) => r.right));
    const bottom = Math.max(...rounds.map((r) => r.bottom));
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  },
});

// The hash names the spot. A link that lost its hash on the way, through a
// sign-in, still has it in ?at=.
const linkSpot = () => location.hash.slice(1) || new URLSearchParams(location.search).get('at') || '';

const followLink = () => {
  const [id, round, panel] = linkSpot().split('/');
  if (board?.flow && id.startsWith('~')) {
    const destination = board.flow.steps.find((s) => s.id === id.slice(1));
    if (panel !== undefined || round === '' || !destination) return;
    if (comparing()) {
      const pin = round === '+' ? routeOf(board).find((s) => s.step === destination.id)?.ref : null;
      const frame = round && option(destination.frames[round]);
      const latest = frame ? latestRound(frame) + 1 : 0;
      goStep(true, pin ?? (latest ? `${frame.id}/${latest}` : null));
      return true;
    }
    const view = !round ? (mode.querySelector('[value="compare"]') ? 'compare' : '') : round === '+' ? 'chosen' : 'dir:' + round;
    if (![...mode.options].some((o) => o.value === view)) return;
    step.value = id.slice(1);
    mode.value = view;
    goStep(true);
    return true;
  }
  if (board?.flow && mode.value) {
    mode.value = '';
    draw();
  }
  if (location.hash === '#behind' && board?.runs?.length) {
    linked = null;
    sel = target = null;
    side = 'behind';
    draw();
    drawSide();
    return;
  }
  let key;
  try {
    key = decodeURIComponent(id);
  } catch {
    return;
  }
  if (round === undefined) {
    if (!board || !option(key)) return;
    focusRow(key);
    return true;
  }
  const item = board && option(key)?.rounds[round - 1];
  if (!item) {
    if (linked || side === 'behind') select(null);
    return;
  }
  if (side === 'behind') side = null;
  if (panel === 'behind' && board.runs?.length) side = 'behind';
  focus(key, Number(round));
  return true;
};
window.addEventListener('hashchange', followLink);

// The tiles on the canvas, how many and how wide.
let tiles = { count: 0, wide: 0 };
// Whether Fit asked for every option, however small.
let whole = false;
// Whether leaving a close-up goes back to the fitted view it came from.
let home = false;
const fit = () => {
  if (!empty.hidden) return;
  if (!whole && board?.flow && mode.value && mode.value !== 'compare') {
    const [frame] = stepRows();
    if (frame) return cam.focus(frame.hasAttribute('data-matrix-cell') ? rowBox(frame) : frame, right(), true);
  }
  const comparison = comparing();
  const grid = comparison && tiles.columns > 1 && pane.clientHeight >= 600;
  cam.fit(right(), { ...tiles, trimGutter: whole && comparison }, whole || grid);
  if (!comparison || whole) return;
  const [spot] = linkSpot().split('/');
  if (!spot.startsWith('~')) return;
  const destination = board.flow.steps.find((s) => s.id === spot.slice(1));
  const anchor = sel ?? Object.values(destination?.frames ?? {}).find((key) => option(key));
  const row = anchor && rowOf(world, anchor);
  if (row && !row.hidden) reveal(row, true);
};
const goHome = () => {
  if (home || cam.auto) fit();
  home = false;
};
const showAll = () => {
  if (world.querySelector('iframe:popover-open')) {
    frames.leave();
    return;
  }
  home = false;
  whole = true;
  frames.leave();
  if (linked) select(null);
  fit();
};

// Bring an off-screen target into view without changing the zoom.
const reveal = (box, auto = false) => {
  if (cam.dragging) return;
  const p = pane.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const inView = b.right > p.left + 48 && b.left < p.right - 48 && b.bottom > p.top + 48 && b.top < p.bottom - 48;
  if (!inView || (auto && (b.top < p.top || b.bottom > p.bottom))) cam.panBy(p.left + 32 - b.left, p.top + 48 - b.top, auto);
};

// Frames grew or rows came and went, so a fitted view fits again.
let refit = 0;
const stretched = () => {
  clearTimeout(refit);
  refit = setTimeout(() => cam.auto && fit(), 60);
};

// Use the actual phone width for mobile previews and desktop-first boards
// awaiting their phone size. Explicit desktop-only frames keep their viewport.
const phonePreview = (box) => {
  const size = box.closest('.frame').dataset.size;
  if (size === 'phone') return true;
  return size === 'desktop' && board.polish === 'phone' && !box.closest('.frames').querySelector('[data-size="phone"]');
};

const frames = createFrames({
  pane,
  entered: (box, { frame, small }) => {
    const { id, round } = whereIs(box);
    select(id, round);
    if (pane.clientWidth <= 600 && frame.showPopover && phonePreview(box)) {
      frame.popover = 'manual';
      frame.showPopover();
      return;
    }
    const rect = box.getBoundingClientRect();
    const bounds = pane.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const centerVisible = x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
    if (!small && cam.view.k >= 0.5 && centerVisible) return;
    home ||= cam.auto;
    cam.focus(pane.clientWidth <= 600 ? box : closeUp(id, round), right());
  },
  focused: reveal,
  grew: stretched,
  left: () => goHome(),
  ready: (box) => {
    // The page has faded in over its skeleton by then.
    setTimeout(() => box.querySelector('.sketch')?.remove(), 400);
  },
});

const post = async (path, data) => {
  const before = board;
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(await res.text());
  const saved = await res.json();
  // An event or another save may already have delivered a newer board.
  if (before === board) applyBoard(saved);
  else await load();
};

let toastTimer = 0;
const hideToast = () => {
  clearTimeout(toastTimer);
  if (toast.contains(document.activeElement)) tally.focus({ preventScroll: true });
  toast.hidden = true;
};

const tell = (text) => {
  toast.firstElementChild.textContent = text;
  toast.lastElementChild.hidden = true;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 2500);
};

const stillCut = (o, round) => o?.rounds[round - 1] && roundStatus(o, round - 1) === 'cut';

// A cut round leaves the canvas at once, so Undo stays up for a few seconds.
const offerUndo = (label, undo) => {
  toast.firstElementChild.textContent = `Cut ${label}`;
  toast.lastElementChild.hidden = false;
  toast.lastElementChild.onclick = async () => {
    hideToast();
    await undo();
    if (!cam.auto) fit();
  };
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 6000);
};

const afterCut = (label, undo, id) => {
  const folded = id && unfolded.delete(id);
  const redraw = folded || showCut || linked || !intro.hidden;
  showIntro = false;
  if (redraw) {
    showCut = false;
    linked = null;
    draw();
  }
  if (sel && target && !panelOf(world, sel, target)) select(null);
  if (!cam.auto || redraw) fit();
  offerUndo(label, undo);
  if (document.activeElement === document.body) toast.lastElementChild.focus({ preventScroll: true });
};

const pick = async (o, round, status) => {
  const previous = roundStatus(o, round - 1);
  try {
    await post('api/pick', { id: o.id, round, status });
    if (status === 'cut' && stillCut(option(o.id), round)) {
      afterCut(`${o.id} ${o.name}, round ${round}`, () => {
        const current = option(o.id);
        if (stillCut(current, round)) return pick(current, round, previous);
      }, o.id);
    } else hideToast();
  } catch (err) {
    say(`That change did not save. ${err.message}`);
  }
};

const pickWalkthrough = async (direction, status) => {
  const item = walkthroughsOf(board).get(direction);
  if (!item) return;
  const previous = item.status ?? 'open';
  const stillCut = () => walkthroughsOf(board).get(direction)?.status === 'cut';
  try {
    await post('api/walkthrough', { direction, status });
    if (status === 'cut' && stillCut()) {
      afterCut(item.name, () => stillCut() && pickWalkthrough(direction, previous));
    } else hideToast();
  } catch (err) {
    say(`That change did not save. ${err.message}`);
  }
};

// Copies text, falling back to the older way where a browser pane refuses or
// never answers the clipboard request.
const copy = async (text) => {
  try {
    await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(no, 600))]);
    return true;
  } catch {
    const was = document.activeElement;
    const box = el('textarea', { style: 'position: fixed; opacity: 0' });
    box.value = text;
    document.body.append(box);
    box.select();
    const done = document.execCommand('copy');
    box.remove();
    was?.focus({ preventScroll: true });
    return done;
  }
};

const select = (id, round = null) => {
  trackStep(id);
  sel = id;
  target = round;
  if (id === null) side = null;
  const suffix = side === 'behind' ? '/behind' : '';
  history.replaceState(null, '', id !== null && round ? linkTo(id, round) + suffix : location.pathname);
  if (linked && linked !== `${id}/${round}`) {
    linked = null;
    draw();
  } else drawSelection();
  drawSide();
};

const closeSide = () => {
  if (side === 'behind') {
    history.replaceState(null, '', sel ? linkTo(sel, target) : location.pathname);
    const panel = sel && panelOf(world, sel, target);
    if (panel && !panel.hidden && pane.clientWidth > 600) cam.focus(panel);
    reportButton.focus({ preventScroll: true });
  }
  side = null;
  drawSelection();
  drawSide();
  if (cam.auto) fit();
};

reportButton.addEventListener('click', () => {
  if (side === 'behind') return closeSide();
  const panel = sel && panelOf(world, sel, target);
  if (!panel || panel.hidden) sel = target = null;
  side = 'behind';
  history.replaceState(null, '', sel ? linkTo(sel, target) + '/behind' : '#behind');
  drawSelection();
  drawSide();
  if (sel && pane.clientWidth > 600) cam.focus(panel, right());
  behind.querySelector('button')?.focus({ preventScroll: true });
});

const closeHistory = (id) => {
  const before = unfolded.get(id);
  unfolded.delete(id);
  frames.leave();
  if (before.mode === mode.value && (mode.value !== 'compare' || before.step === step.value)) {
    ({ sel, target, linked, whole } = before);
    step.value = before.step;
    home = false;
    history.replaceState(null, '', before.url);
    cam.restore(before.view);
  }
  draw();
  drawSide();
  rowOf(world, id)?.querySelector('.more')?.focus({ preventScroll: true });
};

world.addEventListener('click', (e) => {
  const hit = e.target.closest('[data-act]');
  if (!hit) return;
  if (shared && hit.classList.contains('cut')) return;
  const walkthrough = hit.closest('[data-walkthrough]');
  if (walkthrough) return pickWalkthrough(walkthrough.dataset.walkthrough, hit.dataset.act);
  const { id, round } = whereIs(hit);
  if (hit.dataset.act === 'link') {
    e.preventDefault();
    if (side === 'behind') side = null;
    focus(id, round);
    history.replaceState(null, '', linkTo(id, round));
    const link = hit.href;
    const message = shared || reviewOrigin ? 'Review link copied' : 'Link copied';
    copy(link).then((done) => tell(done ? message : link));
    return;
  }
  if (hit.dataset.act === 'row-link') {
    e.preventDefault();
    focusRow(id);
    history.replaceState(null, '', `#${encodeURIComponent(id)}`);
    const link = hit.href;
    const message = shared || reviewOrigin ? 'Review link copied' : 'Link copied';
    copy(link).then((done) => tell(done ? message : link));
    return;
  }
  if (hit.dataset.act === 'fold') {
    if (unfolded.has(id)) return closeHistory(id);
    unfolded.set(id, {
      view: { ...cam.view }, sel, target, linked, whole, mode: mode.value, step: step.value,
      url: location.pathname + location.search + location.hash,
    });
    linked = null;
    draw();
    return stretched();
  }
  pick(option(id), round, hit.dataset.act);
});

const toggleCuts = () => {
  linked = null;
  showCut = !showCut;
  hideToast();
  draw();
  fit();
  tally.focus({ preventScroll: true });
};
tally.addEventListener('click', toggleCuts);

const drawTally = ({ counts }) => {
  if (!counts.cut) showCut = false;
  tally.hidden = shared || !counts.cut;
  tally.textContent = showCut ? 'Hide cut' : `${counts.cut} cut`;
  tally.title = showCut ? 'Hide cut designs' : 'Show cut designs to restore them';
  tally.setAttribute('aria-expanded', String(showCut));
  tally.setAttribute('aria-label', `${showCut ? 'Hide' : 'Show'} ${counts.cut} cut ${counts.cut === 1 ? 'design' : 'designs'}`);
};

const drawSelection = () => {
  selectPanel(world, sel, target);
  if (introChoices.length) {
    const selected = introChoices.find((row) => row.option.id === sel);
    const example = selected ?? introChoices.find((row) => row.unfolded) ?? introChoices[0];
    const round = selected?.rounds.find((r) => r.shown && r.n === target);
    byId('intro-option').textContent = round && selected.rounds.length > 1
      ? `${sel}, round ${round.n}`
      : example.option.id;
  }
  if (world.hasAttribute('data-matrix')) {
    const active = mode.value.startsWith('dir:') ? stepRows()[0] : rowOf(world, sel ?? linkSpot());
    const prior = world.querySelector(':scope > [data-focused-row]');
    if (prior !== active) {
      prior?.removeAttribute('data-focused-row');
      active?.setAttribute('data-focused-row', '');
      cam.refresh();
    }
  }
  reportButton.setAttribute('aria-expanded', String(side === 'behind'));
};

// Skeletons for the options still to come. The clock on the one being made ticks.
let ticking = 0;
const drawPlan = () => {
  clearTimeout(ticking);
  const coming = comingOptions(board);
  drawComing(world, coming, { at: board.plan?.at, sizes: board.sizes ?? sizesDefault });
  if (coming[0]?.state === 'now') ticking = setTimeout(drawPlan, 1000);
};

// Check the dev server once per URL, even when several sizes use it.
const unavailable = new Set();
const checking = new Set();
let previews = new Set();
const checkPreview = async (src) => {
  if (checking.has(src)) return;
  checking.add(src);
  const response = await fetch(src, {
    method: 'HEAD', mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  checking.delete(src);
  // Cross-origin responses hide their status. Some dev servers reject HEAD.
  const failed = !response || (!response.ok && response.type !== 'opaque' && response.status !== 405);
  if (!previews.has(src) || failed === unavailable.has(src)) return;
  if (failed) unavailable.add(src);
  else unavailable.delete(src);
  draw();
};

// Draws the board as it stands: which rounds are on the canvas, the words and
// picks on them, and the counts in the bar.
const draw = (revealRound = linked) => {
  if (!board) return;
  const projection = project();
  const view = canvasView(board, { showCut, unfolded, reveal: revealRound, ...projection });
  linked = view.revealed;
  const coming = comingOptions(board);
  const previous = previews;
  previews = new Set();
  for (const { rounds } of view.rows) {
    for (const { shown, round } of rounds) {
      const src = round.built?.url;
      if (shown && src) previews.add(src);
    }
  }
  for (const src of previews) if (!previous.has(src)) checkPreview(src);
  tiles = drawRows(world, view, reviewOrigin, frames, { coming, sizes: board.sizes ?? sizesDefault, unavailable });
  drawPlan();
  tiles.columns = placeRows(world, board, coming, projection, view.walkthroughs, showCut);
  empty.hidden = [...world.children].some((node) => node.dataset.id && !node.hidden);
  introChoices = showIntro && empty.hidden && !board.sizes?.drawing ? view.rows.filter((row) => row.shown && !row.option.kind) : [];
  intro.hidden = !introChoices.length;
  if (!empty.hidden) {
    if (!shared && view.counts.cut && !showCut) {
      const show = el('button', { type: 'button', text: 'Show cut designs' });
      show.addEventListener('click', toggleCuts);
      empty.replaceChildren('All designs are cut.', show);
    } else if (view.counts.cut) {
      empty.textContent = 'No designs to show.';
    } else if (!board.flow || comparing()) {
      empty.textContent = shared ? 'No previews to show yet.' : 'Your first preview will appear here automatically.';
    } else {
      empty.textContent = mode.value === 'chosen' ? 'No pinned revisions are available.' : 'No frames in this view. Choose another step or view.';
    }
  }
  reportButton.hidden = !board.runs?.length;
  drawSelection();
  drawTally(view);
};

const setFull = (on) => {
  full = on;
  localStorage.setItem('mock-board-full', on ? 'yes' : 'no');
  fullButton.setAttribute('aria-pressed', String(on));
  frames.full(on);
};
fullButton.setAttribute('aria-pressed', String(full));
frames.full(full);
fullButton.addEventListener('click', () => setFull(!full));

const closer = (act) => {
  const node = el('button', { type: 'button', text: 'Close' });
  node.addEventListener('click', act);
  return node;
};

const duration = (ms) => {
  if (ms < 1000) return `${ms} ms`;
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

const pair = (title, value) => el('div', {}, [el('dt', { text: title }), el('dd', { text: value })]);
const list = (items) => el('ul', { role: 'list' }, items.map((text) => el('li', { text })));
const nameOf = (item) => item.split(' · ')[0].trim();
const activity = [['Skills invoked', 'skills'], ['Agents', 'agents'], ['Tools run', 'tools']];

// Compare individual workflows across runs, then group them for display.
const activityText = (key, names) => {
  if (key !== 'skills') return names.join(', ');
  const groups = new Map();
  for (const name of names) {
    const [skill, ...parts] = name.split(' / ');
    if (!groups.has(skill)) groups.set(skill, []);
    if (parts.length) groups.get(skill).push(parts.join(' / '));
  }
  return [...groups].map(([skill, steps]) => steps.length ? `${skill} (${steps.join(', ')})` : skill).join(', ');
};

const runDetails = (run, index, previews, changes, showIssues) => {
  const { count, firstMs, allMs, totalMs, input, output, cached, buildTokens } = run;
  const num = (n) => n.toLocaleString('en-US');
  const total = input + output;
  const showTokens = Number.isFinite(total);
  const stageRow = (title, ms, tokens) => el('tr', {}, [
    el('th', { scope: 'row', text: title }),
    el('td', { text: duration(ms) }),
    ...(showTokens ? [el('td', { text: Number.isFinite(tokens) ? num(tokens) : '—' })] : []),
  ]);
  const headings = showTokens ? ['Stage', 'Time', 'Tokens'] : ['Stage', 'Time'];
  const parts = [
    el('section', {}, [
      el('h3', { text: `Run ${index + 1}${run.historical ? ' (reconstructed)' : ''}` }),
      list(previews),
      ...(changes.length ? [el('p', { text: 'Also used in this run' }), el('dl', { class: 'activity' }, changes)] : []),
      el('table', { 'aria-label': `Run ${index + 1} breakdown` }, [
        el('thead', {}, [el('tr', {}, headings.map((text) => el('th', { scope: 'col', text })))]),
        el('tbody', {}, [
          stageRow('Build previews', allMs, buildTokens),
          stageRow(run.passed?.length || run.failed?.length ? 'Checks & fixes' : 'After previews', totalMs - allMs, total - buildTokens),
        ]),
        el('tfoot', {}, [stageRow(count > 1 ? 'Batch total' : 'Handoff', totalMs, total)]),
      ]),
      ...(count > 1 ? [el('p', { text: `First preview in ${duration(firstMs)}` })] : []),
    ]),
  ];
  for (const [title, items] of [
    ['Checks passed', run.passed], ['Issues', showIssues && run.failed], ['Unchecked', run.skipped],
  ]) {
    if (!items?.length) continue;
    parts.push(el('section', {}, [
      el('h3', { text: title }),
      list(items),
    ]));
  }
  const usage = [pair('Main model', run.model ?? 'Unavailable')];
  for (const agent of run.agents ?? []) {
    const [name, ...details] = agent.split(' · ');
    if (details.length) usage.push(pair(run.agents.length === 1 ? 'Agent' : name, details.join(' · ')));
  }
  if (input !== undefined) usage.push(cached === undefined ? pair('Input', num(input)) : pair('New input', num(input - cached)));
  if (cached !== undefined) usage.push(pair('Reused input', num(cached)));
  if (output !== undefined) usage.push(pair('Output', num(output)));
  if (input === undefined && output === undefined) usage.push(pair('Tokens', 'Unavailable'));
  parts.push(el('section', {}, [
    el('h3', { text: 'Run usage' }),
    el('dl', {}, usage),
    ...(cached && showTokens ? [el('p', { text: 'Reused input comes from earlier requests. It counts once in the total.' })] : []),
  ]));
  return parts;
};

// Sum the saved runs once. Multiple previews can point at the same run.
const reportContent = (runs, previews) => {
  const total = runs.reduce((sum, run) => sum + run.totalMs, 0);
  const scope = runs.length === 1 ? '1 run' : `${runs.length} runs`;
  const count = runs.reduce((sum, run) => sum + run.count, 0);
  const label = count === 1 ? '1 preview' : `${count} previews`;
  const timing = runs.some((run) => run.historical) ? ' (reconstructed)' : '';
  const parts = [
    el('p', { class: 'byline', text: `${duration(total)} total · ${scope} · ${label}${timing}` }),
  ];
  const rows = [];
  const changes = runs.map(() => []);
  for (const [title, key] of activity) {
    const names = runs.map((run) => new Set((run[key] ?? []).map(nameOf).filter(Boolean)));
    const all = [...new Set(names.flatMap((set) => [...set]))];
    if (all.length) rows.push(pair(title, activityText(key, all)));
    else if (key === 'agents' && runs.every((run) => run.agents)) rows.push(pair(title, 'None'));
    // Leave out activity shared by every run. Older reports may lack a category.
    if (runs.length > 1) {
      const varying = all.filter((name) => names.some((set, i) => runs[i][key] && !set.has(name)));
      names.forEach((set, i) => {
        const extra = varying.filter((name) => set.has(name));
        if (extra.length) changes[i].push(pair(title, activityText(key, extra)));
      });
    }
  }
  if (rows.length) parts.push(el('section', {}, [el('dl', { class: 'activity' }, rows)]));
  const issues = [...new Set(runs.flatMap((run) => run.failed ?? []))];
  if (issues.length) parts.push(el('section', {}, [
    el('h3', { text: 'Issues reported' }),
    el('div', { text: issues.length === 1 ? issues[0] : `${issues.length} issues across recorded runs` }),
  ]));
  const order = runs.map((_, i) => i).reverse();
  parts.push(el('details', {}, [
    el('summary', { text: 'Details' }),
    ...order.flatMap((i) => runDetails(runs[i], i, previews[i], changes[i], issues.length > 1)),
  ]));
  return parts;
};

const drawSide = () => {
  const runs = board.runs ?? [];
  behind.hidden = side !== 'behind' || !runs.length;
  if (!behind.hidden) {
    const previews = runs.map(() => []);
    for (const o of board.options) {
      o.rounds.forEach((round, i) => {
        if (Number.isInteger(round.run)) previews[round.run]?.push(`${o.id} ${o.name} · Round ${i + 1}`);
      });
    }
    const sig = JSON.stringify([runs, previews]);
    if (behind.dataset.sig !== sig) {
      behind.dataset.sig = sig;
      const expanded = behind.querySelector('details')?.open;
      behind.replaceChildren(
        el('header', {}, [el('h2', { text: 'Run details' }), closer(closeSide)]),
        ...reportContent(runs, previews),
      );
      if (expanded) behind.querySelector('details').open = true;
    }
  } else if (behind.dataset.sig) {
    delete behind.dataset.sig;
    behind.replaceChildren();
    behind.scrollTop = 0;
  }
};

const render = () => {
  drawJourney();
  byId('title').textContent = board.title ?? 'Mach 1.0';
  const product = board.flow ? 'Mach 2.0' : 'Mach 1.0';
  document.title = board.title ? `${board.title} · ${product}` : product;
  const options = [...shown(), ...comingOptions(board)];
  if (sel !== null && !option(sel)) sel = null;
  const opening = !placed;
  if (options.length > 0) placed = true;
  // A round link draws and positions its own view. Skip the initial overview.
  if (opening && linkSpot() && followLink()) return;
  draw();
  if (opening && options.length > 0) {
    const stored = JSON.parse(sessionStorage.getItem(viewKey()) ?? 'null');
    if (stored?.width === innerWidth && stored.height === innerHeight && Boolean(stored.horizontal) === world.hasAttribute('data-matrix')) cam.restore(stored);
    else fit();
  } else if (cam.auto) fit();
  drawSide();
};

const applyBoard = (next) => {
  const last = board;
  try {
    const why = flaw(next);
    if (why) throw new Error(why);
    board = next;
    render();
    say('');
    const landed = last?.plan?.options.filter(({ id }) => option(id)) ?? [];
    if (landed.length) {
      const left = comingOptions(board).length;
      byId('spoken').textContent = `${landed.map(({ id, name }) => `${id} ${name}`).join(', ')} ready.${left ? ` ${left} still to come.` : ''}`;
    }
  } catch (err) {
    board = last;
    if (last) render();
    say(`board.json has an error${last ? ', so this is the last good version' : ''}. ${err.message}`);
  }
};

let reading = 0;
const load = async () => {
  const id = ++reading;
  const before = board;
  try {
    const res = await fetch('api/board');
    const next = await res.json();
    if (id !== reading) return;
    if (before !== board) return load();
    if (!board) reviewOrigin = res.headers.get('x-mock-share');
    if (JSON.stringify(next) !== JSON.stringify(board)) applyBoard(next);
    else say('');
  } catch (err) {
    if (id === reading) say(`Cannot read board.json. ${err.message}`);
  }
};

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (document.querySelector(':popover-open:not(iframe)')) return;
    if (frames.leave()) return goHome();
    if (side) return closeSide();
    const earlier = [...unfolded.keys()].findLast((id) =>
      rowOf(world, id)?.querySelector('.more[aria-expanded="true"]:not([hidden])')?.checkVisibility());
    if (earlier) return closeHistory(earlier);
    return select(null);
  }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea, [contenteditable], #menu')) return;
  if (e.key === '0') showAll();
  else if (e.key === '1') cam.zoomAt(pane.clientWidth / 2, pane.clientHeight / 2, 1);
  else if (e.key === '=' || e.key === '+') cam.zoomBy(1.25);
  else if (e.key === '-') cam.zoomBy(0.8);
});

byId('zoom-in').addEventListener('click', () => cam.zoomBy(1.25));
byId('zoom-out').addEventListener('click', () => cam.zoomBy(0.8));
byId('zoom-fit').addEventListener('click', showAll);
document.addEventListener('keydown', passKey);
window.addEventListener('resize', () => {
  if (pane.clientWidth > 600 && world.querySelector('iframe:popover-open')) frames.leave();
  if (board?.flow) draw();
  if (cam.auto) fit();
  else cam.refresh();
});

// A hidden tab lets go of its stream, as the browser allows six connections to
// one server, and on its return asks for what changed since the last message.
let feed = null;
let heard = '';
const quiet = () => {
  feed?.close();
  feed = null;
};
const listen = () => {
  if (shared) return;
  feed = new EventSource(heard ? `api/events?since=${encodeURIComponent(heard)}` : 'api/events');
  feed.addEventListener('message', (e) => {
    heard = e.lastEventId;
    const msg = JSON.parse(e.data);
    if (msg.type === 'board') {
      load();
      sawChange();
    } else if (msg.type === 'files') frames.reload(msg.paths);
    checkShare();
    if (document.hidden) quiet();
  });
  feed.addEventListener('error', () => {
    offline = true;
    say('The board server stopped. Changes will not save until it is back.');
  });
  feed.addEventListener('open', () => {
    if (!offline) return;
    offline = false;
    load();
  });
};
listen();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) quiet();
  else if (!feed) listen();
});

// The switcher: the board's title opens a menu of the boards in its project, the
// latest change first. A dot marks one that changed since the reviewer last had it open.
const me = location.pathname.match(/^\/b\/([^/]+)\//)?.[1];
const switcher = byId('switch');
const menu = byId('menu');
// Changes made here should not mark this board as new.
let sawChange = () => {};
const startSwitcher = () => {
  const boards = byId('boards');
  let list = [];
  const links = el('div');

  const item = (b, was) => {
    const fresh = b.id !== me && isFresh(b, was);
    const thumb = el('span', { class: 'thumb' });
    if (shared) drawThumb(thumb, b);
    else if (b.latest) drawThumb(thumb, { ...b.latest, id: b.id });
    return el('a', { href: boardHref(b), class: fresh && 'fresh', 'aria-current': b.id === me && 'page' }, [
      thumb,
      el('span', { class: 'name', text: b.title }, fresh ? [el('span', { class: 'spoken', text: ', updated' })] : []),
      el('span', { class: 'more', text: [b.tree, facts(b)].filter(Boolean).join(' · ') }),
    ]);
  };

  // The menu's pictures are built only once it is open.
  const drawMenu = () => {
    const was = seen();
    if (!links.isConnected || menu.firstChild.textContent !== list[0].project) {
      menu.replaceChildren(
        el('h2', { text: list[0].project }), links,
        el('a', { class: 'all', href: boards.href, text: shared ? 'All boards' : 'Project boards' }),
      );
    }
    const active = document.activeElement;
    const key = (b) => JSON.stringify([b.id, b.title, b.tree, b.changed, b.latest, isFresh(b, was)]);
    syncItems(links, list, key, (b) => item(b, was));
    if (active?.pathname && !active.isConnected) {
      [...links.children].find((a) => a.pathname === active.pathname)?.focus({ preventScroll: true });
    }
  };

  const refresh = async () => {
    const next = await fetchBoards((origin) => {
      if (reviewOrigin === origin) return;
      reviewOrigin = origin;
      draw();
    });
    const mine = next?.find((b) => b.id === me);
    if (!mine) return;
    if (mine.project !== list[0]?.project) {
      if (!shared) rememberProject(mine.project);
      boards.href = shared ? '/' : `/?project=${encodeURIComponent(mine.project)}`;
      boards.title = shared ? 'All boards' : `Back to ${mine.project} boards`;
      boards.setAttribute('aria-label', `Mach · ${boards.title}`);
    }
    // Tunnel visitors have no local event stream. Reuse the switcher's check.
    const previous = list.find((b) => b.id === me);
    if (shared && previous && previous.changed !== mine.changed) load();
    list = next.filter((b) => b.project === mine.project);
    if (shared) list.sort((a, b) => b.changed - a.changed);
    if (!document.hidden) markSeen(mine);
    const was = seen();
    const news = list.filter((b) => b.id !== me && isFresh(b, was)).length;
    switcher.classList.toggle('fresh', news > 0);
    switcher.setAttribute('aria-label', news > 0 ? `${mine.title}. Switch board, ${news} changed since you last looked` : `${mine.title}. Switch board`);
    switcher.disabled = false;
    if (menu.matches(':popover-open')) drawMenu();
  };

  menu.addEventListener('toggle', (e) => {
    // Safari leaves focus on the page when the menu closes, so hand it back.
    if (e.newState !== 'open') return (document.activeElement === document.body || menu.contains(document.activeElement)) && switcher.focus();
    drawMenu();
    if (!shared) refresh();
    menu.querySelector('[aria-current]')?.focus();
  });
  // A thumbnail can focus an input in its own document while loading.
  menu.addEventListener('focusout', ({ target, relatedTarget }) => {
    if (relatedTarget) return;
    requestAnimationFrame(() => {
      if (menu.matches(':popover-open') && document.activeElement.matches('#menu .thumb iframe')) target.focus({ preventScroll: true });
    });
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const links = [...menu.querySelectorAll('a')];
    const at = links.indexOf(document.activeElement);
    links[(at + (e.key === 'ArrowDown' ? 1 : links.length - 1)) % links.length].focus();
  });

  sawChange = refresh;
  refresh();
  // Local board edits already arrive over the event stream. Check other boards
  // less often while the menu is closed, and catch up as soon as it opens.
  let last = Date.now();
  const tick = () => {
    if (document.hidden) return;
    for (const src of previews) {
      if (['localhost', '127.0.0.1', '[::1]'].includes(new URL(src).hostname)) checkPreview(src);
    }
    if (shared || menu.matches(':popover-open') || Date.now() - last >= 30000) {
      last = Date.now();
      refresh();
    }
  };
  setInterval(tick, 4000);
  document.addEventListener('visibilitychange', () => {
    last = 0;
    tick();
  });
};
// Share: publish a read-only copy and hand back its link. Only the local board
// has it; a published or tunnelled copy cannot publish.
let checkShare = () => {};
const addShare = () => {
  const button = el('button', { id: 'share', type: 'button', popovertarget: 'share-panel', text: 'Share' });
  const panel = el('div', { id: 'share-panel', popover: true, role: 'group', 'aria-label': 'Share' });
  let link = null;
  let signIn = false;
  let changed = 0;
  let busy = false;
  const keep = (data) => {
    link = data.link;
    signIn = data.signIn === true;
    changed = data.changed ?? 0;
  };

  const call = async (remove) => {
    busy = true;
    draw(remove ? 'Taking it down…' : link ? 'Updating…' : 'Publishing…');
    try {
      const res = await fetch('api/publish', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ remove }) });
      if (!res.ok) throw new Error(await res.text());
      keep(await res.json());
      busy = false;
      draw(remove ? 'Unpublished. The old link stops working within a minute.' : '');
      if (link) copy(link).then((done) => tell(done ? 'Share link copied' : 'Share link ready'));
    } catch (err) {
      busy = false;
      draw(err.message);
    }
  };

  const draw = (status = '') => {
    // Three states: not shared, shared and current, shared with changes since.
    button.textContent = !link ? 'Share' : changed ? 'Update share' : 'Shared';
    button.classList.toggle('live', Boolean(link) && !changed);
    button.classList.toggle('stale', Boolean(link) && changed > 0);
    const action = (text, onClick, cls, off = false) => {
      const b = el('button', { type: 'button', class: cls, text, disabled: busy || off });
      b.addEventListener('click', onClick);
      return b;
    };
    const parts = link
      ? [
        el('p', { text: signIn ? `Only people who can sign in to ${new URL(link).host} can view it.` : 'Anyone with this link can view the board.' }),
        el('a', { class: 'link', href: link, target: '_blank', rel: 'noopener', text: link.replace(/^https:\/\//, '') }),
        el('p', { text: changed ? 'The board has changed since you last shared it. Update the link to share the changes.' : 'The link is up to date.' }),
        el('div', { class: 'actions' }, [
          changed ? action('Update link', () => call(false), 'main') : action('Up to date', () => {}, 'main', true),
          action('Copy', () => copy(link).then((done) => tell(done ? 'Share link copied' : link))),
        ]),
        action('Unpublish', () => call(true), 'quiet'),
      ]
      : [
        el('p', { text: 'Publish a read-only copy and get a link to share.' }),
        el('div', { class: 'actions' }, [action('Publish', () => call(false), 'main')]),
      ];
    if (status) parts.push(el('p', { class: 'status', role: 'status', text: status }));
    panel.replaceChildren(...parts);
  };

  fullButton.before(button, panel);
  // Comparing exports a fresh copy, so wait for a burst of edits to settle.
  let wait = 0;
  const check = () => fetch('api/published').then((res) => res.json()).then((data) => {
    if (busy) return;
    keep(data);
    draw();
  }).catch(() => {});
  checkShare = () => {
    clearTimeout(wait);
    wait = setTimeout(check, 1200);
  };
  check();
  draw();
};

addSettings();
if (!shared) addShare();
if (me && !frozen) startSwitcher();

load();
