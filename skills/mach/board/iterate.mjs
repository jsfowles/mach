// One run of Iterate per board: what the reviewer sent, the chat that picks it up
// and the short notes it posts back. The hub is the only writer.
import { spawn } from 'node:child_process';
import { accessSync, constants, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changeRunners, runners } from './registry.mjs';
import { commentMax, resolveRound, roundStatus, runPhase } from './shape.mjs';

const mock = join(dirname(fileURLToPath(import.meta.url)), 'mock.mjs');
// A dot file is never served, exported or shared.
const fileOf = (dir) => join(dir, '.iterate.json');
// How long a queued Codex message may take to be picked up.
const patience = 90000;
const noteMax = 140;
const threadPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const readRun = (dir) => {
  try {
    return JSON.parse(readFileSync(fileOf(dir), 'utf8'));
  } catch {
    return null;
  }
};
const saveRun = (dir, run) => {
  const tmp = `${fileOf(dir)}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(run, null, 2)}\n`);
  renameSync(tmp, fileOf(dir));
  return run;
};

// Codex does not wake when a background command ends, so the hub queues it a
// message instead. Only the CLI saves where Codex is. It never comes over HTTP.
export const codexThread = () => process.env.CODEX_THREAD_ID;
export const saveCodex = async (dir) => {
  const thread = codexThread();
  if (!threadPattern.test(thread)) throw new Error('This Codex chat has no valid thread ID.');
  const bin = (process.env.PATH ?? '').split(delimiter).filter(Boolean).map((at) => join(at, 'codex')).find((file) => {
    try {
      accessSync(file, constants.X_OK);
      return statSync(file).isFile();
    } catch {
      return false;
    }
  });
  if (!bin) throw new Error('Cannot find the codex command.');
  await changeRunners((list) => { list[dir] = { thread, bin }; });
};
// Another chat took over the board.
export const dropCodex = (dir) => runners()[dir] && changeRunners((list) => { delete list[dir]; });
const wakeCodex = (dir) => {
  const { thread, bin } = runners()[dir] ?? {};
  if (!thread) return false;
  const message = `The reviewer pressed Iterate on the Mach board at ${dir}. Run this first, then follow what it prints: node "${mock}" wait "${dir}" --now`;
  const child = spawn(bin, ['queue', '--thread', thread, '--message', message], { stdio: 'ignore' });
  child.on('error', () => {});
  return true;
};

// Chats waiting for a request, newest last.
const waiting = new Map();
const line = (dir) => waiting.get(dir) ?? [];

const claim = (dir, run) => saveRun(dir, { ...run, state: 'working', news: Date.now() });

// Holds a chat's request open until the reviewer presses Start.
export const hold = (dir, res, changed) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  const run = readRun(dir);
  if (run?.state === 'waiting') {
    res.end(JSON.stringify(claim(dir, run)));
    return changed();
  }
  res.write('\n');
  const ping = setInterval(() => res.write('\n'), 25000);
  waiting.set(dir, [...line(dir), res]);
  res.on('close', () => {
    clearInterval(ping);
    waiting.set(dir, line(dir).filter((other) => other !== res));
  });
};

const oneLine = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
const gone = 'The reviewer cancelled this run. Stop now and leave the finished rounds as they are.';

// Each returns a run, or the reason it cannot.
const ops = {
  start: (dir, { refs, note = '' }, board) => {
    if (['waiting', 'working'].includes(runPhase(readRun(dir)))) return 'This board is already iterating.';
    if (!Array.isArray(refs) || !refs.length || refs.length > 20 || new Set(refs).size !== refs.length) return 'Keep a round first.';
    if (typeof note !== 'string' || note.length > commentMax) return `The note is over ${commentMax} characters.`;
    const sent = [];
    for (const ref of refs) {
      const { option, round, index } = resolveRound(board, ref) ?? {};
      if (!round || option.hidden || round.archived || roundStatus(option, index) !== 'kept') return 'Your picks changed. Check the list and press Start again.';
      // Keep the comments as they are now. Later ones wait for the next run.
      sent.push({ ref, name: option.name, src: round.src, said: round.said ?? [] });
    }
    const at = Date.now();
    const run = { state: 'waiting', at, until: at, refs: sent, note: note.trim(), steps: [] };
    const chat = line(dir).at(-1);
    if (chat) {
      const taken = claim(dir, run);
      chat.end(JSON.stringify(taken));
      return taken;
    }
    if (wakeCodex(dir)) run.until = at + patience;
    return saveRun(dir, run);
  },
  take: (dir) => {
    const run = readRun(dir);
    return run?.state === 'waiting' ? claim(dir, run) : 'No request is waiting.';
  },
  say: (dir, { text, on, failed }) => {
    const run = readRun(dir);
    if (run?.state === 'cancelled') return gone;
    if (run?.state !== 'working') return 'No run is open on this board.';
    const words = oneLine(text);
    if (!words || words.length > noteMax) return `Use one short line, up to ${noteMax} characters.`;
    if (on !== undefined && !run.refs.some((r) => r.ref === on)) return `${on} is not part of this run. Use ${run.refs.map((r) => r.ref).join(' or ')}.`;
    const news = Date.now();
    return saveRun(dir, { ...run, state: failed ? 'failed' : 'working', news, steps: [...run.steps, { at: news, text: words, on }].slice(-60) });
  },
  done: (dir) => {
    const run = readRun(dir);
    if (run?.state === 'cancelled') return gone;
    return run?.state === 'working' ? saveRun(dir, { ...run, state: 'done', news: Date.now() }) : 'No run is open on this board.';
  },
  cancel: (dir) => {
    const run = readRun(dir);
    return ['waiting', 'working'].includes(run?.state) ? saveRun(dir, { ...run, state: 'cancelled' }) : 'No run is open on this board.';
  },
  // The reviewer has seen how it ended.
  close: (dir) => {
    const run = readRun(dir);
    if (!run || ['waiting', 'working'].includes(runPhase(run))) return 'Nothing to close.';
    return saveRun(dir, { ...run, state: 'closed' });
  },
};

export const act = (dir, { op, ...input }, board) => (Object.hasOwn(ops, op) ? ops[op](dir, input, board) : `Unknown step ${op}`);
