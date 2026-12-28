// Text edits on declared HTML fields. Arbitrary pages still use ordinary rounds.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { iterationEdit } from './iterate.mjs';
import { cellsOf, edits, fieldKey, filePart, idPattern, remote, resolveRound, safeRel, staleTarget } from './shape.mjs';
import { changeBoard, readBoard } from './store.mjs';

const check = (ok, message) => {
  if (!ok) throw new Error(message);
};
const htmlOf = (root, src) => {
  const file = filePart(src);
  check(!remote(src) && safeRel(file) && /\.html?$/i.test(file) && realpathSync(join(root, file)).startsWith(realpathSync(root) + sep),
    'Use a local HTML template inside the board.');
  return readFileSync(join(root, file), 'utf8');
};
const version = (html) => createHash('sha256').update(html).digest('hex');
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const plain = (text) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

// Only literal text leaves are editable. Skip examples in comments, scripts and styles.
// Match the complete opening tag so a quoted value cannot introduce a second field.
const slots = (html) => {
  const out = new Map();
  const tags = /<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<([a-z][\w-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  for (const match of html.matchAll(tags)) {
    const [, , tag, attrs] = match;
    if (!attrs?.includes('data-field')) continue;
    const keys = {};
    for (const attr of attrs.matchAll(/"[^"]*"|'[^']*'|\sdata-(part|field)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      if (!attr[1]) continue;
      check(!Object.hasOwn(keys, attr[1]), 'Duplicate field attribute.');
      keys[attr[1]] = attr[2] ?? attr[3];
    }
    if (!keys.field) continue;
    const key = `${keys.part}.${keys.field}`;
    const at = match.index + match[0].length;
    const end = html.indexOf('<', at);
    check(keys.part && fieldKey(key) && !out.has(key), `Use a unique data-part and data-field pair. Check ${key}.`);
    check(end >= at && html.startsWith(`</${tag}>`, end), `${key} must contain plain text only.`);
    out.set(key, { at, end, text: plain(html.slice(at, end)) });
  }
  check(out.size, 'No declared text fields. Use a frame revision for this page.');
  return out;
};

const render = (html, changes) => {
  const fields = slots(html);
  for (const [key, value] of Object.entries(changes)) {
    check(fields.has(key), `No field ${key} on this page.`);
    check(typeof value === 'string' && value.length <= 2000, `Use up to 2,000 characters for ${key}.`);
  }
  let page = html;
  for (const [key, { at, end }] of [...fields].reverse()) {
    if (Object.hasOwn(changes, key)) page = page.slice(0, at) + escape(changes[key]) + page.slice(end);
  }
  return page;
};

export const fieldsFor = async (root, ref, key) => {
  const board = await readBoard(root);
  const found = resolveRound(board, ref);
  check(found && !found.option.hidden, `No visible round ${ref}.`);
  const fields = slots(htmlOf(root, found.round.src));
  check(!key || fields.has(key), `No field ${key} on ${ref}.`);
  return { ref, version: found.round.part?.version, fields: Object.fromEntries([...fields].filter(([name]) => !key || key === name).map(([name, field]) => [name, field.text])) };
};

const compose = (root, board, { template, frames, directions = {}, states = {} }) => {
  check(typeof template === 'string' && Array.isArray(frames) && frames.length && new Set(frames).size === frames.length,
    'Give a template and a list of unique reserved frame IDs.');
  const html = htmlOf(root, template);
  const base = { template, version: version(html) };
  const cells = cellsOf(board.flow);
  return frames.map((id) => {
    const cell = cells.get(id);
    check(cell && !board.options.some((o) => o.id === id), `Reserve an empty position for ${id} first.`);
    const { state } = board.flow.steps[cell.row - 1];
    const changes = { ...(Object.hasOwn(directions, cell.direction) ? directions[cell.direction] : {}),
      ...(state && Object.hasOwn(states, state) ? states[state] : {}) };
    const page = render(html, changes);
    return { id, name: cell.name, axis: board.flow.directions[cell.col - 1].name, page, src: template, part: { ...base, changes } };
  });
};

const revise = (root, board, { refs, key, value, undo, asked }) => {
  check(refs.length && new Set(refs).size === refs.length, 'Give each selected revision once.');
  const cells = cellsOf(board.flow);
  let shared;
  return refs.map((from) => {
    const issue = staleTarget(board, from);
    check(!issue, issue);
    const { option: { id }, round } = resolveRound(board, from);
    const { src, part } = round;
    const html = htmlOf(root, src);
    if (part) check(part.digest === version(html), `${from} changed on disk. Review the source before editing.`);
    if (refs.length > 1) {
      const direction = cells.get(id)?.direction;
      const series = JSON.stringify([direction, part?.template, part?.version]);
      shared ??= series;
      check(direction && part && series === shared, 'Shared edits require the same direction and template version.');
    }
    if (undo) {
      const previous = resolveRound(board, round.from);
      check(part?.edit && previous?.option.id === id, `No text edit to undo on ${from}.`);
      const page = htmlOf(root, previous.round.src);
      check(version(page) === part.before, 'The earlier page changed on disk.');
      return { id, src, from, page, part: previous.round.part, note: `Undo ${part.edit}` };
    }
    const page = render(html, { [key]: value });
    check(page !== html, `${key} already has that text on ${from}.`);
    const base = part ?? { template: src, version: version(html) };
    return { id, src, from, page, asked, note: `Changed ${key}`,
      part: { ...base, edit: key, before: version(html), changes: { ...base.changes, [key]: value } } };
  });
};

// Validate the whole batch under the same lock as picks. Roll back only the files
// this call created if a sibling is stale, an output exists or the save fails.
export const saveParts = async (root, input) => {
  const made = [];
  const refs = [];
  try {
    const saved = await changeBoard(root, (board, exists) => {
      const issue = iterationEdit(root, input.compose ? 'compose' : input.undo ? 'undo' : 'field', input);
      if (issue) return issue;
      const pages = input.compose ? compose(root, board, input.compose) : revise(root, board, input);
      for (const { id, page, src, part, ...edit } of pages) {
        check(idPattern.test(id), 'Invalid frame ID.');
        const n = (board.options.find((o) => o.id === id)?.rounds.length ?? 0) + 1;
        const file = filePart(src);
        const dest = join(dirname(file), `${id}-r${n}.html`);
        check((realpathSync(join(root, dirname(dest))) + sep).startsWith(realpathSync(root) + sep), 'Keep revisions inside the board.');
        const path = join(root, dest);
        writeFileSync(path, page, { flag: 'wx' });
        made.push(path);
        const apply = edit.from ? edits.round : edits.add;
        const why = apply(board, { ...edit, id, src: dest + src.slice(file.length), expect: edit.from }, exists);
        if (why) return why;
        const round = board.options.find((o) => o.id === id).rounds.at(-1);
        if (part) round.part = { ...part, digest: version(page) };
        refs.push(`${id}/${n}`);
      }
    });
    check(!saved.why, saved.why);
    return refs;
  } catch (err) {
    for (const path of made) unlinkSync(path);
    throw err;
  }
};
