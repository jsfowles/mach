// A throwaway set of boards on their own server, for the tests. Nothing here
// touches the real boards list: MOCK_HOME points the registry at a temp folder.
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const mock = join(dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'mach', 'board', 'mock.mjs');

const page = (title, body = '') => `<!doctype html><title>${title}</title><style>body{margin:0;font:16px system-ui}main{min-height:100vh;display:grid;place-items:center;background:#fde}</style><main>${title}</main>${body}`;

const sizes = { phone: [390, 844], desktop: [1440, 900] };
const option = (id, name, axis, srcs) => ({ id, name, axis, note: '', rounds: srcs.map((src, i) => ({ src, note: i ? 'Second pass' : 'First pass' })) });

// Three options and four rounds, with picks on nothing.
export const salon = () => ({
  v: 1,
  title: 'Hair salon hero',
  brief: 'Salon owner, hands busy, phone ringing. One action: book a demo.',
  sizes,
  options: [
    option('01', 'In the chair', 'Photo-led.', ['01.html']),
    option('05', 'Before opening', 'Product-led.', ['05.html', '05-r2.html']),
    option('09', 'Two clients at once', 'Type-led.', ['09.html']),
  ],
  log: [],
});

// The same board with a fourth option whose page is far taller than its frame.
export const salonTall = () => {
  const board = salon();
  board.options.push(option('T', 'Tall page', 'A long page.', ['tall.html']));
  return board;
};

const freePort = () =>
  new Promise((done) => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

// extra adds to the environment the hub starts with.
export const makeWorld = async ({ env: extra } = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'mock-board-test-'));
  const env = { ...process.env, ...extra, MACH_NO_UPDATE_CHECK: '1', MOCK_HOME: join(root, 'home') };
  const cli = (...args) => execFileSync(process.execPath, [mock, ...args], { env, stdio: 'pipe' }).toString();
  const run = (...args) => promisify(execFile)(process.execPath, [mock, ...args], { env });
  const put = (dir, name, text) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), text);
  };
  const save = (dir, board) => put(dir, 'board.json', `${JSON.stringify(board, null, 2)}\n`);

  // Two worktrees of one repo named site, and a second repo, as place() reads them.
  const nav = join(root, 'worktrees', 'nav-task', 'site', '.mocks', 'navigation');
  const wheel = join(root, 'worktrees', 'wheel-task', 'site', '.mocks', 'wheel');
  const pricing = join(root, 'other', '.mocks', 'pricing');
  for (const repo of [join(nav, '..', '..'), join(wheel, '..', '..'), join(pricing, '..', '..')]) mkdirSync(join(repo, '.git'), { recursive: true });

  for (const name of ['01', '05', '05-r2', '09']) put(nav, `${name}.html`, page(name));
  put(nav, 'tall.html', page('Tall', '<div style="height:2100px;background:linear-gradient(#cdf,#fdc)"></div>'));
  save(nav, salon());
  put(wheel, '01.html', page('Wheel'));
  save(wheel, { v: 1, title: 'Feature wheel', brief: 'Wheel interaction.', sizes, options: [option('01', 'Spin', 'Drag to spin', ['01.html'])], log: [] });
  save(pricing, { v: 1, title: 'Pricing page', brief: '', sizes, options: [], log: [] });

  const port = await freePort();
  cli('serve', pricing, '--port', String(port));
  cli('serve', nav);
  cli('serve', wheel);

  return {
    hub: `http://127.0.0.1:${port}`,
    root,
    nav,
    wheel,
    pricing,
    cli,
    run,
    save,
    read: async (dir) => JSON.parse(await readFile(join(dir, 'board.json'), 'utf8')),
    close: () => {
      cli('stop');
      rmSync(root, { recursive: true, force: true });
    },
  };
};
