// The rules for board.json, shared by the server, the page and mock.mjs.

export const statuses = ['open', 'kept', 'cut'];
export const sizesDefault = { phone: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };
export const idPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/;
export const commentMax = 2000;
// The scales the hub takes still pictures at, the tallest a frame grows with
// Full pages on, and the largest width or height a board's size may have.
export const stillScales = [0.25, 0.5, 1, 2];
export const tallest = 20000;
export const largest = 8000;

export const remote = (src) => /^https?:\/\//.test(src);
export const filePart = (src) => src.split(/[?#]/)[0];
export const safeRel = (rel) => rel !== '' && rel.split('/').every((part) => part !== '' && !part.startsWith('.'));
export const pageUrl = (src, base) => {
  if (remote(src)) return src;
  const path = filePart(src);
  return `${base}f/${path.split('/').map(encodeURIComponent).join('/')}${src.slice(path.length)}`;
};

// Keep and cut live on each round. A board from before that carries one status on
// the option: kept meant its latest round, cut meant all of them.
export const roundStatus = (o, i) => o.rounds[i].status ?? (o.status === 'cut' ? 'cut' : o.status === 'kept' && i === o.rounds.length - 1 ? 'kept' : 'open');

// An option is kept when any round is, and cut when every round is.
export const optionStatus = (o) => {
  const all = o.rounds.map((_, i) => roundStatus(o, i));
  if (all.includes('kept')) return 'kept';
  return all.every((status) => status === 'cut') ? 'cut' : 'open';
};

// QA follows the latest revision. The board cover favors the most recent pick.
export const latestRound = (o) => o.rounds.findLastIndex((_, i) => roundStatus(o, i) !== 'cut');

export const leadRound = (o) => {
  const kept = o.rounds.findLastIndex((_, i) => roundStatus(o, i) === 'kept');
  if (kept >= 0) return kept;
  const latest = latestRound(o);
  return latest < 0 ? o.rounds.length - 1 : latest;
};

// What the canvas shows for a board: its rows, each round with its pick and
// whether it is on the canvas, and the counts for the bar. `showCut` puts cut
// rounds back; `unfolded` holds the ids of options whose earlier rounds are open.
export const canvasView = (board, { showCut = false, unfolded = new Set() } = {}) => {
  const options = board.options.filter((o) => !o.hidden);
  const picks = options.map((o) => o.rounds.map((_, i) => roundStatus(o, i)));
  const counts = { open: 0, kept: 0, cut: 0 };
  for (const status of picks.flat()) counts[status] += 1;
  // Past 12 rounds on the canvas, an option folds down to its kept rounds and its newest.
  const folds = counts.open + counts.kept > 12;
  const rows = options.map((o, n) => {
    const all = picks[n];
    const newest = all.findLastIndex((status) => status !== 'cut');
    const early = (status, i) => folds && status === 'open' && i !== newest;
    const open = unfolded.has(o.id);
    return {
      option: o,
      shown: showCut || newest >= 0,
      early: all.filter(early).length,
      unfolded: open,
      rounds: o.rounds.map((round, i) => ({
        round,
        n: i + 1,
        status: all[i],
        shown: (all[i] !== 'cut' || showCut) && (open || !early(all[i], i)),
      })),
    };
  });
  return { rows, counts };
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
  return null;
};

// Every problem `check` reports. `exists(rel)` says whether a file is in the board folder.
export const problems = (board, exists) => {
  const out = [];
  if (typeof board.title !== 'string' || board.title === '') out.push('title is missing');
  if (typeof board.brief !== 'string' || board.brief === '') out.push('brief is missing');
  if (board.system !== undefined && !validSystem(board.system, exists)) out.push(`Invalid system file: ${board.system}`);
  if (board.sizes !== undefined && Object.keys(board.sizes).length === 0) out.push('sizes is empty');
  for (const [name, size] of Object.entries(board.sizes ?? {})) {
    const ok = Array.isArray(size) && size.length === 2 && size.every((n) => Number.isInteger(n) && n >= 40 && n <= largest);
    if (!ok) out.push(`size "${name}" must be [width, height] in whole pixels from 40 to ${largest}`);
  }
  if (!Array.isArray(board.options)) return [...out, 'options must be a list'];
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
    if (o.hidden !== undefined && typeof o.hidden !== 'boolean') out.push(`${at}: hidden must be true or false`);
    if (!Array.isArray(o.rounds) || o.rounds.length === 0) {
      out.push(`${at}: needs at least one round`);
      continue;
    }
    const sources = new Map();
    o.rounds.forEach((r, i) => {
      if (r.run !== undefined && (!Number.isInteger(r.run) || !board.runs?.[r.run])) out.push(`${at}, round ${i + 1}: missing run`);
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

const validSystem = (file, exists) => typeof file === 'string' && safeRel(file) && exists(file);

const srcProblem = (src, exists, used) => {
  if (typeof src !== 'string' || src === '') return 'src is missing';
  if (remote(src)) return null;
  if (!safeRel(filePart(src))) return 'src must be a path inside the board folder';
  if (!exists(filePart(src))) return `${filePart(src)} is missing or is not a file`;
  if (used) return `${src} already belongs to round ${used}. Use a new file for this revision.`;
  return null;
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const find = (board, id) => board.options.find((o) => o.id === id);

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
    const [id, n, extra] = typeof ref === 'string' ? ref.split('/') : [];
    const round = find(board, id)?.rounds[n - 1];
    if (extra !== undefined || !/^[1-9]\d*$/.test(n) || !round) return `No round ${ref}`;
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
  for (const r of rounds) r.run = board.runs.length;
  board.runs.push(run);
  return null;
};

// Each edit changes `board` in place and returns null, or returns why it cannot.
// The page sends pick and comment; mock.mjs sends the rest.
export const edits = {
  report,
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

  add: (board, { id, name, axis, src, note }, exists) => {
    if (typeof id !== 'string' || !idPattern.test(id)) return 'id must be a short string such as "01"';
    if (find(board, id)) return `Option ${id} already exists`;
    if (text(name) === '') return 'name is missing';
    if (text(axis) === '') return 'axis is missing';
    const why = srcProblem(src, exists);
    if (why) return why;
    board.options.push({ id, name: text(name), axis: text(axis), note: '', rounds: [{ src, note: text(note), status: 'open', addedAt: Date.now() }] });
    return null;
  },

  round: (board, { id, src, note }, exists) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    const why = srcProblem(src, exists, o.rounds.findIndex((r) => r.src === src) + 1);
    if (why) return why;
    settle(o);
    o.rounds.push({ src, note: text(note), status: 'open', addedAt: Date.now() });
    return null;
  },

  note: (board, { id, text: words }) => {
    const o = find(board, id);
    if (!o) return `No option ${id}`;
    const add = text(words);
    if (add === '') return 'The note is empty';
    o.note = [text(o.note), add].filter(Boolean).join(' ');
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
