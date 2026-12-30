// The rules for board.json, shared by the server, the page and mock.mjs.

// Coordinates belong to the flow. An option id and its revision links never move.
export const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/;
const named = (item) => typeof item?.id === 'string' && idPattern.test(item.id)
  && typeof item.name === 'string' && item.name.trim() && item.name.length <= 120;
const validList = (list) => Array.isArray(list) && list.length && list.every(named)
  && new Set(list.map((item) => item.id)).size === list.length;

export const flowProblem = (flow, validFrame = (frame) => typeof frame === 'string' && idPattern.test(frame)) => {
  if (!validList(flow?.steps) || !validList(flow.directions)) return 'Give steps and directions unique short IDs and names.';
  if (flow.directions.some(({ status }) => status !== undefined && !statuses.includes(status))) return 'Check the walkthrough pick.';
  if (flow.presentation !== undefined && flow.presentation !== 'comparison') return 'Use presentation: comparison for a board that shows every combination.';
  const directions = new Set(flow.directions.map(({ id }) => id));
  const steps = new Set(flow.steps.map(({ id }) => id));
  const seen = new Set();
  for (const { id, state, section, frames, actions } of flow.steps) {
    if (section !== undefined && (typeof section !== 'string' || !section.trim() || section.length > 80)) return `Check the section of ${id}.`;
    if (state !== undefined && (typeof state !== 'string' || !state.trim() || state.length > 80)) return `Check the state of ${id}.`;
    if (actions !== undefined && (!Array.isArray(actions) || actions.some((a) => !short(a?.name) || !steps.has(a.step))
      || new Set(actions.map((a) => a.name.toLowerCase())).size !== actions.length)) return `Give each action on ${id} a unique name and an existing step.`;
    if (!frames || Array.isArray(frames) || typeof frames !== 'object') return `List the frames for ${id}.`;
    for (const [key, frame] of Object.entries(frames)) {
      if (!directions.has(key)) return `Unknown direction ${key}.`;
      if (!validFrame(frame) || seen.has(frame)) return `Give each frame a unique valid reference. Check ${id} / ${key}.`;
      seen.add(frame);
    }
  }
  return null;
};

const routeProblem = ({ flow, route }) => {
  if (!flow || route === undefined) return null;
  const known = (id) => flow.directions.some((d) => d.id === id);
  const steps = new Set(flow.steps.map((s) => s.id));
  if (!known(route?.direction) || !Array.isArray(route.pins)
    || !route.pins.every((pin) => steps.delete(pin?.step) && known(pin.direction)
      && (pin.ref === null || /^([A-Za-z0-9][\w-]{0,15})\/[1-9]\d*$/.test(pin.ref)))) return 'Check the chosen path and its step references.';
  return null;
};

export const cellsOf = (flow) => {
  const cells = new Map();
  flow?.steps.forEach((step, y) => {
    const label = [step.name, step.state].filter(Boolean).join(' · ');
    flow.directions.forEach((direction, x) => {
      if (!Object.hasOwn(step.frames, direction.id)) return;
      const id = step.frames[direction.id];
      cells.set(id, { id, step: step.id, direction: direction.id, label: direction.name, stepLabel: label, row: y + 1, col: x + 1, name: `${label} · ${direction.name}` });
    });
  });
  return cells;
};

// A walkthrough on a board with standalone concepts has its own pick.
export const walkthroughsOf = (board, cells = cellsOf(board.flow)) => {
  const groups = new Map();
  if (!board.flow || board.flow.presentation === 'comparison' ||
    !board.options.some((o) => !o.hidden && o.kind !== 'system' && !cells.has(o.id))) return groups;
  const options = new Map(board.options.map((o) => [o.id, o]));
  for (const direction of board.flow.directions) {
    const frames = [...cells.values()].filter((cell) => cell.direction === direction.id && !options.get(cell.id)?.hidden);
    if (frames.length > 1 && frames.some((cell) => options.get(cell.id)?.rounds.some((r) => !r.archived))) groups.set(direction.id, direction);
  }
  return groups;
};

const saveFlow = (board, { flow, after, beside }) => {
  if (after !== undefined || beside !== undefined) {
    if (!board.flow || (after !== undefined && beside !== undefined)) return 'Use one insertion point in an existing flow.';
    const next = structuredClone(board.flow);
    if (after !== undefined) {
      const at = next.steps.findIndex((step) => step.id === after);
      if (at < 0) return `No step ${after}.`;
      next.steps.splice(at + 1, 0, flow);
    } else {
      const base = cellsOf(next).get(beside);
      if (!base || !Array.isArray(flow) || !flow.length || !flow.every(named)) return 'Name a frame and a list of new directions.';
      const step = next.steps[base.row - 1];
      next.directions.splice(base.col, 0, ...flow.map(({ id, name }) => ({ id, name })));
      for (const item of flow) step.frames[item.id] = item.frame;
    }
    flow = next;
  }
  const why = flowProblem(flow);
  if (why) return why;
  const next = cellsOf(flow);
  for (const [id, old] of cellsOf(board.flow)) {
    const cell = next.get(id);
    if (cell?.step !== old.step || cell.direction !== old.direction || flow.steps[cell.row - 1].state !== board.flow.steps[old.row - 1].state) return `Keep ${id} assigned to ${old.step} / ${old.direction}.`;
  }
  if (board.options.some((o) => o.kind === 'system' && next.has(o.id))) return 'Keep the system row outside the flow.';
  const pathIssue = routeProblem({ ...board, flow });
  if (pathIssue) return pathIssue;
  const picks = new Map(board.flow?.directions.filter(({ status }) => status !== undefined).map(({ id, status }) => [id, status]));
  board.flow = picks.size ? { ...flow, directions: flow.directions.map((direction) =>
    picks.has(direction.id) ? { ...direction, status: picks.get(direction.id) } : direction) } : flow;
  return null;
};

