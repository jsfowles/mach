#!/usr/bin/env node
// The agent's one command for a board. `node mock.mjs help` lists the commands.
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, openSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { boardLink, boards, checkUpdate, home, hub, logFile, origin, register, setShare, stampFile, unregister, withLock } from './registry.mjs';
import { edits, filePart, optionStatus, problems, remote, roundStatus, safeRel, sizesDefault } from './shape.mjs';
import { changeBoard, hasFile, readBoard, writeBoard } from './store.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const usage = `Usage: node mock.mjs <command> <board-dir> [args]

  brand [name]                  find the selected brand or look up one skill for this task
  brand init <name> [files...]  select a starter citing project-relative source files
  brand use <name>              select an existing brand skill for this project
  start <dir> --title T --brief B   create, serve, resolve brand and print start time
  start <dir> [--only IDs]      resume with feedback. Both forms accept --brand NAME, --no-brand, --local, --port N
  finish <dir> 01/1,02/1 --start MS [--data JSON]   validate and record this batch
  start                         print just a run start time
  report <dir> 01/1,02/1 --start MS --data JSON   save one run for these exact rounds
  doctor --preflight            check local server access
  offline <dir> [--only IDs]    local HTML comparison of visible uncut rounds, without feedback
  doctor                        check this installation
  demo [--port N]               open a local copy of the example and preserve feedback
  init <dir> --title T          make the board folder and an empty board.json
  serve <dir> [--port N]        put the board on the shared server, print its link and the home link
  list                          every board on the server, with its link and folder
  share <https://host>          let anyone with the link comment and toggle Keep on all boards until restart
  unshare                       turn off tunnel access without stopping local boards
  forget <dir>                  take the board off the server's list; its files stay
  stop                          stop the shared server for every board
  summary <dir> [--local] [--only IDs]  print the board, optionally just the named options (01,03)
  check <dir>                   list every problem in board.json
  brief <dir> "text"            set the brief
  system <dir> FILE             record the board's existing design tokens file
  add <dir> <id> --name N --axis A --src FILE [--note T]
  round <dir> <id> --src FILE [--note T]
  quote <dir> <id> "text" [--round N]   add a quote to a round's said (latest by default)
  note <dir> <id> "text"        add to an option's note
  keep|cut|open <dir> <id> [--round N]  record a pick. With no round,
                                keep marks the latest round, cut and open mark every round
  hide|show <dir> <id>          take an option off the canvas, or put it back`;

const fail = (text, code = 1) => {
  console.error(text);
  process.exit(code);
};

const [command, ...args] = process.argv.slice(2);
if (!command || command === 'help' || command === '--help') fail(usage, command ? 0 : 2);
if (command === 'brand') {
  const { brand } = await import('../brand.mjs');
  try {
    console.log(brand(args));
  } catch (error) {
    fail(error.message);
  }
  process.exit(0);
}
const began = Date.now();
if (['start', 'demo', 'serve', 'list', 'summary', 'finish'].includes(command)) await checkUpdate();
if (command === 'start' && !args.length) {
  console.log(began);
  process.exit(0);
}
const parse = () => {
  const flags = {
    start: ['title', 'brief', 'port', 'only', 'brand', 'no-brand', 'local'], finish: ['start', 'data'],
    doctor: ['preflight'], offline: ['only'],
    report: ['start', 'data'], init: ['title'], demo: ['port'], serve: ['port'], summary: ['only', 'local'],
    add: ['name', 'axis', 'src', 'note'], round: ['src', 'note'],
    quote: ['round'], keep: ['round'], cut: ['round'], open: ['round'],
  };
  const options = Object.fromEntries((flags[command] ?? []).map((key) => [key, { type: ['preflight', 'local', 'no-brand'].includes(key) ? 'boolean' : 'string' }]));
  try {
    return parseArgs({ args, options, allowPositionals: true });
  } catch (err) {
    fail(err.message, 2);
  }
};
const { values: opts, positionals: [dirArg, ...rest] } = parse();
const round = opts.round === undefined ? undefined : Number(opts.round);
if (round !== undefined && (!/^[1-9]\d*$/.test(opts.round) || !Number.isSafeInteger(round))) fail('--round needs a positive whole number.', 2);
if (['keep', 'cut', 'open'].includes(command) && rest.length > 1) fail('Use --round N to select one round.', 2);
if (['doctor', 'demo'].includes(command) && dirArg !== undefined) fail(usage, 2);
if (!dirArg && !['list', 'stop', 'doctor', 'demo', 'unshare'].includes(command)) fail(usage, 2);

const root = command === 'demo' ? resolve(home, 'examples', 'listening-room') : resolve(dirArg ?? '.');
const boardFile = join(root, 'board.json');
const exists = (rel) => hasFile(root, rel);
const listed = () => boards().find((b) => b.dir === root);
const selection = (options) => {
  if (opts.only === undefined) return options;
  const ids = new Set(opts.only.split(','));
  for (const id of ids) if (!id || !options.some((o) => o.id === id)) fail(`No matching option "${id}".`);
  return options.filter((o) => ids.has(o.id));
};

// With the server up, the edit goes through it and waits its turn behind the reviewer's
// clicks. Without it, the edit writes board.json directly.
const change = async (op, input) => {
  const live = await hub();
  // Versioned hubs share the board file lock. Use our writer on a version
  // mismatch so a running older hub cannot discard registration times.
  const timed = ['add', 'round', 'report'].includes(op);
  const local = timed && live?.build && live.build !== (await import('../manifest.mjs')).boardBuild();
  if (local && !listed()) await register(root);
  if (live && !local) {
    // Older hubs lack the file checks and the system command. Keep writes in their queue.
    if (!live.build && ['add', 'round', 'system'].includes(op)) {
      await checkHub(live);
      if (op === 'system') fail('This hub cannot save the system file path. Retry after restarting the hub.');
      const why = edits[op](await readBoard(root), input, exists);
      if (why) fail(why);
    }
    const id = listed()?.id ?? await register(root);
    const res = await fetch(`${boardLink(live.port, id)}api/edit`, {
      method: 'POST',
      headers: { origin: origin(live.port), 'content-type': 'application/json' },
      body: JSON.stringify({ op, ...input }),
    });
    if (!res.ok) fail(await res.text());
    return ['add', 'round'].includes(op) ? res.json() : undefined;
  }
  const { board, why } = await changeBoard(root, (board, has) => edits[op](board, input, has));
  if (why) fail(why);
  return board;
};

const need = (value, name) => {
  if (value === undefined || value === '') fail(`${command} needs ${name}.\n\n${usage}`, 2);
  return value;
};

const init = async () => {
  const title = need(opts.title, '--title');
  const brief = command === 'start' ? need(opts.brief, '--brief') : '';
  mkdirSync(command === 'start' ? root : join(root, 'system'), { recursive: true });
  await withLock(boardFile, async () => {
    if (existsSync(boardFile)) throw new Error(`${boardFile} already exists.`);
    await writeBoard(root, { v: 1, title, brief, sizes: sizesDefault, options: [], log: [] });
  });
  console.log(`Board: ${root}`);
};

const checkHub = async (live) => {
  if (!live) return;
  const { boardBuild } = await import('../manifest.mjs');
  if (live.build !== boardBuild()) {
    console.warn(`The running hub at ${origin(live.port)} uses a different version of Mach. When all boards are idle, run node "${join(here, 'mock.mjs')}" stop, then reopen your board with serve or demo.`);
  }
};

const serve = () => withLock(stampFile, async () => {
  const id = await register(root);
  const live = await hub();
  await checkHub(live);
  if (live?.share) console.log(`Review link: ${live.share}/b/${id}/ (Comment and Keep on all boards)`);
  if (live) return console.log(`Board: ${boardLink(live.port, id)} (already running)\nAll boards: ${origin(live.port)}/`);
  const log = openSync(logFile, 'a');
  const extra = opts.port ? ['--port', opts.port] : [];
  const child = spawn(process.execPath, [join(here, 'serve.mjs'), ...extra], { detached: true, stdio: ['ignore', log, log] });
  child.unref();
  for (let i = 0; i < 50; i += 1) {
    await new Promise((done) => setTimeout(done, 100));
    const up = await hub();
    if (up) return console.log(`Board: ${boardLink(up.port, id)}\nAll boards: ${origin(up.port)}/`);
  }
  throw new Error(`The server did not start. See ${logFile}.`);
});

const demo = async () => {
  const { copy, source, sample } = await import('../manifest.mjs');
  if (!existsSync(root)) copy(join(source, 'example'), root, sample);
  else if (!existsSync(boardFile)) fail(`Existing folder at ${root}. Move it aside to create the example.`);
  console.log(`Example: ${root}`);
  await serve();
};

// Probe a temporary loopback socket only when there is no running hub.
const probeHub = async () => {
  try {
    if (await hub()) return 'running';
  } catch {
    return 'unreachable. Use summary --local for read-only access. Leave feedback and edits pending.';
  }
  return new Promise((done, reject) => {
    const server = createServer((socket) => socket.destroy());
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => server.close(() => done('available')));
  });
};

const doctor = async () => {
  if (opts.preflight) {
    try {
      console.log(`Hub: ${await probeHub()}`);
    } catch (err) {
      console.log(`Hub: unavailable (${err.cause?.code ?? err.code ?? err.message}). Use offline for local HTML.`);
    }
  } else {
    try {
      const { checkFiles } = await import('../manifest.mjs');
      checkFiles();
      await checkHub(await hub());
      let dir = resolve(home);
      while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
      if (!statSync(dir).isDirectory()) throw new Error(`Expected a folder at ${dir}.`);
      accessSync(dir, constants.R_OK | constants.W_OK | constants.X_OK);
      console.log(`Core ready. Node ${process.versions.node}, package files present, local storage accessible at ${dir}.`);
    } catch (err) {
      fail(`Setup problem: ${err.message}`);
    }
  }
};

const forget = async () => {
  await unregister(root);
  console.log(`Took ${root} off the boards list. Its files stay.`);
};

const list = async () => {
  const live = await hub();
  console.log(live ? `All boards: ${origin(live.port)}/` : 'The board server is not running (mock.mjs serve <dir>).');
  if (live?.share) console.log(`All boards shared for review: ${live.share}/ (Comment and Keep)`);
  for (const b of boards()) console.log(`${live ? boardLink(live.port, b.id) : b.id}  ${b.dir}`);
};

const share = async () => {
  if (rest.length || (command === 'unshare' && dirArg)) fail(usage, 2);
  const url = command === 'share' ? URL.parse(dirArg) : null;
  if (command === 'share' && (url?.protocol !== 'https:' || ![url.origin, url.origin + '/'].includes(dirArg))) {
    fail('Use the HTTPS origin only, such as https://example.ngrok.app');
  }
  try {
    const { boardBuild } = await import('../manifest.mjs');
    const port = await setShare(url?.origin, url && boardBuild());
    console.log(url ? `Anyone at ${url.origin}/ can comment and toggle Keep on all boards through port ${port}. Use Copy link on a round. Run unshare to stop.` : 'Sharing off. Local boards are still running.');
  } catch (err) {
    fail(err.message);
  }
};

const stop = async () => {
  const live = await hub();
  if (!live) return console.log('No board server is running.');
  process.kill(live.pid, 'SIGTERM');
  console.log(`Stopped ${origin(live.port)}/, which served every board.`);
};

const summary = async () => {
  const board = await readBoard(root);
  const live = opts.local ? null : await hub();
  const entry = live && listed();
  const link = opts.local ? 'local read-only snapshot' : entry ? boardLink(live.port, entry.id) : 'not served (mock.mjs serve)';
  const lines = [`${board.title}`, `Folder: ${root}`, `Link: ${link}`];
  if (live?.share && entry) lines.push(`Review link: ${live.share}/b/${entry.id}/`);
  describe(board, lines);
};

const describe = (board, lines = []) => {
  lines.push(`Brief: ${board.brief || '(none yet)'}`);
  if (board.system) lines.push(`System: ${board.system}`);
  const sizes = Object.entries(board.sizes ?? sizesDefault).map(([name, [w, h]]) => `${name} ${w}x${h}`);
  lines.push(`Sizes: ${sizes.join(', ')}`, '');
  if (board.options.length === 0) lines.push('No options yet.');
  for (const o of selection(board.options)) {
    lines.push(`${o.id} ${o.name} [${optionStatus(o)}${o.hidden ? ', hidden' : ''}]`, `  axis: ${o.axis ?? ''}`);
    if (o.note) lines.push(`  note: ${o.note}`);
    o.rounds.forEach((r, i) => {
      lines.push(`  round ${i + 1} [${roundStatus(o, i)}]: ${r.src}${r.note ? ` (${r.note})` : ''}`);
      for (const q of r.said ?? []) lines.push(`    said: ${JSON.stringify(q)}`);
    });
  }
  if (command === 'summary') {
    const found = problems(board, exists);
    if (found.length) lines.push('', `${found.length} problem${found.length === 1 ? '' : 's'}: run check.`);
  }
  console.log(lines.join('\n'));
};

const start = async () => {
  if (rest.length || (opts.local && opts.port) || (opts['no-brand'] && opts.brand !== undefined)) fail(usage, 2);
  const fresh = opts.title !== undefined || opts.brief !== undefined;
  if (fresh && opts.only !== undefined) fail('--only requires an existing board.', 2);
  if (!fresh && !existsSync(boardFile)) fail('New boards need --title and --brief.', 2);
  if (!opts['no-brand']) {
    const { brand } = await import('../brand.mjs');
    console.log(`Brand: ${brand(opts.brand === undefined ? [] : [opts.brand])}`);
  }
  if (fresh) await init();
  else describe(await readBoard(root));
  console.log(`Start: ${began}`);
  if (!opts.local) await serve();
};

const check = async () => {
  let found;
  try {
    found = problems(await readBoard(root), exists);
  } catch (err) {
    found = [`board.json does not parse: ${err.message}`];
  }
  for (const line of found) console.error(line);
  console.log(found.length === 0 ? 'board.json is valid' : `${found.length} problem${found.length === 1 ? '' : 's'}`);
  process.exit(found.length === 0 ? 0 : 1);
};

const visibleOptions = (board) => selection(board.options.filter((o) => !o.hidden && optionStatus(o) !== 'cut'));

const validateLocal = (board) => {
  const issues = problems(board, exists);
  if (issues.length) fail(issues.join('\n'));
};

const localPage = (src) => {
  const path = filePart(src);
  if (remote(src) || !safeRel(path) || !/\.html?$/i.test(path) || !exists(path) ||
      !realpathSync(join(root, path)).startsWith(realpathSync(root) + sep)) {
    fail('Use a local HTML file inside the board folder. Server URLs need a live board.');
  }
  return path.split('/').map(encodeURIComponent).join('/') + src.slice(path.length);
};

const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Keep the comparison beside the originals so their relative assets still resolve.
const offline = async () => {
  const board = await readBoard(root);
  validateLocal(board);
  const pages = visibleOptions(board).flatMap((o) => o.rounds.flatMap((r, i) =>
    roundStatus(o, i) === 'cut' ? [] : [{ label: escape(`${o.id} · ${o.name} · Round ${i + 1}`), src: escape(localPage(r.src)) }]));
  if (!pages.length) fail('No visible rounds to compare.');
  const rows = Object.entries(board.sizes ?? sizesDefault).map(([name, [w, h]]) => {
    // Scale the painted frame. CSS zoom changes layout inside it in WebKit.
    const scale = Math.min(1, 480 / w);
    const frames = pages.map(({ label, src }) =>
      `<figure><figcaption>${label}</figcaption><div style="width:${w * scale}px;height:${h * scale}px"><iframe loading="lazy" title="${label} · ${escape(name)}" width="${w}" height="${h}" style="transform:scale(${scale})" src="./${src}"></iframe></div></figure>`);
    return `<h2>${escape(name)} · ${w} × ${h}</h2><section>${frames.join('')}</section>`;
  });
  const file = join(root, `.mach-preview-${crypto.randomUUID()}.html`);
  const title = escape(board.title);
  writeFileSync(file, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
:root{color-scheme:light dark}body{margin:20px;font:14px system-ui}h1{font-size:20px}h2{margin-top:32px;font-size:16px}
section{display:flex;gap:16px;overflow:auto}figure{margin:0}figcaption{margin-bottom:8px}figure div{overflow:clip}iframe{display:block;border:0;transform-origin:top left}
</style><h1>${title}</h1>${rows.join('')}</html>`, { flag: 'wx' });
  console.log(file);
};

