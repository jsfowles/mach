// Still pictures of a board's pages, taken by one headless Chromium that the
// hub starts on the first request and closes when it sits idle.
import { findPlaywright } from './playwright.mjs';
import { largest, stillScales, tallest } from './shape.mjs';

export const captureLimit = 3;
const cap = 5000;
const idle = 120000;
const budget = 256 * 1024 * 1024;

// Counts each WebGL context the page makes, so the board knows which pages
// would cost a GPU context when live.
const countGl = () => {
  const seen = new WeakSet();
  self.__mockGl = 0;
  for (const kind of [self.HTMLCanvasElement, self.OffscreenCanvas]) {
    const get = kind?.prototype.getContext;
    if (!get) continue;
    kind.prototype.getContext = function (type, ...rest) {
      const made = get.call(this, type, ...rest);
      if (made && /^(webgl2?|experimental-webgl)$/.test(type) && !seen.has(made)) {
        seen.add(made);
        self.__mockGl += 1;
      }
      return made;
    };
  }
};

// Counts the frames a page's scripts ask for, so a still can wait out an intro
// drawn by script.
const countFrames = () => {
  const ask = self.requestAnimationFrame.bind(self);
  self.__mockFrame = ask;
  self.__mockAsked = 0;
  self.requestAnimationFrame = (run) => {
    self.__mockAsked += 1;
    return ask(run);
  };
};

// Waits until the page's scripts go two frames without asking for another, or
// `ms` passes. A page that draws every frame is pictured as it is by then.
const quiet = (ms) =>
  new Promise((done) => {
    const end = performance.now() + ms;
    let seen = self.__mockAsked;
    let calm = 0;
    const look = () => {
      calm = self.__mockAsked === seen ? calm + 1 : 0;
      seen = self.__mockAsked;
      if (calm >= 2 || performance.now() > end) done();
      else self.__mockFrame(look);
    };
    self.__mockFrame(look);
  });

const settle = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

const measure = async () => {
  await document.fonts.ready;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  return { tall: document.documentElement.scrollHeight, gl: self.__mockGl ?? 0 };
};

export const preparePage = (target) => target.addInitScript(countFrames);
export const waitForPage = async (page) => {
  await page.evaluate(quiet, 500);
  return page.evaluate(measure);
};

const size = (text) => {
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= largest ? n : null;
};

// A big frame is pictured at a smaller scale, so no still passes 64 million
// pixels.
const fit = (w, h, s) => stillScales.findLast((x) => x <= s && w * h * x * x <= 64e6) ?? stillScales[0];

const snap = (text) => {
  const n = Number(text);
  if (text === null || !Number.isFinite(n)) return 1;
  return stillScales.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best));
};

const plain = (code, why) => ({ code, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }, body: why });
// With stills off or no browser to take them, the hub answers with no picture,
// which the board takes as its cue to show pages, and the console stays quiet.
const none = { code: 204, headers: { 'cache-control': 'no-store' } };