// Only display names and visible frame positions can leave the local board.
const publicFlow = (flow, visible) => {
  if (!flow) return;
  const steps = flow.steps.map(({ id, name, state, section, frames }) => ({
    id, name, state, section, frames: Object.fromEntries(Object.entries(frames).filter(([, frame]) => visible.has(frame))),
  })).filter(({ frames }) => Object.keys(frames).length);
  if (!steps.length) return;
  const directions = flow.directions.filter((d) => steps.some((s) => Object.hasOwn(s.frames, d.id)))
    .map(({ id, name, status }) => ({ id, name, ...(status && { status }) }));
  return { directions, steps, ...(flow.presentation && { presentation: flow.presentation }) };
};

// While a short plan is running the skeletons and finished pages share one order.
export const orderedIds = (board, coming) => {
  const ids = [...board.options.filter((o) => !o.hidden), ...coming].map((o) => o.id);
  const planned = board.plan?.order ?? [];
  const row = new Set(ids);
  const front = board.options.filter((o) => o.kind === 'system' && !o.hidden).map((o) => o.id);
  return [...new Set([...front, ...cellsOf(board.flow).keys(), ...ids.filter((id) => !planned.includes(id)), ...planned])].filter((id) => row.has(id));
};

export const statuses = ['open', 'kept', 'cut'];
export const sizesDefault = { phone: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };
const polishSizes = ['phone', 'desktop'];
// A system row holds design-token pages drawn from a kept round.
export const kinds = ['system'];
export const fieldKey = (value) => typeof value === 'string' && /^[a-z][\w-]{0,47}\.[a-z][\w-]{0,47}$/i.test(value);
export const commentMax = 2000;
export const tallest = 20000;
// A run with no news for this long has stopped.
export const quietMax = 600000;
export const largest = 8000;