const report = () => {
  if (rest.length !== 1) fail('Give exact rounds, e.g. 01/1,02/1', 2);
  let data;
  try {
    data = command === 'finish' && opts.data === undefined ? {} : JSON.parse(opts.data);
  } catch {
    fail('Provide --data with a JSON report', 2);
  }
  if (command === 'finish') {
    need(opts.start, '--start');
    if (!data || typeof data !== 'object' || Array.isArray(data)) fail('--data needs an object.', 2);
    for (const [key, label] of [['skills', 'Mach'], ['tools', 'Mach CLI'], ['passed', 'Manifest']]) {
      const list = data[key] ?? [];
      if (!Array.isArray(list)) fail(`${key} needs a list.`, 2);
      data[key] = [...new Set([label, ...list])];
    }
  }
  const start = opts.start === undefined ? undefined : Number(opts.start);
  return change('report', { refs: rest[0].split(','), start, data });
};

const status = (value) => change('status', { id: need(rest[0], 'an option id'), round, status: value });
const commands = {
  start,
  finish: report,
  doctor,
  offline,
  demo,
  init,
  serve,
  list,
  share,
  unshare: share,
  forget,
  stop,
  summary,
  report,
  check,
  brief: () => change('brief', { text: need(rest[0], 'the brief text') }),
  system: () => change('system', { file: need(rest[0], 'a path inside the board folder') }),
  add: () => change('add', { id: need(rest[0], 'an option id'), name: need(opts.name, '--name'), axis: need(opts.axis, '--axis'), src: need(opts.src, '--src'), note: opts.note }),
  round: () => change('round', { id: need(rest[0], 'an option id'), src: need(opts.src, '--src'), note: opts.note }),
  quote: () => change('comment', { id: need(rest[0], 'an option id'), text: need(rest[1], 'the quote'), round }),
  note: () => change('note', { id: need(rest[0], 'an option id'), text: need(rest[1], 'the note text') }),
  keep: () => status('kept'),
  cut: () => status('cut'),
  open: () => status('open'),
  hide: () => change('hide', { id: need(rest[0], 'an option id'), hidden: true }),
  show: () => change('hide', { id: need(rest[0], 'an option id'), hidden: false }),
};

if (!commands[command]) fail(`Unknown command ${command}.\n\n${usage}`, 2);
if (!['start', 'doctor', 'demo', 'init', 'list', 'share', 'unshare', 'stop', 'forget'].includes(command) && !existsSync(boardFile)) fail(`No board.json in ${root}. Run init first.`);
const result = await commands[command]();
if (command === 'add' || command === 'round') {
  const option = result?.options?.find((o) => o.id === rest[0]);
  if (option) console.log(`Round: ${option.id}/${option.rounds.length}`);
}
if (!['start', 'doctor', 'demo', 'init', 'serve', 'list', 'share', 'unshare', 'forget', 'stop', 'summary', 'check', 'offline'].includes(command)) console.log('Saved.');
