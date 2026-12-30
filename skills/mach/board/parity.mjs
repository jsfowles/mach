// Optional, local-only checks. The normal board never launches a browser.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const listener = (url) => {
  const { hostname, port, protocol } = new URL(url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return;
  const run = (...args) => spawnSync('lsof', ['-nP', ...args], { encoding: 'utf8', timeout: 2000 }).stdout?.trim();
  const pid = run('-t', '-iTCP:' + (port || (protocol === 'https:' ? 443 : 80)), '-sTCP:LISTEN');
  if (!/^\d+$/.test(pid)) return;
  return run('-a', '-p', pid, '-d', 'cwd', '-Fn')?.match(/^n(.+)$/m)?.[1];
};

// Boards can live in the main repo even when the implementation runs in a
// worktree. Compare the actual listener's Git root with the requested checkout.
export const identify = (url, dir, git) => {
  const top = (path) => git(path, 'rev-parse', '--show-toplevel').stdout?.trim();
  const cwd = listener(url);
  const actual = cwd && top(cwd);
  const checkout = dir ? top(dir) : top(process.cwd()) || actual;
  if (dir && !checkout) throw new Error('Pass a Git working directory to --checkout.');
  if (actual && checkout && realpathSync(actual) !== realpathSync(checkout)) {
    throw new Error(`Preview runs from ${actual}. Expected ${checkout}. Check the port before continuing.`);
  }
  const branch = checkout && git(checkout, 'branch', '--show-current').stdout?.trim();
  const revision = checkout && git(checkout, 'rev-parse', '--verify', 'HEAD').stdout?.trim();
  const verified = Boolean(actual);
  console.log(`Checkout ${verified ? 'verified' : 'unverified'}: ${checkout || 'unknown'}${branch ? ' · ' + branch : ''}`);
  return { checkout, branch, revision, verified };
};

const chromium = () => {
  const fromProject = createRequire(join(process.cwd(), 'package.json'));
  for (const name of ['playwright', '@playwright/test']) {
    try {
      return fromProject(name).chromium;
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
    }
  }
  throw new Error('Parity needs existing Playwright and Chromium. Run from a project with Playwright or set NODE_PATH to its node_modules folder.');
};

const capture = async (browser, viewport, url, ready) => {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce', colorScheme: 'light' });
  try {
    const response = await page.goto(url, { timeout: 15000 });
    if (!response?.ok()) throw new Error(`${url} responded with ${response?.status() ?? 'no page'}.`);
    if (ready) await page.locator(ready).first().waitFor({ state: 'visible', timeout: 10000 });
    await page.evaluate(() => document.fonts.ready);
    // The heading can appear before lazy frames paint. Compare consecutive
    // captures, with a bound for clocks, canvases and other moving content.
    const snap = () => page.screenshot({ animations: 'disabled', scale: 'css' });
    let png = await snap();
    let stable = false;
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(180);
      const next = await snap();
      stable = png.equals(next);
      png = next;
      if (stable) break;
    }
    if (new URL(url).href !== page.url()) throw new Error(`Expected ${url}, reached ${page.url()}. Check the route and sign-in state.`);
    return { png, stable };
  } finally {
    await page.close();
  }
};

// Run in a blank page so neither page being compared can alter the result.
const difference = async (images) => {
  const [mock, build] = await Promise.all(images.map(async (png) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    return image;
  }));
  const canvas = document.createElement('canvas');
  canvas.width = mock.width;
  canvas.height = mock.height;
  const ctx = canvas.getContext('2d');
  const pixels = (image) => {
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  };
  const before = pixels(mock).data;
  const output = pixels(build);
  const after = output.data;
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (before[i] === after[i] && before[i + 1] === after[i + 1] && before[i + 2] === after[i + 2]) {
      after[i + 3] = 48;
    } else {
      after[i] = 255;
      after[i + 1] = 0;
      after[i + 2] = 110;
      changed++;
    }
  }
  ctx.putImageData(output, 0, 0);
  return { changed, png: canvas.toDataURL().split(',')[1] };
};

export const comparePages = async ({ ref, mock, url, sizes, ready, source }) => {
  if (new URL(mock).href === new URL(url).href) throw new Error('The mock and build point to the same page. Use a separate saved mock.');
  const browser = await chromium().launch({ headless: true });
  try {
    const out = mkdtempSync(join(tmpdir(), 'mach-parity-'));
    const report = { ref, mock, url, source, ready, at: new Date().toISOString(), views: [] };
    const worker = await browser.newPage();
    for (const [name, [width, height]] of Object.entries(sizes)) {
      const viewport = { width, height };
      const before = await capture(browser, viewport, mock, ready);
      const after = await capture(browser, viewport, url, ready);
      const { changed, png } = await worker.evaluate(difference, [before, after].map((image) => image.png.toString('base64')));
      const prefix = `${report.views.length + 1}-${width}x${height}`;
      writeFileSync(join(out, prefix + '-mock.png'), before.png);
      writeFileSync(join(out, prefix + '-build.png'), after.png);
      writeFileSync(join(out, prefix + '-diff.png'), Buffer.from(png, 'base64'));
      const percent = 100 * changed / (width * height);
      const stable = before.stable && after.stable;
      if (!stable) console.warn(`${name}: content was still changing. Inspect the images before judging the difference.`);
      report.views.push({ name, ...viewport, prefix, changed, percent, stable });
      console.log(`${name} ${width}×${height}: ${changed} pixels differ (${percent.toFixed(2)}%).`);
    }
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(`Review the images and report in ${out}. Check data, interactions and motion separately.`);
  } finally {
    await browser.close();
  }
};