export const remote = (src) => /^https?:\/\//.test(src);
export const filePart = (src) => src.split(/[?#]/)[0];
export const safeRel = (rel) => rel !== '' && rel.split('/').every((part) => part !== '' && !part.startsWith('.'));

// What the hub serves, by extension.
export const types = {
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

// A board file a reviewer outside this machine may load.
export const reviewFile = (rel) => {
  const ext = rel.slice(rel.lastIndexOf('.')).toLowerCase();
  return safeRel(rel) && Object.hasOwn(types, ext) && !['.txt', '.map', '.json'].includes(ext);
};
export const pageUrl = (src, base) => {
  if (remote(src)) return src;
  const path = filePart(src);
  return `${base}f/${path.split('/').map(encodeURIComponent).join('/')}${src.slice(path.length)}`;
};

// The options an agent named and has not added yet. The first is being made now.
export const comingOptions = (board, now = Date.now()) => {
  const pending = (board.plan?.options ?? []).filter(({ id }) => !find(board, id))
    .map((o, i) => ({ ...o, state: now - board.plan.at >= quietMax ? 'stopped' : i ? 'next' : 'now' }));
  if (!board.flow) return pending;
  const taken = new Set([...board.options, ...pending].map((o) => o.id));
  for (const cell of cellsOf(board.flow).values()) {
    if (!taken.has(cell.id)) pending.push({ id: cell.id, name: cell.name, axis: '', state: 'reserved' });
  }
  return pending;
};

// Keep and cut live on each round. A board from before that carries one status on
// the option: kept meant its latest round, cut meant all of them.
export const roundStatus = (o, i) => o.rounds[i].status ?? (o.status === 'cut' ? 'cut' : o.status === 'kept' && i === o.rounds.length - 1 ? 'kept' : 'open');

// Where one run of Iterate stands. A request nobody picked up in time is absent,
// and a later pickup still brings it to life.
export const runPhase = (run, now = Date.now()) => {
  if (run?.state === 'waiting') return now < run.until ? 'waiting' : 'absent';
  if (run?.state === 'working') return now - run.news < quietMax ? 'working' : 'failed';
  return ['done', 'failed'].includes(run?.state) ? run.state : 'idle';
};

// The rounds Iterate would work from.
export const keptRounds = (board) => board.options.filter((o) => !o.hidden && o.kind !== 'system').flatMap((o) =>
  o.rounds.flatMap((r, i) => (!r.archived && roundStatus(o, i) === 'kept' ? [{ ref: `${o.id}/${i + 1}`, id: o.id, name: o.name, round: i + 1, said: r.said ?? [] }] : [])));

// The rounds this run has made so far, oldest first. The reviewer's own sliders are not the run's.
export const madeRounds = (board, run) => board.options.flatMap((o) =>
  o.rounds.flatMap((r, i) => (r.addedAt >= run.at && !r.tuned && run.refs.some(({ ref }) => ref === r.from) ? [{ at: r.addedAt, from: r.from, id: o.id, round: i + 1 }] : [])))
  .sort((a, b) => a.at - b.at);

// Which kept round is being changed now, and what to say on it.
export const liveNote = (run, made) => {
  const ready = new Set(made.map(({ from }) => from));
  const left = run.refs.map(({ ref }) => ref).filter((ref) => !ready.has(ref));
  const last = run.steps.at(-1);
  const on = left.includes(last?.on) ? last.on : left[0];
  return { on, next: left.filter((ref) => ref !== on), text: !last || (last.on && last.on !== on) ? 'Starting this round' : last.text };
};

// Old boards and custom component sizes keep their original viewports.
export const roundSizes = (board, o, i) => {
  const sizes = board.sizes ?? sizesDefault;
  const extra = board.polish;
  const first = extra === 'phone' ? 'desktop' : 'phone';
  if (!polishSizes.includes(extra) || !sizes[first] || sizes[extra]) return sizes;
  if (roundStatus(o, i) !== 'kept' && !o.rounds[i].polish) return sizes;
  return { ...sizes, [extra]: sizesDefault[extra] };
};

// History keeps its votes, but only current choices count toward the overview.
export const optionStatus = (o) => {
  const all = o.rounds.flatMap((r, i) => r.archived ? [] : [roundStatus(o, i)]);
  if (!all.length) return 'archived';
  if (all.includes('kept')) return 'kept';
  return all.every((status) => status === 'cut') ? 'cut' : 'open';
};

// What a board is waiting for, in the reviewer's words. Drawings explain something, so
// they never wait for a pick.
export const boardState = (board) => {
  const options = board.options.filter((o) => !o.hidden && o.kind !== 'system');
  if (board.sizes?.drawing || !options.length) return '';
  const kept = options.flatMap((o) => o.rounds.filter((r, i) => !r.archived && roundStatus(o, i) === 'kept'));
  if (kept.length) return kept.some((r) => r.built) ? 'Built' : 'Picked';
  const changed = options.some((o) => o.rounds.some((r, i) => !r.archived && roundStatus(o, i) === 'open' && sinceKeep(board, `${o.id}/${i + 1}`).kept));
  if (changed) return 'Picked, then changed';
  return options.some((o) => optionStatus(o) === 'open') ? 'Needs a pick' : '';
};

// The newest round still in play stays on a folded canvas. The board cover favors the most recent pick.
export const latestRound = (o) => o.rounds.findLastIndex((r, i) => !r.archived && roundStatus(o, i) !== 'cut');

export const leadRound = (o) => {
  const kept = o.rounds.findLastIndex((r, i) => !r.archived && roundStatus(o, i) === 'kept');
  if (kept >= 0) return kept;
  const latest = latestRound(o);
  return latest < 0 ? o.rounds.findLastIndex((r) => !r.archived) : latest;
};

// A tweak stays in its source's position. Round numbers and saved links never move.
export const orderedRounds = (o) => o.rounds.map((round, index) => ({ round, index }))
  .sort((a, b) => (a.round.slot ?? a.index + 1) - (b.round.slot ?? b.index + 1));

// What the canvas shows for a board: its rows, each round with its pick and
// whether it is on the canvas, and the counts for the bar. `showCut` puts cut
// rounds back; `unfolded` holds the ids of options whose earlier rounds are open.
// The time spent on an option across its finished rounds. A round counts its own
// time on the board's clock, and an equal share of the rest of its run.
export const timeSpent = (board, option) => {
  const all = board.options.flatMap((o) => o.rounds);
  return option.rounds.reduce((sum, round) => {
    const run = board.runs?.[round.run];
    if (!run) return sum;
    const own = all.filter((r) => r.run === round.run).reduce((ms, r) => ms + (r.took ?? 0), 0);
    return sum + (own > run.totalMs ? run.totalMs / run.count : (round.took ?? 0) + (run.totalMs - own) / run.count);
  }, 0);
};

export const inView = (cell, { mode, step, pins }) => {
  if (pins) return pins.has(cell?.id);
  if (!mode) return true;
  return mode === 'compare' ? cell?.step === step : mode === 'dir:' + cell?.direction;
};

export const canvasView = (board, view = {}) => {
  const { showCut = false, unfolded = new Set(), reveal, pins } = view;
  const options = board.options.filter((o) => !o.hidden);
  const cells = cellsOf(board.flow);
  const walkthroughs = view.mode === 'compare' || pins ? new Map() : walkthroughsOf(board, cells);
  const counts = { open: 0, kept: 0, cut: 0 };
  const kept = [];
  const counted = new Set();
  for (const o of options) {
    const cell = cells.get(o.id);
    if (!inView(cell, view)) continue;
    const walkthrough = walkthroughs.get(cell?.direction);
    if (walkthrough) {
      if (!counted.has(walkthrough.id) && o.rounds.some((r) => !r.archived)) {
        counted.add(walkthrough.id);
        counts[walkthrough.status ?? 'open'] += 1;
        if (walkthrough.status === 'kept') kept.push({ direction: walkthrough.id, name: walkthrough.name });
      }
      continue;
    }
    const pin = pins?.get(o.id);
    o.rounds.forEach((r, i) => {
      if (pin ? i + 1 !== pin : r.archived) return;
      const status = roundStatus(o, i);
      counts[status] += 1;
      if (status === 'kept') kept.push({ id: o.id, round: i + 1, name: o.name });
    });
  }
  // The old size threshold only folds ungrouped rounds. Never split a comparison.
  const folds = counts.open + counts.kept > 12;
  let revealed = null;
  const rows = options.map((o) => {
    const cell = cells.get(o.id);
    const walkthrough = walkthroughs.get(cell?.direction);
    const newest = walkthrough ? o.rounds.findLastIndex((r) => !r.archived) : latestRound(o);
    const pinned = pins?.get(o.id);
    const open = !pinned && unfolded.has(o.id);
    let early = 0;
    const rounds = orderedRounds(o).map(({ round, index: i }) => {
      const n = i + 1;
      const status = walkthrough ? 'open' : roundStatus(o, i);
      const earlier = round.archived || (cell && newest >= 0 && i !== newest && status !== 'cut') || (folds && !round.group && status === 'open' && i !== newest);
      if (earlier && !pinned) early++;
      let shown = earlier ? open : status !== 'cut' || showCut;
      if (walkthrough?.status === 'cut' && !showCut) shown = false;
      if (!shown && reveal === `${o.id}/${n}`) {
        revealed = reveal;
        shown = true;
      }
      if (pinned) shown = pinned === n;
      return { round, n, status, shown, sizes: shown ? roundSizes(board, o, i) : undefined };
    });
    return { option: o, cell, walkthrough, shown: rounds.some((r) => r.shown), early, unfolded: open, spent: timeSpent(board, o), rounds };
  });
  return { rows, counts, kept, revealed, walkthroughs };
};

// Writes each round's status onto the round, so an old board converts on its first pick.
const settle = (o) => {
  const all = o.rounds.map((_, i) => roundStatus(o, i));
  o.rounds.forEach((r, i) => {
    r.status = all[i];
  });
  delete o.status;
};

// The page refuses a board it cannot draw and keeps the last good one.
export const flaw = (board) => {
  if (!Array.isArray(board?.options)) return 'options must be a list';
  const sizes = Object.values(board.sizes ?? sizesDefault);
  if (sizes.length === 0 || sizes.some((size) => !Array.isArray(size) || !(size[0] > 0) || !(size[1] > 0))) return 'sizes needs at least one [width, height]';
  const ids = new Set();
  for (const o of board.options) {
    if (typeof o?.id !== 'string' || typeof o.name !== 'string') return 'each option needs an id and a name';
    if (ids.has(o.id)) return `option id ${o.id} is used twice`;
    ids.add(o.id);
    if (!Array.isArray(o.rounds) || o.rounds.length === 0) return `option ${o.id} needs at least one round`;
    if (o.rounds.some((round) => typeof round?.src !== 'string' || round.src === '')) return `option ${o.id} has a round without src`;
  }
  const issue = board.flow !== undefined && (flowProblem(board.flow) || routeProblem(board));
  if (issue) return issue;
  return board.plan === undefined ? null : planProblem(board.plan);
};

// Every problem `check` reports. `exists(rel)` says whether a file is in the board folder.
export const problems = (board, exists) => {
  const out = [];
  if (typeof board.title !== 'string' || board.title === '') out.push('title is missing');
  if (typeof board.brief !== 'string' || board.brief === '') out.push('brief is missing');
  if (board.system !== undefined && !validSystem(board.system, exists)) out.push(`Invalid system file: ${board.system}`);
  if (board.polish !== undefined && !polishSizes.includes(board.polish)) out.push('polish must be phone or desktop');
  if (board.sizes !== undefined && Object.keys(board.sizes).length === 0) out.push('sizes is empty');
  for (const [name, size] of Object.entries(board.sizes ?? {})) {
    const ok = Array.isArray(size) && size.length === 2 && size.every((n) => Number.isInteger(n) && n >= 40 && n <= largest);
    if (!ok) out.push(`size "${name}" must be [width, height] in whole pixels from 40 to ${largest}`);
  }
  if (!Array.isArray(board.options)) return [...out, 'options must be a list'];
  const unplanned = board.plan === undefined ? null : planProblem(board.plan);
  if (unplanned) out.push(unplanned);
  const flowIssue = board.flow !== undefined && (flowProblem(board.flow) || routeProblem(board));
  if (flowIssue) out.push(flowIssue);
  if (board.runs !== undefined && !Array.isArray(board.runs)) out.push('runs must be a list');
  if (Array.isArray(board.runs)) board.runs.forEach((run, i) => {
    const issue = runProblem(run);
    if (issue) out.push(`run ${i + 1}: ${issue}`);
  });
  const seen = new Set();
  for (const o of board.options) {
    const at = `option ${o.id ?? '(no id)'}`;
    if (typeof o.id !== 'string' || !idPattern.test(o.id)) out.push(`${at}: id must be a short string such as "01"`);
    if (seen.has(o.id)) out.push(`${at}: id is used twice`);
    seen.add(o.id);
    if (typeof o.name !== 'string' || o.name === '') out.push(`${at}: name is missing`);
    if (typeof o.axis !== 'string' || o.axis === '') out.push(`${at}: axis is missing`);
    if (o.status !== undefined && !statuses.includes(o.status)) out.push(`${at}: status must be open, kept or cut`);
    if (o.holds !== undefined && (!Array.isArray(o.holds) || !o.holds.every(short))) out.push(`${at}: holds must be a list of short lines`);
    if (o.hidden !== undefined && typeof o.hidden !== 'boolean') out.push(`${at}: hidden must be true or false`);
    if (o.kind !== undefined && !kinds.includes(o.kind)) out.push(`${at}: kind must be ${kinds.join(' or ')}`);
    if (o.kind === 'system' && board.options.filter((x) => x.kind === 'system').length > 1) out.push(`${at}: a board has one system row`);
    if (o.source !== undefined && !resolveRound(board, o.source)) out.push(`${at}: source must name a round such as "01/2"`);
    if (!Array.isArray(o.rounds) || o.rounds.length === 0) {
      out.push(`${at}: needs at least one round`);
      continue;
    }
    const sources = new Map();
    o.rounds.forEach((r, i) => {
      if (r.from !== undefined) {
        const base = resolveRound(board, r.from);
        if (!base || (base.option === o && base.index >= i)) out.push(`${at}, round ${i + 1}: invalid source round`);
      }
      if (r.group !== undefined && !validGroup(r.group)) out.push(`${at}, round ${i + 1}: invalid comparison ID`);
      if (r.slot !== undefined && (!Number.isInteger(r.slot) || r.slot < 1 || r.slot > i)) out.push(`${at}, round ${i + 1}: invalid original position`);
      for (const key of ['polish', 'archived']) {
        if (r[key] !== undefined && typeof r[key] !== 'boolean') out.push(`${at}, round ${i + 1}: ${key} must be true or false`);
      }
      if (r.run !== undefined && (!Number.isInteger(r.run) || !board.runs?.[r.run])) out.push(`${at}, round ${i + 1}: missing run`);
      if (r.built !== undefined && (typeof r.built !== 'object' || (r.built?.url !== undefined && !webUrl(r.built.url)))) out.push(`${at}, round ${i + 1}: built needs the address of the real page`);
      if (r.asked !== undefined && text(r.asked) === '') out.push(`${at}, round ${i + 1}: asked must be the words of the request`);
      const quotes = r.said ?? [];
      if (!Array.isArray(quotes) || quotes.some((q) => typeof q !== 'string' || q === '')) out.push(`${at}, round ${i + 1}: said must be a list of quotes`);
      if (r.status !== undefined && !statuses.includes(r.status)) out.push(`${at}, round ${i + 1}: status must be open, kept or cut`);
      const why = srcProblem(r.src, exists, sources.get(r.src));
      if (why) out.push(`${at}, round ${i + 1}: ${why}`);
      else sources.set(r.src, i + 1);
    });
  }
  for (const id of new Set((board.log ?? []).map((entry) => entry.id))) {
    if (!seen.has(id)) out.push(`option ${id} has a pick on record but is gone from options`);
  }
  return out;
};

const planProblem = (plan) => {
  const options = plan?.options;
  if (!Number.isSafeInteger(plan?.at) || !Array.isArray(options) || !options.length || options.length > 8) return 'plan needs a start time and one to eight options';
  if (new Set(options.map((o) => o?.id)).size !== options.length) return 'plan uses an option id twice';
  if (plan.order !== undefined && (!Array.isArray(plan.order) || plan.order.length > 8 || new Set(plan.order).size !== plan.order.length
    || plan.order.some((id) => typeof id !== 'string' || !idPattern.test(id)) || options.some((o) => !plan.order.includes(o?.id)))) return 'Invalid plan order';
  const bad = options.some((o) => typeof o?.id !== 'string' || !idPattern.test(o.id) || text(o.name) === '' || text(o.axis) === '');
  return bad ? 'plan needs a short id, a name and an axis for each option' : null;
};

const validSystem = (file, exists) => typeof file === 'string' && safeRel(file) && exists(file);

const srcProblem = (src, exists, used) => {
  if (typeof src !== 'string' || src === '') return 'src is missing';
  if (remote(src)) return null;
  if (!safeRel(filePart(src))) return 'src must be a path inside the board folder';
  if (!exists(filePart(src))) return `${filePart(src)} is missing or is not a file`;
  if (used) return `${src} already belongs to round ${used}. Use a new file for this revision.`;
  return null;
};

const webUrl = (value) => typeof value === 'string' && value.length <= 2000 && remote(value) && URL.canParse(value);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const find = (board, id) => board.options.find((o) => o.id === id);
const validGroup = (group) => typeof group === 'string' && idPattern.test(group);

export const resolveRound = (board, ref) => {
  const [id, n, extra] = typeof ref === 'string' ? ref.split('/') : [];
  if (extra !== undefined || !/^[1-9]\d*$/.test(n)) return;
  const option = find(board, id);
  const round = option?.rounds?.[n - 1];
  if (round) return { option, round, index: n - 1 };
};

// Rechecked under the board lock. A stale selection can never replace a newer edit.
export const staleTarget = (board, ref) => {
  const { option, round, index } = resolveRound(board, ref) ?? {};
  const latest = round && latestRound(option);
  const sibling = round?.group && round.group === option.rounds[latest]?.group && !cellsOf(board.flow).has(option.id);
  if (!round || option.hidden || option.kind === 'system' || round.archived || roundStatus(option, index) === 'cut' || (latest !== index && !sibling)) {
    return `${ref} is no longer current. Select the frame again.`;
  }
  return null;
};

// A route pins revisions without changing a pick, archiving siblings or moving a step.
// Joining by step ID keeps the order current even when a new step needs a decision.
export const routeOf = (board) => {
  if (!board.flow || !board.route) return [];
  const { steps, directions } = board.flow;
  const pins = new Map(board.route.pins.map((pin) => [pin.step, pin]));
  return steps.map((step, i) => {
    const choice = pins.get(step.id);
    const direction = choice?.direction ?? board.route.direction;
    const ref = choice?.ref;
    const found = resolveRound(board, ref);
    const valid = found && !found.option.hidden && found.option.id === step.frames[direction] && roundStatus(found.option, found.index) !== 'cut';
    return { step: step.id, name: [step.name, step.state].filter(Boolean).join(' · '), direction,
      label: directions.find((d) => d.id === direction)?.name, ref: valid ? ref : null,
      src: valid ? found.round.src : null, next: step.actions === undefined ? steps[i + 1]?.id ?? null : null,
      actions: step.actions };
  });
};

const saveRoute = (board, { direction, exceptions = {} }) => {
  const flow = board.flow;
  if (!flow) return 'Reserve the flow first.';
  if (!exceptions || Array.isArray(exceptions) || typeof exceptions !== 'object') return 'Give exceptions as step and direction pairs.';
  const known = (key) => flow.directions.some((d) => d.id === key);
  if (!known(direction)) return `Unknown direction ${direction}.`;
  for (const [id, key] of Object.entries(exceptions)) {
    if (!flow.steps.some((s) => s.id === id) || !known(key)) return `Check the exception ${id}=${key}.`;
  }
  const pins = flow.steps.map((step) => {
    const key = Object.hasOwn(exceptions, step.id) ? exceptions[step.id] : direction;
    const o = find(board, step.frames[key]);
    const index = o && !o.hidden ? latestRound(o) : -1;
    return { step: step.id, direction: key, ref: index === -1 ? null : `${o.id}/${index + 1}` };
  });
  board.route = { direction, pins };
  return null;
};

// How many rounds led to this one without a Keep, and whether they started from one.
// A batch of alternatives starts a new count and needs a new pick.
export const sinceKeep = (board, ref) => {
  const seen = new Set();
  let at = resolveRound(board, ref);
  while (at && !seen.has(at.round)) {
    if (roundStatus(at.option, at.index) === 'kept') return { tries: seen.size, kept: true };
    seen.add(at.round);
    const { from, group } = at.round;
    if (group && from && board.options.some((o) => o.rounds.some((r) => r !== at.round && r.group === group && r.from === from))) break;
    at = resolveRound(board, from);
  }
  return { tries: seen.size, kept: false };
};

const lists = ['skills', 'agents', 'tools', 'guides', 'passed', 'failed', 'skipped'];
const counts = ['firstMs', 'allMs', 'totalMs', 'input', 'cached', 'output', 'buildTokens'];
const fields = new Set([...lists, ...counts, 'model', 'costUsd', 'count', 'historical']);
const short = (value) => text(value) !== '' && value.length <= 140 && !/[\r\n]/.test(value);
const runProblem = (run) => {
  if (!Array.isArray(run?.tools) || !run.tools.length) return 'List the tools used';
  for (const key of Object.keys(run)) if (!fields.has(key)) return `Unknown report field: ${key}`;
  for (const key of lists) {
    const list = run[key];
    if (list !== undefined && (!Array.isArray(list) || list.length > 20 || !list.every(short))) return `${key} needs short descriptions`;
  }
  if (run.model !== undefined && !short(run.model)) return 'Use a short model name';
  if (!Number.isSafeInteger(run.count) || run.count < 1 || typeof run.historical !== 'boolean') return 'Invalid run scope';
  for (const key of counts) {
    if (run[key] !== undefined && (!Number.isSafeInteger(run[key]) || run[key] < 0)) return `Invalid ${key}`;
  }
  if (!(run.firstMs <= run.allMs && run.allMs <= run.totalMs)) return 'Expected firstMs, allMs and totalMs in order';
  if (run.cached !== undefined && !(run.cached <= run.input)) return 'Cached tokens must be part of input';
  if (run.buildTokens !== undefined && !(run.buildTokens <= run.input + run.output)) return 'Build tokens must be part of total usage';
  if (run.costUsd !== undefined && (!Number.isFinite(run.costUsd) || run.costUsd < 0)) return 'Invalid costUsd';
  return null;
};

// One run can produce several options. References are explicit so another agent's
// new round cannot silently inherit the report or inflate its timings.
const report = (board, { refs, start, data }, exists) => {
  if (!Array.isArray(refs) || !refs.length || new Set(refs).size !== refs.length) return 'Name each round once, e.g. 01/1,02/1';
  const rounds = [];
  for (const ref of refs) {
    const round = resolveRound(board, ref)?.round;
    if (!round) return `No round ${ref}`;
    if (round.run !== undefined) return `Already reported: ${ref}`;
    rounds.push(round);
  }
  const run = { ...data, count: refs.length, historical: start === undefined };
  if (!run.historical) {
    if (!Number.isSafeInteger(start) || start < 1) return 'Use the timestamp from start';
    const times = rounds.map((r) => r.addedAt - start);
    run.firstMs = Math.min(...times);
    run.allMs = Math.max(...times);
    run.totalMs = Date.now() - start;
  }
  const issue = runProblem(run) ?? problems(board, exists)[0];
  if (issue) return issue;
  // Accept older clients' reports without saving their price estimates.
  delete run.costUsd;
  board.runs ??= [];
  for (const r of rounds) {
    r.run = board.runs.length;
    delete r.draft;
  }
  board.runs.push(run);
  // The batch is over, so nothing it planned is still coming.
  if (!run.historical && board.plan?.order?.some((id) => refs.some((ref) => ref.startsWith(`${id}/`)))) delete board.plan;
  return null;
};

// A revision takes its source's place. A fresh group starts a separate comparison,
// even when two batches branch from the same source.
const appendRound = (board, option, { src, note, from, group, asked }, exists) => {
  const why = srcProblem(src, exists, option.rounds.findIndex((r) => r.src === src) + 1);
  if (why) return why;
  if (group !== undefined && !validGroup(group)) return 'Use a short comparison ID such as the start timestamp.';
  const next = { src, note: text(note), status: 'open', addedAt: Date.now() };
  if (group) next.group = group;
  if (text(asked)) next.asked = text(asked);
  if (from !== undefined) {
    const base = resolveRound(board, from);
    if (!base) return `No round ${from}`;
    if (option.rounds.length && base.option !== option) return 'Revise a round of the same option.';
    next.from = from;
    if (!group && base.option === option) {
      next.slot = base.round.slot ?? base.index + 1;
      if (base.round.group) next.group = base.round.group;
      if (board.polish && (base.round.polish || roundStatus(option, base.index) === 'kept')) next.polish = true;
    }
    if (base.option === option || !cellsOf(board.flow).has(option.id)) base.round.archived = true;
  }
  settle(option);
  option.rounds.push(next);
  return null;
};

// Each edit changes `board` in place and returns null, or returns why it cannot.
// The page sends pick and comment; mock.mjs sends the rest.
export const edits = {
  report,
  flow: saveFlow,
  route: saveRoute,
  pick: (board, { id, round, status }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    if (!statuses.includes(status)) return 'status must be open, kept or cut';
    const at = round ?? o.rounds.length;
    if (!o.rounds[at - 1]) return `Option ${id} has no round ${round}`;
    settle(o);
    o.rounds[at - 1].status = status;
    board.log = [...(board.log ?? []), { at: new Date().toISOString(), id, round: at, status }].slice(-200);
    return null;
  },

  walkthrough: (board, input) => {
    const { direction, status } = input ?? {};
    const item = walkthroughsOf(board).get(direction);
    if (!item) return 'Walkthrough unavailable.';
    if (!statuses.includes(status)) return 'status must be open, kept or cut';
    board.flow = { ...board.flow, directions: board.flow.directions.map((d) => d === item ? { ...d, status } : d) };
    return null;
  },

  comment: (board, { id, round, text: words }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    const r = o.rounds[(round ?? o.rounds.length) - 1];
    if (!r) return `Option ${id} has no round ${round}`;
    const said = text(words);
    if (said === '') return 'The comment is empty';
    if (said.length > commentMax) return `The comment is over ${commentMax} characters`;
    r.said = [...(r.said ?? []), said];
    return null;
  },

  // With no round, keep marks the latest round, and cut or open marks every round.
  status: (board, { id, round, status }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    if (!statuses.includes(status)) return 'status must be open, kept or cut';
    if (round !== undefined && !o.rounds[round - 1]) return `Option ${id} has no round ${round}`;
    settle(o);
    const picked = round !== undefined ? [o.rounds[round - 1]] : status === 'kept' ? [o.rounds.at(-1)] : o.rounds;
    for (const r of picked) r.status = status;
    return null;
  },

  choose: (board, { ref }) => {
    const chosen = resolveRound(board, ref);
    if (!chosen) return `No round ${ref}`;
    const { option, round, index } = chosen;
    if (round.group && !cellsOf(board.flow).has(option.id)) {
      for (const o of board.options) {
        for (const r of o.rounds) if (r.group === round.group && r !== round) r.archived = true;
      }
    }
    delete round.archived;
    return edits.pick(board, { id: option.id, round: index + 1, status: 'kept' });
  },

  tablet: (board) => {
    if (board.sizes) board.sizes.tablet ??= sizesDefault.tablet;
    return null;
  },

  // Names the options about to be made, so the board can hold their places. None clears it.
  plan: (board, { options }) => {
    if (options === undefined) {
      delete board.plan;
      return null;
    }
    const plan = { at: Date.now(), options };
    const why = planProblem(plan);
    if (why) return why;
    const taken = options.find(({ id }) => find(board, id));
    if (taken) return `Option ${taken.id} already exists`;
    plan.options = options.map(({ id, name, axis }) => ({ id, name: text(name), axis: text(axis) }));
    plan.order = options.map((o) => o.id);
    board.plan = plan;
    return null;
  },

  add: (board, { id, name, axis, kind, source, ...input }, exists) => {
    if (typeof id !== 'string' || !idPattern.test(id)) return 'id must be a short string such as "01"';
    if (find(board, id)) return `Option ${id} already exists`;
    if (text(name) === '') return 'name is missing';
    if (text(axis) === '') return 'axis is missing';
    if (kind !== undefined && !kinds.includes(kind)) return `kind must be ${kinds.join(' or ')}`;
    if (kind === 'system' && cellsOf(board.flow).has(id)) return 'Keep the system row outside the flow.';
    if (kind === 'system' && board.options.some((o) => o.kind === 'system')) return 'This board already has a system row.';
    if (source !== undefined && !resolveRound(board, source)) return `No round ${source}`;
    const option = { id, name: text(name), axis: text(axis), note: '', rounds: [] };
    if (kind) option.kind = kind;
    if (source) option.source = source;
    const held = resolveRound(board, input.from)?.option.holds;
    if (held?.length) option.holds = [...held];
    const why = appendRound(board, option, input, exists);
    if (why) return why;
    // The system row leads, above the options it was drawn from.
    if (kind === 'system') board.options.unshift(option);
    else {
      const order = board.plan?.order ?? [];
      const at = order.indexOf(id);
      const before = at < 0 ? -1 : board.options.findIndex((o) => order.indexOf(o.id) > at);
      board.options.splice(before < 0 ? board.options.length : before, 0, option);
    }
    if (board.plan?.options.some((pending) => pending.id === id)) {
      // It lands as a first pass. finish says when it is done.
      if (!kind) Object.assign(option.rounds[0], { draft: true, took: Date.now() - board.plan.at });
      const options = board.plan.options.filter((o) => o.id !== id);
      if (options.length) board.plan = { ...board.plan, at: Date.now(), options };
      else delete board.plan;
    }
    return null;
  },

  round: (board, { id, ...input }, exists) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    const frame = cellsOf(board.flow).has(id);
    if (frame && !input.from) return 'Revise a saved frame with --from and its current revision.';
    const expected = input.expect ?? (frame ? input.from : undefined);
    if (expected !== undefined) {
      const why = staleTarget(board, expected);
      if (expected !== input.from || resolveRound(board, expected)?.option !== o) return 'Revise only the selected frame and revision.';
      if (why) return why;
    }
    return appendRound(board, o, input, exists);
  },

  note: (board, { id, text: words }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    const add = text(words);
    if (add === '') return 'The note is empty';
    o.note = [text(o.note), add].filter(Boolean).join(' ');
    return null;
  },

  // What the reviewer liked and every later round must keep.
  hold: (board, { id, text: words, drop }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    const holds = o.holds ?? [];
    if (drop !== undefined) {
      if (!holds[drop - 1]) return `Option ${id} has no hold ${drop}`;
      o.holds = holds.filter((_, i) => i !== drop - 1);
      return null;
    }
    const held = text(words);
    if (!short(held)) return 'Hold one short line, up to 140 characters';
    if (holds.includes(held)) return null;
    if (holds.length === 6) return 'Six holds is the limit. Drop one first.';
    o.holds = [...holds, held];
    return null;
  },

  // The live route and its checkout stay local. The saved mock remains the reference.
  built: (board, { ref, url, drop, source }) => {
    const at = resolveRound(board, ref);
    if (!at) return `No round ${ref}`;
    if (drop) {
      delete at.round.built;
      return null;
    }
    if (roundStatus(at.option, at.index) !== 'kept') return `${ref} is not kept. Use keep or choose first.`;
    if (url !== undefined && !webUrl(url)) return 'Use the full address of the real page, such as http://localhost:3000/pricing';
    at.round.built = { at: new Date().toISOString(), ...(url && { url }), ...(url && source && { source }) };
    return null;
  },

  system: (board, { file }, exists) => {
    if (!validSystem(file, exists)) return 'Choose an existing system file inside the board folder.';
    board.system = file;
    return null;
  },

  brief: (board, { text: words }) => {
    const brief = text(words);
    if (brief === '') return 'The brief is empty';
    board.brief = brief;
    return null;
  },

  hide: (board, { id, hidden }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    if (hidden) o.hidden = true;
    else delete o.hidden;
    return null;
  },
};

// GET and save responses expose the same review fields.
export const preview = ({ title, sizes, polish, options, flow }, { comments = true } = {}) => ({
  title, sizes, polish,
  ...(flow ? { flow: publicFlow(flow, new Set(options.filter((o) => !o.hidden).map((o) => o.id))) } : {}),
  options: options.filter((o) => !o.hidden).map((o) => ({
    id: o.id, name: o.name, axis: o.axis, ...(o.kind && { kind: o.kind }),
    rounds: o.rounds.map(({ src, note, said, polish, archived, group, slot, draft }, i) => ({
      src, note, draft, ...(comments ? { said } : {}), polish, archived, slot, group: group ? true : undefined, status: roundStatus(o, i),
    })),
  })),
});