export const makeStills = () => {
  const off = process.env.MOCK_STILLS === 'off';
  const cache = new Map();
  const running = new Map();
  let bytes = 0;
  let found;
  let lib;
  let browser = null;
  let timer;
  let active = 0;
  const waiting = [];

  const forget = (key) => {
    bytes -= cache.get(key).body.length;
    cache.delete(key);
  };

  const store = (key, shot) => {
    if (cache.has(key)) forget(key);
    cache.set(key, shot);
    bytes += shot.body.length;
    for (const old of cache.keys()) {
      if (bytes <= budget) break;
      forget(old);
    }
  };

  const shut = async () => {
    const was = browser;
    browser = null;
    clearTimeout(timer);
    if (was) await was.then((b) => b.close()).catch(() => {});
  };

  const open = () => {
    if (browser) return browser;
    const made = lib.chromium.launch({ headless: true, handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
    browser = made;
    made.then(
      (b) => b.on('disconnected', () => browser === made && (browser = null)),
      () => browser === made && (browser = null),
    );
    return made;
  };

  // A finished capture hands its slot straight to the next one waiting.
  const turn = async () => {
    clearTimeout(timer);
    if (active < captureLimit) active += 1;
    else await new Promise((go) => waiting.push(go));
  };

  const done = () => {
    const next = waiting.shift();
    if (next) return next();
    active -= 1;
    if (active === 0) timer = setTimeout(shut, idle).unref();
  };

  const shoot = async (b, { url, w, h, s, full, c }) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: s, colorScheme: c });
    let clock;
    try {
      const work = (async () => {
        await ctx.addInitScript(countGl);
        await preparePage(ctx);
        const page = await ctx.newPage();
        const res = await page.goto(url, { waitUntil: 'load', timeout: cap });
        if (!res?.ok()) throw new Error(`The page answered ${res?.status() ?? 'nothing'}`);
        const { tall, gl } = await waitForPage(page);
        if (full) {
          await page.setViewportSize({ width: w, height: Math.min(tall, tallest) });
          await page.evaluate(settle);
        }
        const body = await page.screenshot({ type: 'jpeg', quality: 80, animations: 'disabled', timeout: cap });
        return { body, tall, gl };
      })();
      const limit = new Promise((done) => {
        clock = setTimeout(() => done(null), cap);
      });
      return await Promise.race([work, limit]);
    } finally {
      clearTimeout(clock);
      ctx.close().catch(() => {});
    }
  };

  const capture = async (job) => {
    await turn();
    try {
      let b;
      try {
        b = await open();
      } catch (err) {
        if (/Executable doesn't exist/.test(err.message)) return none;
        return plain(500, `The still browser did not start: ${err.message.split('\n')[0]}`);
      }
      const shot = await shoot(b, job);
      return shot ? { code: 200, ...shot } : plain(504, `The still took longer than ${cap / 1000} s.`);
    } catch (err) {
      return plain(500, `The still failed: ${err.message.split('\n')[0]}`);
    } finally {
      done();
    }
  };

  const picture = ({ body, tall, gl }) => ({
    code: 200,
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'content-length': body.length, 'x-mock-tall': tall, 'x-mock-gl': gl },
    body,
  });

  // query is the request's URLSearchParams; url is the page as the hub serves it.
  const reply = async ({ id, path, url, query }) => {
    if (off) return none;
    found ??= findPlaywright();
    lib = await found;
    if (!lib) return none;
    const w = size(query.get('w'));
    const h = size(query.get('h'));
    if (!w || !h) return plain(400, `w and h must be whole numbers from 1 to ${largest}.`);
    const full = query.get('full') === '1';
    // A whole page is pictured at no more than its own size.
    const s = full ? fit(w, tallest, Math.min(snap(query.get('s')), 1)) : fit(w, h, snap(query.get('s')));
    // The board's light or dark setting, which the page follows.
    const c = query.get('c') === 'dark' ? 'dark' : 'light';
    const key = [id, path, w, h, s, full, c].join('\n');

    const kept = cache.get(key);
    if (kept) {
      cache.delete(key);
      cache.set(key, kept);
      return picture(kept);
    }
    let job = running.get(key);
    if (!job) {
      job = { stale: false };
      job.made = capture({ url, w, h, s, full, c }).then((shot) => {
        if (running.get(key) === job) running.delete(key);
        if (shot.code === 200 && !job.stale) store(key, shot);
        return shot;
      });
      running.set(key, job);
    }
    const shot = await job.made;
    return shot.code === 200 ? picture(shot) : shot;
  };

  // With a path, drops that page's pictures; without one, the whole board's.
  const drop = (id, path) => {
    const hit = (key) => {
      const [kid, kpath] = key.split('\n');
      return kid === id && (path === undefined || kpath === path);
    };
    for (const key of [...cache.keys()]) if (hit(key)) forget(key);
    for (const [key, job] of running) {
      if (!hit(key)) continue;
      job.stale = true;
      running.delete(key);
    }
  };

  return { reply, drop, close: shut };
};
