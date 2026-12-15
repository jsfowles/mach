#!/usr/bin/env node
// The agent's one command for a board. `node mock.mjs help` lists the commands.
import { spawn } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, openSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { findPlaywright } from './playwright.mjs';
import { boardLink, boards, checkUpdate, home, hub, logFile, origin, register, setShare, stampFile, unregister, withLock } from './registry.mjs';
import { edits, filePart, latestRound, optionStatus, pageUrl, problems, remote, roundStatus, safeRel, sizesDefault } from './shape.mjs';
import { captureLimit, preparePage, waitForPage } from './stills.mjs';
import { changeBoard, hasFile, readBoard, writeBoard } from './store.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const usage = `Usage: node mock.mjs <command> <board-dir> [args]

  brand [name]                  find the selected brand or look up one skill for this task
  brand init <name> [files...]  select a starter citing project-relative source files
  brand use <name>              select an existing brand skill for this project
  start                         print a run start time before generating any options
  report <dir> 01/1,02/1 --start MS --data JSON   save one run for these exact rounds
  doctor --preflight            probe loopback and headless Chromium once before a run
  offline <dir> [--only IDs]    local HTML comparison of visible uncut rounds, without feedback
  doctor                        check this installation and optional headless Chromium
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
  hide|show <dir> <id>          take an option off the canvas, or put it back
  shots <dir> [--local] [--steps JSON] [--out DIR] [--only IDs] [--round N] [--sketch]
                                latest non-cut rounds, or one round with --only ID --round N.
                                One sheet per size. --sketch skips the full-page strip`;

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
if (command === 'start') {
  if (args.length) fail('start takes no arguments', 2);
  await checkUpdate();
  console.log(Date.now());
  process.exit(0);
}
const parse = () => {
  const flags = {
    doctor: ['preflight'], offline: ['only'],
    report: ['start', 'data'], init: ['title'], demo: ['port'], serve: ['port'], summary: ['only', 'local'], shots: ['local', 'steps', 'out', 'only', 'sketch', 'round'],
    add: ['name', 'axis', 'src', 'note'], round: ['src', 'note'],
    quote: ['round'], keep: ['round'], cut: ['round'], open: ['round'],
  };
  const options = Object.fromEntries((flags[command] ?? []).map((key) => [key, { type: ['sketch', 'preflight', 'local'].includes(key) ? 'boolean' : 'string' }]));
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

if (['demo', 'serve', 'list', 'summary'].includes(command)) await checkUpdate();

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
    return;
  }
  const { why } = await changeBoard(root, (board, has) => edits[op](board, input, has));
  if (why) fail(why);
};

const need = (value, name) => {
  if (value === undefined || value === '') fail(`${command} needs ${name}.\n\n${usage}`, 2);
  return value;
};

const init = async () => {
  if (existsSync(boardFile)) fail(`${boardFile} already exists.`);
  mkdirSync(join(root, 'system'), { recursive: true });
  await writeBoard(root, { v: 1, title: need(opts.title, '--title'), brief: '', sizes: sizesDefault, options: [], log: [] });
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
  const pw = await findPlaywright();
  if (pw) {
    try {
      const browser = await pw.chromium.launch({ headless: true, timeout: 10000 });
      await browser.close();
      if (opts.preflight) return console.log('Chromium: available');
      return console.log('Automatic screenshots ready. Playwright launched headless Chromium.');
    } catch (err) {
      if (opts.preflight) return console.log(`Chromium: unavailable (${err.message.split('\n')[0]})`);
      console.log(`Playwright found, Chromium unavailable. ${err.message.split('\n')[0]}`);
    }
  } else if (opts.preflight) return console.log('Chromium: unavailable (no Playwright)');
  else console.log('Optional Playwright not found.');
  console.log('Review live frames in a browser. Automatic stills and shots need Playwright with Chromium. See reference/BOARD.md for setup.');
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
  const lines = [`${board.title}`, `Folder: ${root}`, `Link: ${link}`, `Brief: ${board.brief || '(none yet)'}`];
  if (live?.share && entry) lines.push(`Review link: ${live.share}/b/${entry.id}/`);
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
  const found = problems(board, exists);
  if (found.length) lines.push('', `${found.length} problem${found.length === 1 ? '' : 's'}: run check.`);
  console.log(lines.join('\n'));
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

// Report review cues in the capture pass. A design choice still needs human judgment.
const inspectPage = (polish) => {
  const found = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) found.push('Horizontal overflow');
  if ([...document.images].some((img) => img.complete && img.currentSrc && !img.naturalWidth)) found.push('Broken image');
  if ([...document.fonts].some((font) => font.status === 'error')) found.push('Font failed to load');
  if (!polish) return found;

  const visible = (selector) => [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length);
  const tight = visible('p').some((p) => {
    const style = getComputedStyle(p);
    const line = parseFloat(style.lineHeight);
    return p.clientHeight > line * 1.5 && line / parseFloat(style.fontSize) < 1.3;
  });
  if (tight) found.push('Multiline paragraph with line height below 1.3');
  if (visible('h1,h2,h3,p,span,b,strong,em,a').some((el) => {
    const style = getComputedStyle(el);
    return style.backgroundClip === 'text' && style.backgroundImage.includes('gradient(');
  })) found.push('Gradient text. Verify readability across colors');
  if (innerWidth <= 480 && visible('button,a[href],input,select,[role="button"]').some((el) => {
    const box = el.getBoundingClientRect();
    return Math.min(box.width, box.height) < 44;
  })) found.push('Phone control below 44px. Check the hit area');
  return found;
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

const readSteps = () => {
  if (opts.steps === undefined) return [];
  let steps;
  try {
    steps = JSON.parse(opts.steps);
  } catch {
    fail('--steps needs valid JSON.', 2);
  }
  if (!Array.isArray(steps) || !steps.length || !steps.every((step) =>
    step && Object.keys(step).length === 1 && [step.click, step.expect].some((s) => typeof s === 'string' && s.trim()))) {
    fail('Use --steps \'[{"click":"button"},{"expect":"Done"}]\'.', 2);
  }
  return steps;
};

// Interactions belong to this mock, even if a link tries to leave it.
const guardPage = async (tab, url) => {
  const expected = new URL(url);
  let blocked = false;
  await tab.route('**/*', (route) => {
    const req = route.request();
    if (!req.isNavigationRequest() || req.frame() !== tab.mainFrame()) return route.continue();
    if (req.url().split('#')[0] === expected.href.split('#')[0]) return route.continue();
    blocked = true;
    return route.abort();
  });
  return () => {
    const current = new URL(tab.url());
    return !blocked && current.protocol === expected.protocol && current.host === expected.host && current.pathname === expected.pathname;
  };
};

const exercise = async (tab, steps, label, onPage) => {
  for (const [i, step] of steps.entries()) {
    try {
      if (!onPage()) throw new Error('navigation blocked');
      if (step.click) await tab.locator(step.click).click({ timeout: 3000 });
      else await tab.getByText(step.expect, { exact: true }).waitFor({ state: 'visible', timeout: 3000 });
      if (!onPage()) throw new Error('navigation blocked');
    } catch (err) {
      throw new Error(`${label}, step ${i + 1} ${JSON.stringify(step)}: ${err.message.split('\n')[0]}`);
    }
  }
};

const shots = async () => {
  const steps = readSteps();
  const board = await readBoard(root);
  let base;
  if (opts.local) {
    validateLocal(board);
    base = pathToFileURL(root + sep).href;
  } else {
    const live = await hub();
    const entry = listed();
    if (!live || !entry) fail('Start the board first: node mock.mjs serve <dir>.');
    base = boardLink(live.port, entry.id);
  }
  const shown = visibleOptions(board);
  if (shown.length === 0) fail('No options to shoot.');
  if (round !== undefined) {
    if (!opts.only || shown.length !== 1) fail('Use --round with --only and one option id.');
    const [option] = shown;
    if (!option.rounds[round - 1]) fail(`Option ${option.id} has no round ${round}.`);
    if (roundStatus(option, round - 1) === 'cut') fail(`Option ${option.id}, round ${round} is cut.`);
  }
  const urls = new Map(shown.map((o) => {
    const src = o.rounds[round === undefined ? latestRound(o) : round - 1].src;
    if (steps.length && !opts.local) localPage(src);
    return [o, opts.local ? base + localPage(src) : pageUrl(src, base)];
  }));
  const out = resolve(opts.out ?? join(root, '.shots'));
  const { chromium } = (await findPlaywright()) ?? fail('No Playwright found. Review live frames or run doctor for setup.');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true }).catch((err) =>
    fail(`Chromium unavailable. Review live frames or run doctor. ${err.message.split('\n')[0]}`));
  const made = [];
  let stripPath;
  try {
    const sizes = Object.entries(board.sizes ?? sizesDefault);
    for (const [size, [w, h]] of sizes) {
      const full = !opts.sketch && size === sizes[0][0];
      const capture = async (o) => {
        const at = round === undefined ? latestRound(o) : round - 1;
        const label = `${o.id} ${o.name}, round ${at + 1}`;
        const tab = await browser.newPage({ viewport: { width: w, height: h } });
        const warnings = new Set();
        const warn = (message) => {
          if (warnings.size < 4) warnings.add(message.replace(/\s+/g, ' ').slice(0, 160));
        };
        tab.on('pageerror', (err) => warn(err.message));
        tab.on('console', (msg) => { if (msg.type() === 'error') warn(msg.text()); });
        try {
          await preparePage(tab);
          const url = urls.get(o);
          const onPage = steps.length ? await guardPage(tab, url) : null;
          const res = await tab.goto(url, { waitUntil: 'load' });
          if (res ? !res.ok() : !opts.local) throw new Error(`${label}: page returned ${res?.status() ?? 'no response'}`);
          await waitForPage(tab);
          const issues = await tab.evaluate(inspectPage, !opts.sketch);
          const png = await tab.screenshot({ animations: 'disabled' });
          const strip = full && await tab.screenshot({ fullPage: true, animations: 'disabled' });
          if (steps.length) await exercise(tab, steps, `${label} (${size})`, onPage);
          for (const warning of [...issues, ...warnings]) console.error(`Check ${label} (${size}): ${warning}`);
          return { label, png, strip };
        } finally {
          await tab.close();
        }
      };
      const tiles = [];
      for (let i = 0; i < shown.length; i += captureLimit) {
        tiles.push(...await Promise.all(shown.slice(i, i + captureLimit).map(capture)));
      }
      made.push(await sheet(browser, join(out, `sheet-${size}.png`), tiles, w));
      if (full) stripPath = await sheet(browser, join(out, 'strip.png'), tiles.map(({ label, strip }) => ({ label, png: strip })), w);
    }
  } finally {
    await browser.close();
  }
  if (stripPath) made.push(stripPath);
  console.log(made.join('\n'));
};

// Lays the pictures side by side under their labels and saves one image.
const sheet = async (browser, file, tiles, width) => {
  const scale = Math.min(1, 480 / width);
  const cells = tiles
    .map(({ label, png }) => `<figure><figcaption>${label.replace(/</g, '&lt;')}</figcaption><img src="data:image/png;base64,${png.toString('base64')}" style="width:${Math.round(width * scale)}px"></figure>`)
    .join('');
  const html = `<!doctype html><style>body{margin:0;padding:24px;display:flex;gap:24px;align-items:flex-start;background:#eee;font:13px system-ui;width:max-content}figure{margin:0}figcaption{margin-bottom:6px;font-weight:600}img{display:block;border:1px solid #ccc;background:#fff}</style>${cells}`;
  const tab = await browser.newPage({ viewport: { width: 200, height: 100 } });
  await tab.setContent(html, { waitUntil: 'load' });
  await tab.screenshot({ path: file, fullPage: true });
  await tab.close();
  return file;
};

const report = () => {
  if (rest.length !== 1) fail('Give exact rounds, e.g. 01/1,02/1', 2);
  let data;
  try {
    data = JSON.parse(opts.data);
  } catch {
    fail('Provide --data with a JSON report', 2);
  }
  const start = opts.start === undefined ? undefined : Number(opts.start);
  return change('report', { refs: rest[0].split(','), start, data });
};

const status = (value) => change('status', { id: need(rest[0], 'an option id'), round, status: value });
const commands = {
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
  shots,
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
if (!['doctor', 'demo', 'init', 'list', 'share', 'unshare', 'stop', 'forget'].includes(command) && !existsSync(boardFile)) fail(`No board.json in ${root}. Run init first.`);
await commands[command]();
if (!['doctor', 'demo', 'init', 'serve', 'list', 'share', 'unshare', 'forget', 'stop', 'summary', 'check', 'offline', 'shots'].includes(command)) console.log('Saved.');
