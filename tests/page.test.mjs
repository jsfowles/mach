// The board in a real browser: round panels, picks, comments, Full pages, the
// home page and the switcher. Runs in every engine the Playwright copy on this
// machine can launch. Run with: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { copy, files, source } from '../skills/mach/manifest.mjs';
import { findPlaywright } from '../skills/mach/board/playwright.mjs';
import { makeWorld, salon, salonTall } from './world.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pw = await findPlaywright();

// Each flow walks the page in order and collects what failed, so one run names
// every broken behaviour.
const flow = (body) => async (engine, w, name) => {
  const out = [];
  const ok = (label, pass, extra = '') => out.push(`${pass ? 'PASS' : 'FAIL'}  ${label}${extra ? `  (${typeof extra === 'string' ? extra : JSON.stringify(extra)})` : ''}`);
  await body(engine, w, name, ok);
  assert.deepEqual(out.filter((line) => line.startsWith('FAIL')), []);
};

const rounds = flow(async (engine, w, name, ok) => {
  w.save(w.nav, salonTall());
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  try {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const panel = (id, n) => `.row[data-id="${id}"] .round[data-round="${n}"]`;
    const state = () => page.evaluate(() => ({
      rows: [...document.querySelectorAll('.row')].filter((r) => !r.hidden).map((r) => r.dataset.id).join(),
      panels: [...document.querySelectorAll('.round')].filter((p) => !p.hidden && !p.closest('.row').hidden).map((p) => `${p.closest('.row').dataset.id}/${p.dataset.round}:${p.dataset.status}`).join(' '),
      tally: document.getElementById('tally').textContent,
      toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').firstElementChild.textContent,
    }));

    await page.goto(`${w.hub}/b/navigation/`);
    await page.waitForSelector('.row >> nth=3');
    await settle();
    await sleep(400);
    let st = await state();
    assert.ok(await page.locator('#report').isHidden());
    ok('every round is a panel, grouped under its option, with a tally in the bar', st.rows === '01,05,09,T' && st.panels === '01/1:open 05/1:open 05/2:open 09/1:open T/1:open' && st.tally === '0 kept·5 open', st);
    st = await page.evaluate(() => {
      const p = document.querySelector('.row[data-id="05"] .round[data-round="2"]');
      return {
        frames: [...p.querySelectorAll('.frame')].map((f) => f.dataset.size).join(),
        why: p.querySelector('.why').textContent,
        opt: document.querySelector('.row[data-id="05"] .opt').textContent,
        rail: !!document.querySelector('.rail, .card'),
        inside: (() => { const a = p.getBoundingClientRect(); return [...p.querySelectorAll('.view')].every((v) => { const b = v.getBoundingClientRect(); return b.left >= a.left && b.right <= a.right && b.top >= a.top && b.bottom <= a.bottom; }); })(),
      };
    });
    ok('a round panel holds its phone and desktop frames, its note; the rail is gone', st.frames === 'phone,desktop' && st.why === 'Second pass' && st.opt.includes('Before opening') && !st.rail && st.inside, st);

    const sizeAt = async () => page.evaluate(() => { const b = document.querySelector('.seg .keep').getBoundingClientRect(); const f = document.querySelector('.view').getBoundingClientRect(); return { h: Math.round(b.height), frame: Math.round(f.width) }; });
    const far = await sizeAt();
    await page.keyboard.press('1');
    await sleep(500);
    const near = await sizeAt();
    ok('buttons hold their size while frames zoom', far.h >= 14 && Math.abs(near.h - 26) <= 1 && near.frame > far.frame * 3, { far, near });
    await page.keyboard.press('0');
    await sleep(500);

    await page.click(`${panel('05', 2)} .keep`);
    await page.waitForFunction(() => document.querySelector('.row[data-id="05"] .round[data-round="2"]').dataset.status === 'kept');
    let b = await w.read(w.nav);
    st = await page.evaluate(() => ({ text: document.querySelector('.row[data-id="05"] .round[data-round="2"] .keep').textContent, pressed: document.querySelector('.row[data-id="05"] .round[data-round="2"] .keep').getAttribute('aria-pressed'), tally: document.getElementById('tally').textContent }));
    ok('Keep on a round saves to that round and shows once', b.options[1].rounds[1].status === 'kept' && b.options[1].rounds[0].status === 'open' && b.options[1].status === undefined && st.text === '✓ Kept' && st.pressed === 'true' && st.tally === '1 kept·4 open', { st, log: b.log.at(-1) });
    ok('the pick is logged with its round', b.log.at(-1).id === '05' && b.log.at(-1).round === 2 && b.log.at(-1).status === 'kept');

    await page.click(`${panel('05', 1)} .cut`);
    await page.waitForFunction(() => document.querySelector('.row[data-id="05"] .round[data-round="1"]').hidden);
    st = await state();
    ok('Cut removes the round from the canvas, with Undo offered', st.panels === '01/1:open 05/2:kept 09/1:open T/1:open' && st.tally === '1 kept·3 open·1 cut' && st.toast === 'Cut 05 Before opening, round 1' && (await w.read(w.nav)).options[1].rounds[0].status === 'cut', st);
    await page.click('#toast button');
    await page.waitForFunction(() => !document.querySelector('.row[data-id="05"] .round[data-round="1"]').hidden);
    st = await state();
    ok('Undo brings it back', st.panels.includes('05/1:open') && st.toast === '' && (await w.read(w.nav)).options[1].rounds[0].status === 'open', st);

    await page.click(`${panel('05', 2)} .cut`);
    await page.click('#toast button');
    await page.waitForSelector(`${panel('05', 2)}[data-status="kept"]`);
    ok('Undo on a kept round restores its pick', (await w.read(w.nav)).options[1].rounds[1].status === 'kept');

    await page.click(`${panel('09', 1)} .cut`);
    await page.waitForFunction(() => document.querySelector('.row[data-id="09"]').hidden);
    st = await state();
    ok('an option whose rounds are all cut leaves the canvas', st.rows === '01,05,T', st);
    await page.click('#tally button');
    st = await state();
    const shownCut = await page.evaluate(() => ({ back: getComputedStyle(document.querySelector('.row[data-id="09"] .back')).display, seg: getComputedStyle(document.querySelector('.row[data-id="09"] .seg')).display, pressed: document.querySelector('#tally button').getAttribute('aria-pressed'), focus: document.activeElement.closest('#tally') !== null }));
    ok('the cut count shows cut rounds again, faded, with Restore', st.rows === '01,05,09,T' && st.panels.includes('09/1:cut') && shownCut.back !== 'none' && shownCut.seg === 'none' && shownCut.pressed === 'true' && shownCut.focus, { st, shownCut });
    await page.click(`${panel('09', 1)} .back`);
    await page.waitForFunction(() => document.querySelector('.row[data-id="09"] .round').dataset.status === 'open');
    st = await state();
    ok('Restore reopens the round and the cut count goes away', st.tally === '1 kept·4 open' && (await w.read(w.nav)).options[2].rounds[0].status === 'open', st);

    const talk = `${panel('05', 1)} .talk`;
    ok('zoomed out, a round header keeps Round N and the pick and drops the rest', await page.evaluate((q) => getComputedStyle(document.querySelector(q)).display === 'none' && getComputedStyle(document.querySelector(q).closest('.head').querySelector('.seg')).display !== 'none', talk));
    await page.evaluate(() => { location.hash = '#05/1'; });
    await page.waitForSelector(talk, { state: 'visible' });
    await page.click(talk);
    await page.waitForSelector('#comments:not([hidden]) textarea');
    st = await page.evaluate(() => ({ focus: document.activeElement.id, round: document.getElementById('comment-round').value, sel: document.querySelector('.round.sel')?.dataset.round, pressed: document.querySelector('.row[data-id="05"] .round[data-round="1"] .talk').getAttribute('aria-pressed') }));
    ok('Comment on a round opens the panel on that round and marks it', st.focus === 'comment-text' && st.round === '1' && st.sel === '1' && st.pressed === 'true', st);
    await page.keyboard.type('Headline too big');
    w.cli('note', w.nav, '01', 'agent wrote this');
    await sleep(500);
    st = await page.evaluate(() => ({ value: document.getElementById('comment-text').value, focus: document.activeElement.id, axis: document.querySelector('.row[data-id="01"] .axis').textContent }));
    ok('an agent write while typing keeps the draft and shows on the canvas', st.value === 'Headline too big' && st.focus === 'comment-text' && st.axis.includes('agent wrote this'), st);
    const untouched = await page.evaluateHandle(() => document.querySelector('.row[data-id="01"] .talk').firstChild);
    await page.selectOption('#comment-round', '2');
    const switched = await page.evaluate((node) => ({
      unchanged: node.isConnected,
      selected: [...document.querySelectorAll('.round.sel')].map((el) => el.dataset.round),
      pressed: [...document.querySelectorAll('.talk[aria-pressed="true"]')].map((el) => el.closest('.round').dataset.round),
    }), untouched);
    ok('switching comments updates only the selected rounds', switched.unchanged && switched.selected.join() === '2' && switched.pressed.join() === '2', switched);
    await untouched.dispose();
    ok('switching comment rounds updates the address and leaves the draft behind', page.url().endsWith('#05/2') && await page.inputValue('#comment-text') === '');
    await page.selectOption('#comment-round', '1');
    ok('the draft returns on its own round', page.url().endsWith('#05/1') && await page.inputValue('#comment-text') === 'Headline too big');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');
    await page.waitForFunction(() => document.querySelectorAll('#comments .quotes li').length === 1);
    b = await w.read(w.nav);
    st = await page.evaluate(() => ({ talk: document.querySelector('.row[data-id="05"] .round[data-round="1"] .talk').textContent, said: document.querySelector('.row[data-id="05"] .round[data-round="1"] .talk').title, other: document.querySelector('.row[data-id="05"] .round[data-round="2"] .talk').title === '' }));
    ok('the comment saves to that round and counts on its Comment button', JSON.stringify(b.options[1].rounds[0].said) === '["Headline too big"]' && st.talk === 'Comment 1' && st.said === '“Headline too big”' && st.other && b.options[1].rounds[1].status === 'kept', st);
    await page.keyboard.press('Escape');
    await settle();
    ok('Esc closes the comment panel', await page.evaluate(() => document.getElementById('comments').hidden));

    await page.keyboard.press('0');
    await settle();
    const box = await page.evaluate(() => { const r = document.querySelector('.row[data-id="01"] .view').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.click(box.x, box.y);
    st = await page.evaluate(() => {
      const live = document.querySelector('.view[data-level="live"]');
      return { inert: live?.querySelector('iframe')?.inert, hint: live?.closest('.frame').querySelector('figcaption').innerText };
    });
    ok('one click enters a frame and its label says how to leave', st.inert === false && st.hint.includes('Esc to leave'), st);
    await page.mouse.click(box.x, 60 + 720);
    ok('a click outside leaves the frame', !(await page.evaluate(() => !!document.querySelector('.view[data-level="live"]'))));

    const tallBefore = await page.evaluate(() => document.querySelector('.row[data-id="T"] .view').offsetHeight);
    await page.click('#full');
    await sleep(400);
    st = await page.evaluate(() => ({ tall: [...document.querySelectorAll('.row[data-id="T"] .view')].map((v) => v.offsetHeight), short: document.querySelector('.row[data-id="01"] .view[style*="1440"]').offsetHeight, pressed: document.getElementById('full').getAttribute('aria-pressed') }));
    ok('Full pages stretches a long page to its whole height and leaves short pages alone', tallBefore === 844 && st.tall[0] === 844 + 2100 && st.tall[1] === 900 + 2100 && st.short === 900 && st.pressed === 'true', { tallBefore, st });
    await page.reload();
    await page.waitForSelector('.row >> nth=3');
    await page.keyboard.press('0');
    await page.waitForFunction(() => document.querySelector('.row[data-id="T"] .view').offsetHeight > 2000, null, { timeout: 8000 }).catch(() => {});
    await sleep(600);
    st = await page.evaluate(() => ({ tall: document.querySelector('.row[data-id="T"] .view').offsetHeight, pressed: document.getElementById('full').getAttribute('aria-pressed'), inView: (() => { const w = document.getElementById('world').getBoundingClientRect(); return w.bottom <= innerHeight + 1 && w.right <= innerWidth + 1; })() }));
    ok('Full pages is remembered after a reload and the canvas refits', st.tall === 2944 && st.pressed === 'true' && st.inView, st);
    await page.click('#full');
    await sleep(300);
    ok('turning it off returns frames to their size', (await page.evaluate(() => document.querySelector('.row[data-id="T"] .view').offsetHeight)) === 844);

    const legacy = salonTall();
    legacy.options[0].status = 'kept';
    legacy.options[2].status = 'cut';
    w.save(w.nav, legacy);
    await page.waitForFunction(() => document.querySelector('.row[data-id="09"]').hidden);
    st = await state();
    ok('an old board with picks on options reads as kept latest round and all rounds cut', st.panels === '01/1:kept 05/1:open 05/2:open T/1:open' && st.tally === '1 kept·3 open·1 cut', st);
    const sum = w.cli('summary', w.nav);
    ok('mock.mjs summary prints each round with its pick', sum.includes('01 In the chair [kept]') && sum.includes('round 1 [kept]: 01.html') && sum.includes('09 Two clients at once [cut]'), sum.slice(200));
    w.cli('cut', w.nav, '05', '--round', '1');
    w.cli('keep', w.nav, '05');
    b = await w.read(w.nav);
    ok('mock.mjs keep and cut take a round, and keep alone marks the latest', b.options[1].rounds[0].status === 'cut' && b.options[1].rounds[1].status === 'kept');

    b = salonTall(); b.options[2].hidden = true;
    w.save(w.nav, b);
    await page.waitForFunction(() => document.querySelectorAll('.row').length === 3);
    ok('a hidden option leaves the canvas', true);
    b = salonTall(); b.options[1].rounds = [];
    w.save(w.nav, b);
    await page.waitForFunction(() => !document.getElementById('notice').hidden);
    st = await page.evaluate(() => ({ note: document.getElementById('notice').textContent, rows: document.querySelectorAll('.row').length }));
    ok('a board with a broken option keeps the last good board usable', st.note.includes('last good version') && st.rows === 3, st);
    w.save(w.nav, salonTall());
    await page.waitForFunction(() => document.querySelectorAll('.row').length === 4);

    await page.setViewportSize({ width: 620, height: 700 });
    await sleep(300);
    st = await page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, fit: document.getElementById('zoom-fit').getBoundingClientRect().right <= innerWidth, full: document.getElementById('full').getBoundingClientRect().left >= 0 }));
    ok('at 620px wide the bar keeps its controls in view', !st.over && st.fit && st.full, st);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${w.hub}/b/navigation/`);
    await page.reload();
    await page.waitForSelector('.round .keep');
    await settle();
    st = await page.evaluate(() => {
      const bar = document.querySelector('.bar');
      const frame = document.querySelector('.view').getBoundingClientRect();
      return { fit: document.getElementById('zoom-fit').getBoundingClientRect().right <= innerWidth, over: bar.scrollWidth > bar.clientWidth,
        visible: frame.right > 0 && frame.left < innerWidth && frame.top < innerHeight && frame.bottom > 0 };
    });
    ok('after a narrow reload the canvas and Fit are visible', st.fit && !st.over && st.visible, st);
    await page.setViewportSize({ width: 1280, height: 800 });
    await sleep(300);
    st = await page.evaluate(() => { const t = document.getElementById('title'); const p = document.querySelector('.row[data-id="05"] .round[data-round="1"]'); const f = p.querySelector('.frames'); return { title: t.scrollWidth <= t.clientWidth, hug: Math.round(p.getBoundingClientRect().width - f.getBoundingClientRect().width) , k: getComputedStyle(document.getElementById('world')).getPropertyValue('--u') }; });
    ok('the board title is not trimmed, and a panel is no wider than its frames need', st.title && st.hug >= 0 && st.hug <= 40, st);
    ok('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

const hub = flow(async (engine, w, name, ok) => {
  const browser = await engine.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  try {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));

  w.cli('keep', w.wheel, '01');
  await page.goto(`${w.hub}/`);
  await page.waitForSelector('.tile >> nth=2');
  const checkTheme = async (surface) => {
    for (const [colorScheme, background] of [['dark', 'rgb(0, 0, 0)'], ['light', 'rgb(244, 242, 238)']]) {
      await page.emulateMedia({ colorScheme });
      await page.waitForFunction((color) => getComputedStyle(document.body).backgroundColor === color, background, { timeout: 3000 });
      const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
      ok(surface + ' follows ' + colorScheme + ' appearance', scheme === colorScheme, scheme);
    }
  };
  await checkTheme('home');
  const choose = (value) => page.check('#settings input[value="' + value + '"]');
  const selected = (value) => page.isChecked('#settings input[value="' + value + '"]');
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  await page.click('#gear');
  ok('settings default to System and Terracotta', await selected('System') && await selected('Terracotta'));
  await choose('Blue');
  await choose('Dark');
  ok('dark overrides a light system', await scheme() === 'dark');
  await page.keyboard.press('Escape');
  // A thumbnail shows the hub's still picture of the page, or the page itself
  // where there is no still.
  const pictures = () => page.waitForFunction(() => document.querySelectorAll('.thumb :is(.still, iframe)').length === 2);
  await pictures();
  let st = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('.shelf h2')].map((h) => h.textContent),
    titles: [...document.querySelectorAll('.tile h3 a')].map((a) => a.textContent),
    count: document.getElementById('count').textContent,
    fresh: document.querySelectorAll('.tile.fresh').length,
    frames: document.querySelectorAll('.thumb .view').length,
    blank: document.querySelector('.thumb p')?.textContent,
    facts: [...document.querySelectorAll('.facts')].map((p) => p.textContent),
  }));
  ok('home groups 3 boards under 2 projects', st.heads.join() === 'other,site' && st.titles.join() === 'Pricing page,Hair salon hero,Feature wheel' && st.count === '3 boards in 2 projects', JSON.stringify(st));
  ok('every unopened board is marked new; boards with options show a picture of their page', st.fresh === 3 && st.frames === 2 && st.blank === 'No options yet', JSON.stringify(st));
  ok('facts name options, kept, and the worktree', /^1 option · 1 kept/.test(st.facts[2]) && st.facts[1].startsWith('3 options'), JSON.stringify(st.facts));
  const fill = () => page.evaluate(() => {
    const f = document.querySelector('.thumb :is(.still, iframe)');
    const tb = f.closest('.thumb').getBoundingClientRect(); const fb = f.getBoundingClientRect();
    return { tw: Math.round(tb.width - 2), fw: Math.round(fb.width), th: Math.round(tb.height - 2), fh: Math.round(fb.height), over: document.documentElement.scrollWidth > innerWidth };
  });
  st = await fill();
  ok('the thumbnail picture fills its tile exactly', Math.abs(st.tw - st.fw) <= 2 && Math.abs(st.th - st.fh) <= 2 && !st.over, JSON.stringify(st));
  await page.setViewportSize({ width: 390, height: 800 });
  await sleep(200);
  st = await fill();
  ok('home fits a phone width and thumbnails rescale', !st.over && Math.abs(st.tw - st.fw) <= 2, JSON.stringify(st));
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.click('.tile:has-text("Hair salon hero") a');
  await page.waitForSelector('.row >> nth=2');
  await page.waitForSelector('#switch:enabled');
  st = await page.evaluate(() => ({
    path: location.pathname,
    label: document.getElementById('switch').getAttribute('aria-label'),
    title: document.querySelector('h1').textContent.trim(),
    dot: document.getElementById('switch').classList.contains('fresh'),
    open: document.getElementById('menu').matches(':popover-open'),
    frames: document.querySelectorAll('.frame').length,
  }));
  ok('a tile opens its board; the title is the switch button and says other boards changed', st.path === '/b/navigation/' && st.title === 'Hair salon hero' && st.dot && /Switch board, 2 changed/.test(st.label) && !st.open && st.frames === 8, JSON.stringify(st));
  await page.click('#gear');
  ok('the board restores home settings', await selected('Blue') && await selected('Dark') && await scheme() === 'dark');
  await page.emulateMedia({ colorScheme: 'dark' });
  await choose('Light');
  ok('light overrides a dark system', await scheme() === 'light');
  await choose('Teal');
  const kept = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--keep'));
  ok('Keep follows the new accent', kept.includes('#006d62'), kept);
  await choose('System');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#settings', { state: 'hidden' });
  await checkTheme('board');
  // Up close, a frame's page runs, loaded from the board's own path.
  await page.evaluate(() => document.querySelector('.row[data-id="01"] .link').click());
  await page.waitForSelector('.row[data-id="01"] .frame iframe', { state: 'attached' });
  st = await page.evaluate(() => document.querySelector('.row[data-id="01"] .frame iframe').getAttribute('src'));
  ok('frames load from the board\'s own path', st === '/b/navigation/f/01.html', st);

  const items = () => page.evaluate(() => ({
    open: document.getElementById('menu').matches(':popover-open'),
    heads: [...document.querySelectorAll('#menu h2')].map((h) => h.textContent),
    rows: [...document.querySelectorAll('#menu a')].map((a) => `${a.querySelector('.name')?.textContent ?? a.textContent}${a.getAttribute('aria-current') ? '*' : ''}${a.classList.contains('fresh') ? '!' : ''}`),
    more: [...document.querySelectorAll('#menu .more')].map((m) => m.textContent),
    thumbs: document.querySelectorAll('#menu .thumb .view').length,
    focus: document.activeElement.querySelector?.('.name')?.textContent ?? document.activeElement.textContent,
    box: (() => { const r = document.getElementById('menu').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top >= 40; })(),
  }));
  await page.click('#switch');
  await page.waitForSelector('#menu a >> nth=3');
  st = await items();
  ok('the menu lists every board, this repo first, with pictures and the current one marked and focused', st.open && st.heads.join() === 'site,other' && st.rows.join() === 'Hair salon hero*,Feature wheel!,Pricing page!,All boards' && st.thumbs === 2 && st.focus === 'Hair salon hero' && st.box, JSON.stringify(st));
  ok('each row says New, the worktree and the counts', /^New · wheel-task · 1 option · 1 kept/.test(st.more[1]) && /^nav-task · 3 options/.test(st.more[0]), JSON.stringify(st.more));
  await page.keyboard.press('ArrowDown');
  st = await items();
  ok('arrow keys move through the menu', st.focus === 'Feature wheel', st.focus);
  await page.keyboard.press('Escape');
  await sleep(150);
  st = await page.evaluate(() => ({ open: document.getElementById('menu').matches(':popover-open'), focus: document.activeElement.id }));
  ok('Esc closes the menu and returns focus to the button', !st.open && st.focus === 'switch', JSON.stringify(st));
  await page.click('#switch');
  await page.waitForSelector('#menu:popover-open');
  await page.mouse.click(900, 500);
  ok('a click outside closes the menu', !(await page.evaluate(() => document.getElementById('menu').matches(':popover-open'))));

  await page.click('#switch');
  await page.click('#menu a:has-text("Feature wheel")');
  await page.waitForSelector('.row');
  await page.waitForSelector('#switch:enabled');
  await page.click('#switch');
  await page.waitForSelector('#menu a >> nth=3');
  st = await items();
  ok('the menu switches boards; the board just left is no longer new', (await page.evaluate(() => location.pathname)) === '/b/wheel/' && st.rows.join() === 'Hair salon hero,Feature wheel*,Pricing page!,All boards', JSON.stringify(st.rows));
  await page.keyboard.press('Escape');

  const navBefore = JSON.stringify(await w.read(w.nav));
  w.cli('keep', w.wheel, '01');
  await page.waitForFunction(() => document.querySelector('.row[data-id="01"] .round').dataset.status === 'kept');
  await page.click('.row[data-id="01"] .keep');
  await page.waitForFunction(() => document.querySelector('.row[data-id="01"] .round').dataset.status === 'open');
  await page.click('.row[data-id="01"] .talk');
  await page.waitForSelector('#comment-text');
  const words = `Spin feels slow ${name} ${Date.now()}`;
  await page.keyboard.type(words);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter');
  await page.waitForFunction((t) => [...document.querySelectorAll('#comments .quotes li')].some((li) => li.textContent.includes(t)), words);
  const after = await w.read(w.wheel);
  ok('a pick and a comment save to this board only', after.options[0].rounds[0].status === 'open' && after.options[0].rounds[0].said?.includes(words) && JSON.stringify(await w.read(w.nav)) === navBefore, JSON.stringify(after.options[0]));
  await page.keyboard.press('Escape');

  w.cli('note', w.nav, '01', 'agent note from another chat');
  await page.waitForFunction(() => /2 changed/.test(document.getElementById('switch').getAttribute('aria-label')), null, { timeout: 9000 }).catch(() => {});
  st = await page.evaluate(() => document.getElementById('switch').getAttribute('aria-label'));
  ok('an agent edit on another board puts a dot on the switch button, with words for screen readers', /Feature wheel\. Switch board, 2 changed since you last looked/.test(st), st);
  ok('the agent edit went to the other board through the server', (await w.read(w.nav)).options[0].note.includes('agent note from another chat'));
  await page.click('#switch');
  await page.waitForSelector('#menu a.fresh');
  await page.click('#menu .all');
  await page.waitForSelector('.tile >> nth=2');
  st = await page.evaluate(() => [...document.querySelectorAll('.tile')].map((t) => `${t.querySelector('a').textContent}${t.classList.contains('fresh') ? '!' : ''}|${t.querySelector('.task').textContent}`));
  ok('All boards returns home, where unseen changes say New beside the worktree', st.join() === 'Pricing page!|New,Hair salon hero!|New · nav-task,Feature wheel|wheel-task', JSON.stringify(st));

  await page.setViewportSize({ width: 620, height: 700 });
  await page.goto(`${w.hub}/b/navigation/`);
  await page.waitForSelector('#switch:enabled');
  await page.click('#switch');
  await page.waitForSelector('#menu a >> nth=3');
  st = await items();
  const bar = await page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, fit: document.getElementById('zoom-fit').getBoundingClientRect().right <= innerWidth }));
  ok('at 620px wide the menu and zoom controls stay in view', st.box && !bar.over && bar.fit, JSON.stringify({ st: st.box, bar }));
  await page.setViewportSize({ width: 360, height: 640 });
  st = await items();
  ok('at 360px wide the menu still fits the screen', st.box && st.open, JSON.stringify(st.box));

  writeFileSync(join(w.pricing, 'board.json'), '{');
  await page.reload();
  await page.click('#switch:enabled');
  await page.waitForSelector('#menu a >> nth=3');
  await page.click('#menu .all');
  await page.waitForSelector('.tile >> nth=2');
  const titles = await page.locator('.tile h3').allTextContents();
  ok('one invalid board leaves both other boards reachable', titles.includes('Hair salon hero') && titles.includes('Feature wheel'), titles);

  ok('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

const zoom = flow(async (engine, w, name, ok) => {
  w.save(w.nav, salonTall());
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // Counts each time the board saves its view.
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      window.viewWrites = 0;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('mock-board-view')) window.viewWrites += 1;
        return set.call(this, key, value);
      };
    });
    await page.goto(`${w.hub}/b/navigation/#25%/2`);
    await page.waitForSelector('.row >> nth=3');
    await sleep(600);
    const writes = () => page.evaluate(() => window.viewWrites);
    const box = (pick) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }, pick);
    const inView = (b) => b.x >= 0 && b.x + b.w <= 1280 && b.y >= 60 && b.y + b.h <= 800;
    ok('a malformed round link falls back to the overview', inView(await box('#world')));
    const frame = '.row[data-id="09"] .view';
    const a = await box(frame);
    const at = { x: a.x + a.w / 2, y: a.y + a.h / 2 };
    await page.mouse.move(at.x, at.y);
    const saved = await writes();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.down('Meta');
      await page.mouse.wheel(0, -40);
      await page.keyboard.up('Meta');
      await sleep(60);
    }
    await sleep(700);
    const z = await box(frame);
    ok('zooming keeps the frame under the pointer in place', z.w > a.w * 3 && at.x >= z.x && at.x <= z.x + z.w && at.y >= z.y && at.y <= z.y + z.h, { a, z, at });
    const view = { writes: (await writes()) - saved, at: await page.evaluate(() => document.getElementById('world').style.transform) };
    await page.reload();
    await page.waitForSelector('.row >> nth=3');
    await sleep(600);
    view.back = await page.evaluate(() => document.getElementById('world').style.transform);
    ok('the view is saved once a zoom settles, and a reload brings it back', view.writes >= 1 && view.writes <= 2 && view.back === view.at, view);

    await page.evaluate(() => document.querySelector('.row[data-id="05"] .round[data-round="2"] .link').click());
    await sleep(600);
    let panel = await box('.row[data-id="05"] .round[data-round="2"]');
    let st = await page.evaluate(() => ({ hash: location.hash, sel: document.querySelector('.round.sel')?.dataset.round, toast: document.querySelector('#toast span').textContent }));
    ok('Link zooms to its round and puts its address in the bar', st.hash === '#05/2' && st.sel === '2' && inView(panel) && panel.h > 300 && (st.toast === 'Link copied' || st.toast.endsWith('#05/2')), { st, panel });

    await page.goto(`${w.hub}/b/navigation/#T/1`);
    await page.reload();
    await page.waitForSelector('.row >> nth=3');
    await sleep(900);
    panel = await box('.row[data-id="T"] .round');
    st = await page.evaluate(() => document.querySelector('.round.sel')?.closest('.row').dataset.id);
    ok('opening an address that ends in #id/round lands on that round', st === 'T' && inView(panel) && panel.h > 300, { st, panel });

    await page.keyboard.press('0');
    await sleep(600);
    const world = await box('#world');
    ok('0 fits the whole board again', inView(world), world);
    await page.click('#zoom-fit');
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    const repeated = await box('#world');
    ok('Fit lands at the same scale from a round or an overview', Math.abs(world.w - repeated.w) < 1 && Math.abs(world.h - repeated.h) < 1, { world, repeated });

    // The desktop frame of 09, shown up close so its page runs.
    const desk = '.row[data-id="09"] .frame[data-size="desktop"] iframe';
    await page.evaluate(() => document.querySelector('.row[data-id="09"] .link').click());
    await page.waitForSelector(`.row[data-id="09"] .frame[data-size="desktop"] .view[data-page] iframe`, { state: 'attached' });
    const ticks = async () => {
      const count = () => page.evaluate((q) => document.querySelector(q).contentWindow.ticks, desk);
      const from = await count();
      await sleep(400);
      return (await count()) - from;
    };
    // A loop that keeps its frame id, and can cancel and restart itself.
    await page.evaluate((q) => {
      const win = document.querySelector(q).contentWindow;
      win.ticks = 0;
      const loop = () => {
        win.ticks += 1;
        win.id = win.requestAnimationFrame(loop);
      };
      win.restart = () => {
        win.cancelAnimationFrame(win.id);
        win.id = win.requestAnimationFrame(loop);
      };
      loop();
    }, desk);
    const rate = await ticks();
    for (let i = 0; i < 8; i += 1) await page.keyboard.press('-');
    await sleep(700);
    const small = await ticks();
    // The page restarts its loop the moment it wakes, before its held frame runs.
    await page.evaluate((q) => {
      const frame = document.querySelector(q);
      const box = frame.closest('.view');
      new MutationObserver((_, watcher) => {
        if (box.dataset.level !== 'awake') return;
        watcher.disconnect();
        frame.contentWindow.restart();
      }).observe(box, { attributes: true, attributeFilter: ['data-level'] });
      document.querySelector('.row[data-id="09"] .link').click();
    }, desk);
    await sleep(900);
    const big = await ticks();
    ok('a script loop in a frame stops while the frame is tiny and runs again up close, once', small === 0 && big > 5 && big < rate * 1.5, { small, big, rate });

    await page.evaluate(() => document.querySelector('.row[data-id="01"] .link').click());
    await page.waitForSelector('.row[data-id="01"] .view[data-page] iframe', { state: 'attached' });
    await page.evaluate(() => { document.querySelector('.row[data-id="01"] .view[data-page] iframe').contentWindow.sameLoad = true; });
    w.cli('add', w.nav, 'X', '--name', 'Late', '--axis', 'Added while open', '--src', '01.html');
    await page.waitForSelector('.row >> nth=4');
    await sleep(400);
    ok('a new option arrives without reloading the frames already there', await page.evaluate(() => document.querySelector('.row[data-id="01"] .view[data-page] iframe').contentWindow.sameLoad === true));
    ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

// Each frame on the board: where it sits as row/round/size, its width, its
// level, and how its page and still show (null when it has none).
const views = (page) => page.evaluate(() => [...document.querySelectorAll('.view')].map((v) => {
  const frame = v.querySelector('iframe');
  const img = v.querySelector('.still');
  return {
    at: `${v.closest('.row').dataset.id}/${v.closest('.round').dataset.round}/${v.closest('.frame').dataset.size}`,
    wide: v.getBoundingClientRect().width,
    level: v.dataset.level,
    page: frame ? getComputedStyle(frame).visibility : null,
    still: img ? getComputedStyle(img).visibility : null,
  };
}));

// The salon board with three more rounds on its first option, so more frames
// are big enough to run than may run at once, and a wait until they settle.
const crowded = () => {
  const board = salonTall();
  for (const src of ['05.html', '09.html', '01.html']) board.options[0].rounds.push({ src, note: 'More' });
  return board;
};
const settled = (page) => page.waitForFunction(() => document.querySelectorAll('.view[data-level="awake"][data-page]').length === 1 && [...document.querySelectorAll('.view[data-level="still"][data-still]')].filter((v) => v.getBoundingClientRect().width > 0).length === 15, null, { timeout: 20000 }).catch(() => {});

// What each frame shows: its page when big enough to watch, one page running
// at most, a still everywhere else and while the canvas moves, and for a cut
// round no page and no still until it is shown.
const levels = flow(async (engine, w, name, ok) => {
  const board = crowded();
  writeFileSync(join(w.nav, 'gone.html'), '<!doctype html><title>Gone</title><p>Gone</p>');
  board.options[2].rounds.push({ src: 'gone.html', note: 'Cut', status: 'cut' });
  w.save(w.nav, board);
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 2000 } });
  try {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    const asked = [];
    page.on('request', (r) => r.url().includes('/still/') && asked.push(new URL(r.url())));

    await page.goto(`${w.hub}/b/navigation/`);
    await settled(page);
    let st = await views(page);
    const big = st.filter((v) => v.wide >= 240).length;
    const shown = st.every((v) => (v.level === 'awake' ? v.page === 'visible' : v.wide === 0 || (v.level === 'still' && v.page === null && v.still === 'visible')));
    ok('one big frame runs and every other visible frame shows a still', big === 8 && st.filter((v) => v.level === 'awake').length === 1 && shown, { big, st: st.map((v) => `${v.at}:${v.level}:${v.page}:${v.still}`).join(' ') });
    const gone = (u) => u.pathname.endsWith('/gone.html');
    await sleep(1500);
    ok('a cut round loads no page and asks for no still while it is hidden', !asked.some(gone) && st.filter((v) => v.at.startsWith('09/2/')).every((v) => v.page === null), asked.filter(gone).length);

    // Another visit, now that the hub has the stills. It notes whether a long
    // timer ran before the first still was asked for, the longest wait for a
    // still, and each frame that ever loaded a page. A visit shows what a
    // board does with its stills ready only when each came back fast, so one
    // where the hub took a still first is made again.
    const visit = async (hash, rest) => {
      let seen;
      for (let i = 0; i < 3 && !(seen?.longest < 60); i += 1) {
        const back = await browser.newPage({ viewport: { width: 1600, height: 2000 } });
        back.on('pageerror', (e) => errors.push(String(e)));
        await back.addInitScript(() => {
          if (window !== top) return;
          const set = window.setTimeout;
          let waited = false;
          const timed = (run) => (...more) => {
            waited = true;
            run(...more);
          };
          window.setTimeout = (run, ms, ...more) => set(ms >= 150 ? timed(run) : run, ms, ...more);
          const ask = window.fetch;
          window.longest = 0;
          window.fetch = (...more) => {
            const out = ask(...more);
            if (!String(more[0]).includes('still/')) return out;
            window.early ??= !waited;
            const at = performance.now();
            const note = () => {
              window.longest = Math.max(window.longest, performance.now() - at);
            };
            out.then(note, note);
            return out;
          };
          window.paged = new Set();
          new MutationObserver((list) => {
            for (const m of list) for (const n of m.addedNodes) if (n.nodeName === 'IFRAME') window.paged.add(n.closest('.view'));
          }).observe(document, { childList: true, subtree: true });
        });
        await back.goto(`${w.hub}/b/navigation/${hash}`);
        await rest(back);
        seen = await back.evaluate(() => ({ early: window.early, longest: Math.round(window.longest), pages: window.paged.size, spare: [...window.paged].filter((v) => v?.dataset.level !== 'awake').length }));
        await back.close();
      }
      return seen;
    };
    const plain = await visit('', settled);
    ok('a board asks for its stills as soon as it is drawn', plain.early === true, plain);
    ok('a board whose stills are ready loads only the pages that run', plain.longest < 60 && plain.pages === 1 && plain.spare === 0, plain);
    const linked = await visit('#01/4', async (back) => {
      await back.waitForSelector('.row[data-id="01"] .round[data-round="4"].sel', { timeout: 10000 }).catch(() => {});
      await sleep(1200);
    });
    ok('a board opened by a link to a round loads only the pages that run there', linked.longest < 60 && linked.pages > 0 && linked.spare === 0, linked);

    // Notes what frames show the moment the canvas starts to move.
    await page.evaluate(() => {
      const stage = document.querySelector('.stage');
      new MutationObserver(() => {
        if (!stage.classList.contains('moving') || window.seen) return;
        window.seen = {
          pages: [...document.querySelectorAll('.view[data-still] iframe')].map((f) => getComputedStyle(f).visibility),
          stills: [...document.querySelectorAll('.view[data-still] .still')].map((i) => getComputedStyle(i).visibility),
        };
      }).observe(stage, { attributes: true, attributeFilter: ['class'] });
    });
    await page.mouse.move(800, 250);
    await page.mouse.down();
    await page.mouse.move(840, 270, { steps: 4 });
    await page.mouse.up();
    st = await page.evaluate(() => window.seen);
    ok('while the canvas moves, pages hide behind their stills', st?.pages.length >= 1 && st.pages.every((v) => v === 'hidden') && st.stills.every((v) => v === 'visible'), st);

    await sleep(400);
    const desk = '.row[data-id="01"] .round[data-round="1"] .frame[data-size="desktop"] iframe';
    const other = '.row[data-id="05"] .round[data-round="1"] .frame[data-size="desktop"] iframe';
    const phone = '.row[data-id="01"] .round[data-round="1"] .frame[data-size="phone"] .still';
    // Open both pages so reloads can be checked against a paused, used page.
    for (const q of [other, desk]) {
      await page.evaluate((q) => document.querySelector(q.replace('iframe', '.veil')).click(), q);
      await page.waitForSelector(q.replace('iframe', '.view[data-level="live"][data-page]'));
      ok('a tap immediately takes over playback', await page.locator('.view:is([data-level="live"], [data-level="awake"])').count() === 1);
    }
    const before = await page.evaluate(([d, o, p]) => {
      document.querySelector(d).contentWindow.sameLoad = true;
      document.querySelector(o).contentWindow.sameLoad = true;
      return document.querySelector(p).src;
    }, [desk, other, phone]);
    appendFileSync(join(w.nav, '01.html'), '<p>Changed</p>');
    await page.waitForFunction(([d, p, was]) => document.querySelector(d)?.contentWindow.sameLoad !== true && document.querySelector(p)?.src !== was, [desk, phone, before], { timeout: 10000 }).catch(() => {});
    st = await page.evaluate(([d, o]) => {
      const look = (q) => {
        const frame = document.querySelector(q);
        return frame ? (frame.contentWindow.sameLoad ? 'same' : 'fresh') : 'gone';
      };
      return { desk: look(d), other: look(o) };
    }, [desk, other]);
    const again = asked.filter((u) => u.pathname.endsWith('/01.html') && u.searchParams.get('v') === '1').map((u) => u.searchParams.get('w'));
    ok('a changed page reloads where it runs, other pages stay, and its stills are taken again', st.desk === 'fresh' && st.other === 'same' && again.includes('390'), { st, again });

    // An editor that saves through a temp file and renames it over the page.
    await page.evaluate(([d, o]) => {
      document.querySelector(d).contentWindow.sameLoad = true;
      document.querySelector(o).contentWindow.sameLoad = true;
    }, [desk, other]);
    const temp = join(w.nav, '05.html.tmp.1.abc');
    writeFileSync(temp, `${readFileSync(join(w.nav, '05.html'), 'utf8')}<p>Saved</p>`);
    renameSync(temp, join(w.nav, '05.html'));
    await page.waitForFunction((o) => document.querySelector(o)?.contentWindow.sameLoad !== true, other, { timeout: 5000 }).catch(() => {});
    await sleep(500);
    st = await page.evaluate(([d, o]) => ({ desk: document.querySelector(d)?.contentWindow.sameLoad === true, other: document.querySelector(o)?.contentWindow.sameLoad === true }), [desk, other]);
    ok('a page saved through a temp file reloads alone', st.other === false && st.desk === true, st);

    await page.click('#tally button');
    const cutViews = '.row[data-id="09"] .round[data-round="2"] .view';
    await page.waitForFunction((q) => [...document.querySelectorAll(q)].every((v) => v.querySelector('.still') && (v.dataset.level === 'awake' || getComputedStyle(v.querySelector('.still')).visibility === 'visible')), cutViews, { timeout: 8000 }).catch(() => {});
    st = await page.evaluate((q) => [...document.querySelectorAll(q)].map((v) => {
      const img = v.querySelector('.still');
      return { level: v.dataset.level, page: Boolean(v.querySelector('iframe')), shown: Boolean(img) && getComputedStyle(img).visibility === 'visible', fill: img ? img.getBoundingClientRect().height / v.getBoundingClientRect().height : 0 };
    }), cutViews);
    ok('a cut round shown again gets its stills then, each filling its frame, and loads no page unless it runs', st.length === 2 && st.every((v) => (v.level === 'awake' || (v.shown && !v.page)) && Math.abs(1 - v.fill) < 0.001) && asked.some(gone), st);
    const cutImages = page.locator(cutViews + ' .still');
    const previous = await cutImages.first().getAttribute('src');
    await page.click('#tally button');
    await cutImages.first().waitFor({ state: 'detached', timeout: 5000 });
    ok('hiding a round releases both stills', await cutImages.count() === 0);
    await page.click('#tally button');
    await cutImages.nth(1).waitFor({ state: 'attached', timeout: 8000 });
    ok('showing it again loads fresh images', await cutImages.first().getAttribute('src') !== previous);
    ok('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

// At reading size the frame stays put. On a phone a tap also zooms the board.
const example = async (engine, w) => {
  w.cli('demo');
  const browser = await engine.launch({ headless: true });
  try {
    for (const [size, width, height] of [['desktop', 1520, 1285], ['tablet', 820, 1180], ['phone', 390, 844]]) {
      const touch = size !== 'desktop';
      const viewport = { width, height };
      const page = await browser.newPage({ viewport, hasTouch: touch });
      page.setDefaultTimeout(5000);
      await page.goto(`${w.hub}/b/listening-room/${touch ? '' : '#01/2'}`);
      const frame = page.locator(`.row[data-id="01"] .round[data-round="2"] .frame[data-size="${size}"]`);
      const cover = frame.locator('.veil');
      await frame.locator('iframe').waitFor({ state: 'attached' });
      if (touch) await cover.tap();
      else {
        await cover.hover();
        assert.equal(await cover.evaluate((node) => getComputedStyle(node, '::after').content), 'none');
        await cover.click();
      }
      await frame.locator('[data-level="live"][data-page]').waitFor();
      await frame.getByText('Active', { exact: true }).waitFor();
      assert.notEqual(await frame.locator('iframe').getAttribute('loading'), 'lazy');
      assert.equal(await page.locator('.view:not([data-level="live"]) iframe[loading="eager"]').count(), 0);
      const button = frame.frameLocator('iframe').getByRole('button');
      assert.equal(await button.textContent(), 'Reserve a seat');
      assert.ok(await button.evaluate((node) => node.matches(':focus') && getComputedStyle(node).outlineStyle !== 'none'), size);
      if (touch) await button.tap();
      else await page.keyboard.press('Enter');
      assert.equal(await button.textContent(), 'Release seat');
      await button.click();
      assert.equal(await button.textContent(), 'Reserve a seat');
      await page.keyboard.press('Escape');
      await cover.waitFor();
      assert.ok(await cover.evaluate((node) => node === document.activeElement));
      await page.close();
    }
  } finally {
    await browser.close();
  }
};

// With stills off, the hub answers with no picture and frames show their pages.
const bare = flow(async (engine, w, name, ok) => {
  const board = salonTall();
  // A cover with no background of its own, so its thumbnail shows what is
  // behind the page.
  board.options[0].rounds[0].src = 'plain.html';
  writeFileSync(join(w.nav, 'plain.html'), '<!doctype html><p>Plain</p><input aria-label="Name">');
  w.save(w.nav, board);
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    const none = (q) => page.evaluate((s) => document.querySelectorAll(s).length === 0, q);
    await page.goto(`${w.hub}/`);
    const thumbs = await page.waitForFunction(() => document.querySelectorAll('.thumb iframe').length === 2, null, { timeout: 10000 }).then(() => true, () => false);
    ok('thumbnails show their pages', thumbs && (await none('.thumb .still')));
    const cover = '.thumb[data-src*="/b/navigation/"]';
    await page.waitForSelector(`${cover} [data-page]`, { timeout: 10000 }).catch(() => {});
    const b = await page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON(), cover);
    const c = b ? firstPixel(await page.screenshot({ clip: { x: b.x + b.width * 0.75, y: b.y + b.height * 0.75, width: 2, height: 2 } })) : [];
    ok('a thumbnail of a page with no background shows it on white, as it is alone', c.length === 3 && c.every((x) => x > 240), c);
    await page.goto(`${w.hub}/b/navigation/`);
    await page.waitForSelector('.row >> nth=3');
    const all = await page.waitForFunction(() => [...document.querySelectorAll('.view')].every((v) => v.querySelector('iframe')), null, { timeout: 10000 }).then(() => true, () => false);
    ok('every frame shows its page', all && (await none('.view .still')));
    const phone = '.row[data-id="01"] .round[data-round="1"] .frame[data-size="phone"]';
    await page.locator(`${phone} .veil`).press('Enter');
    await page.waitForSelector(`${phone} [data-level="live"][data-page]`);
    ok('Enter selects the same round as a click', page.url().endsWith('#01/1'));
    const field = page.frameLocator(`${phone} iframe`).locator('input');
    await field.fill('Alex');
    w.cli('round', w.nav, '01', '--src', '05.html');
    await page.waitForSelector('.row[data-id="01"] .round[data-round="2"]');
    ok('an appended round preserves the live input in the first round', await field.inputValue() === 'Alex');

    // Hold the first response after the server has saved the pick. An agent
    // then makes a second pick and the event stream shows it before release.
    await page.evaluate(() => {
      const read = window.fetch;
      window.fetch = async (...args) => {
        const response = await read(...args);
        if (response.url.endsWith('/api/pick')) {
          window.fetch = read;
          await new Promise((done) => { window.releasePick = done; });
        }
        return response;
      };
      document.querySelector('.row[data-id="01"] .keep').click();
    });
    await page.waitForFunction(() => !!window.releasePick);
    w.cli('keep', w.nav, '05', '--round', '1');
    const picked = '.row[data-id="05"] .round[data-status="kept"]';
    await page.waitForSelector(picked);
    const refreshed = page.waitForResponse((res) => res.url().endsWith('/api/board'), { timeout: 4000 });
    await page.evaluate(() => window.releasePick());
    await refreshed;
    ok('a late pick response cannot erase newer feedback on screen', await page.locator(picked).count() === 1);
    ok('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

// What can go wrong around a frame: a light or dark switch, stills the hub
// fails to take or gives no answer for, a page that changes while focus is
// elsewhere, and a second click on a frame still opening.
const faults = flow(async (engine, w, name, ok) => {
  const board = crowded();
  w.save(w.nav, board);
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 2000 }, colorScheme: 'dark' });
  try {
    const errors = [];
    page.on('pageerror', (e) => String(e).includes('/still/') || errors.push(String(e)));
    const asked = [];
    page.on('request', (r) => r.url().includes('/still/') && asked.push(new URL(r.url())));
    const asks = (file) => asked.filter((u) => u.pathname.endsWith(`/still/${file}`)).length;
    // The frames showing a file that have a place on the board.
    const showing = async (file) => {
      const rounds = board.options.flatMap((o) => o.rounds.map((r, i) => r.src === file && !r.status && `${o.id}/${i + 1}/`)).filter(Boolean);
      return (await views(page)).filter((v) => v.wide > 0 && rounds.some((at) => v.at.startsWith(at)));
    };

    await page.goto(`${w.hub}/b/navigation/`);
    await settled(page);
    ok('stills are asked for in the light or dark setting of the browser', asked.length > 0 && asked.every((u) => u.searchParams.get('c') === 'dark'));
    let from = asked.length;
    await page.emulateMedia({ colorScheme: 'light' });
    await sleep(1500);
    ok('a switch to light asks for light stills', asked.slice(from).filter((u) => u.searchParams.get('c') === 'light').length >= 10, asked.length - from);

    await page.route('**/still/05.html?*', (r) => r.fulfill({ status: 500, body: 'No' }));
    from = asks('05.html');
    appendFileSync(join(w.nav, '05.html'), '<p>Changed</p>');
    await sleep(1500);
    const first = asks('05.html') - from;
    // Past the 3 s a frame waits before asking again for a still with no answer.
    await sleep(2500);
    const five = await showing('05.html');
    ok('a still the hub fails to take after a change is not asked for again, and its frames show their pages', first >= 1 && asks('05.html') - from === first && five.length > 0 && five.every((v) => v.page === 'visible' && v.still === null), { first, five });
    await page.unroute('**/still/05.html?*');
    from = asks('05.html');
    appendFileSync(join(w.nav, '05.html'), '<p>Fixed</p>');
    await sleep(2500);
    const healed = await showing('05.html');
    ok('a frame whose still failed asks again when its page changes, and gets its still', asks('05.html') - from >= 1 && healed.every((v) => v.still !== null), { asks: asks('05.html') - from, healed });

    // Sharper stills of 09 fail, in light only.
    await page.route('**/still/09.html?*', (r) => {
      const q = new URL(r.request().url()).searchParams;
      return q.get('c') === 'light' && Number(q.get('s')) >= 0.5 ? r.fulfill({ status: 500, body: 'No' }) : r.continue();
    });
    from = asks('09.html');
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('=');
    await sleep(2000);
    const sharp = asks('09.html') - from;
    await sleep(2000);
    const nine = await showing('09.html');
    ok('a sharper still the hub fails to take is not asked for again, and the frame keeps its still', sharp >= 1 && asks('09.html') - from === sharp && nine.every((v) => v.still !== null), { sharp, nine });
    const dark = page.waitForResponse((r) => r.url().includes('/still/09.html') && r.url().includes('c=dark'), { timeout: 15000 }).catch(() => null);
    await page.emulateMedia({ colorScheme: 'dark' });
    await dark;
    await sleep(500);
    from = asked.length;
    await page.emulateMedia({ colorScheme: 'light' });
    await sleep(2000);
    const again = asked.slice(from).filter((u) => u.pathname.endsWith('/still/09.html') && u.searchParams.get('c') === 'light').length;
    ok('after a switch to dark and back, a frame whose sharper still failed asks again', again >= 1, again);
    await page.unroute('**/still/09.html?*');

    await page.route('**/still/**', (r) => r.abort());
    await page.goto(`${w.hub}/`);
    await sleep(1000);
    const blank = await page.evaluate(() => document.querySelectorAll('.thumb .still').length);
    await page.unroute('**/still/**');
    const back = await page.waitForFunction(() => document.querySelectorAll('.thumb .still').length === 2, null, { timeout: 10000 }).then(() => true, () => false);
    ok('a thumbnail whose still got no answer asks again', blank === 0 && back, { blank });

    // The board kept the zoom from before, so fit it again.
    await page.goto(`${w.hub}/b/navigation/`);
    await page.waitForSelector('.row >> nth=3');
    await page.keyboard.press('0');
    await settled(page);
    const open = await page.evaluate(() => {
      const v = document.querySelector('.view[data-level="awake"][data-page]');
      const r = v.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, file: v.querySelector('iframe').src.split('/').pop() };
    });
    await page.mouse.click(open.x, open.y);
    await page.waitForSelector('.view[data-level="live"][data-page]');
    await page.evaluate(() => {
      document.querySelector('.view[data-level="live"] iframe').contentWindow.sameLoad = true;
      document.querySelector('#zoom-in').focus();
    });
    appendFileSync(join(w.nav, open.file), '<p>Changed again</p>');
    const reloaded = await page.waitForFunction(() => {
      const frame = document.querySelector('.view[data-level="live"] iframe');
      return frame && frame.contentWindow.sameLoad !== true && frame.contentDocument?.readyState === 'complete';
    }, null, { timeout: 10000 }).then(() => true, () => false);
    await sleep(300);
    ok('a page that changes while open reloads and leaves focus where it was', reloaded && (await page.evaluate(() => document.activeElement?.id === 'zoom-in')), open.file);

    await page.keyboard.press('Escape');
    await page.route('**/f/*.html', async (r) => {
      await sleep(1500);
      await r.continue().catch(() => {});
    });
    const at = await page.evaluate(() => {
      const r = [...document.querySelectorAll('.view[data-level="still"]')].map((v) => v.getBoundingClientRect()).find((b) => b.width >= 240 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight);
      return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(at.x, at.y);
    await sleep(150);
    await page.mouse.click(at.x, at.y);
    await sleep(300);
    const st = await page.evaluate(() => ({ hash: location.hash, live: document.querySelectorAll('.view[data-level="live"]').length, painted: document.querySelectorAll('.view[data-level="live"][data-page]').length }));
    const active = page.locator('.frame:has(.view[data-level="live"]) strong.hint');
    ok('Active stays hidden while the page is opening', !(await active.isVisible()));
    ok('the exit hint stays available while opening', await page.locator('.frame:has(.view[data-level="live"]) span.hint').isVisible());
    await page.unroute('**/f/*.html');
    ok('a second click on a frame still opening keeps it open and its round selected', st.hash !== '' && st.live === 1 && st.painted === 0, st);
    await page.evaluate(() => document.querySelector('#zoom-in').focus());
    const painted = await page.waitForSelector('.view[data-level="live"][data-page]', { timeout: 10000 }).then(() => true, () => false);
    ok('Active appears when the page is ready', await active.isVisible());
    await sleep(100);
    ok('a frame that opens after focus moved elsewhere leaves focus there', painted && (await page.evaluate(() => document.activeElement?.id === 'zoom-in')));

    // The canvas's stills come slowly, so it still has a queue when the board
    // menu opens; the menu's pictures go first.
    const slow = /\/b\/navigation\/still\//;
    await page.route(slow, async (r) => {
      await sleep(300);
      await r.continue().catch(() => {});
    });
    await page.emulateMedia({ colorScheme: 'dark' });
    await sleep(100);
    const opened = asked.length;
    await page.click('#switch');
    await page.waitForRequest((r) => /\/b\/(?!navigation\/)[^/]+\/still\//.test(r.url()), { timeout: 15000 }).catch(() => {});
    const order = asked.slice(opened).findIndex((u) => !u.pathname.startsWith('/b/navigation/'));
    ok('thumbnails in the board menu get their stills ahead of the canvas', order >= 0 && order < 4, { order, after: asked.length - opened });
    await page.unroute(slow);
    ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

// The first pixel of a PNG, as [r, g, b]. No row filter changes the first
// pixel, so its bytes come straight from the inflated data.
const firstPixel = (png) => {
  const parts = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  return [...inflateSync(Buffer.concat(parts)).subarray(1, 4)];
};

// A page taking over from its still, or loaded only to sleep, starts where a
// still shows it, with its animations ended. A page dark by its own
// color-scheme shows dark on the board, as in its still.
const handover = flow(async (engine, w, name, ok) => {
  writeFileSync(join(w.nav, 'fade.html'), '<!doctype html><style>body{margin:0}main{height:100vh;background:#246;animation:in 1.2s ease-out both}@keyframes in{from{opacity:0}}</style><main></main>');
  writeFileSync(join(w.nav, 'dark.html'), '<!doctype html><meta name="color-scheme" content="dark"><p style="color:white">Dark</p>');
  const board = salon();
  const one = (id, title, src) => ({ id, name: title, axis: title, note: '', rounds: [{ src, note: 'First pass' }] });
  board.options = [one('F', 'Fades in', 'fade.html'), one('D', 'Dark', 'dark.html'), one('Q', 'Fades in with a query', 'fade.html?x=1')];
  w.save(w.nav, board);
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  // Desktop frames are big enough to run, phone frames are not.
  const page = await browser.newPage({ viewport: { width: 1600, height: 2000 } });
  try {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const view = (id, size) => `.row[data-id="${id}"] .frame[data-size="${size}"] .view`;
    const opacity = (q) => page.evaluate((s) => {
      const main = document.querySelector(`${s} iframe`)?.contentDocument?.querySelector('main');
      return main ? Number(getComputedStyle(main).opacity) : null;
    }, q);
    // The color at a spot three quarters into a frame, away from its text.
    const pixel = async (q, on = page) => {
      const b = await on.evaluate((s) => document.querySelector(s).getBoundingClientRect().toJSON(), q);
      return firstPixel(await on.screenshot({ clip: { x: b.x + b.width * 0.75, y: b.y + b.height * 0.75, width: 2, height: 2 } }));
    };

    // Stills held back: every frame shows its page meanwhile.
    const held = /\/still\//;
    await page.route(held, async (route) => {
      await sleep(1500);
      await route.continue().catch(() => {});
    });
    await page.goto(`${w.hub}/b/navigation/`);
    const early = await page.waitForFunction(() => {
      const views = [...document.querySelectorAll('.view')];
      return views.length === 6 && views.every((v) => 'page' in v.dataset);
    }, null, { timeout: 1200 }).then(() => true, () => false);
    await page.unroute(held);
    ok('a frame whose still is not taken yet shows its page meanwhile', early);

    const ready = await page.waitForFunction((qs) => qs.every((q) => document.querySelector(q)), [`${view('Q', 'phone')}[data-page]`, `${view('F', 'phone')}[data-level="still"][data-still]`, `${view('D', 'desktop')}[data-level="awake"][data-page]`, `${view('D', 'phone')}[data-level="still"][data-still]`], { timeout: 20000 }).then(() => true, () => false);
    await sleep(500);
    const asleep = await opacity(view('Q', 'phone'));
    ok('a page with no still, loaded to sleep, shows its animations ended', ready && asleep === 1, { ready, asleep });

    const shown = await pixel(view('D', 'desktop'));
    const pictured = await pixel(view('D', 'phone'));
    ok('a page dark by its own color-scheme shows dark, as its still does', [shown, pictured].every((c) => c[0] + c[1] + c[2] < 150), { shown, pictured });

    await page.evaluate((s) => {
      document.querySelector(`${s} iframe`).contentWindow.sameLoad = true;
    }, view('Q', 'phone'));
    appendFileSync(join(w.nav, 'fade.html'), '<p>Changed</p>');
    const again = await page.waitForFunction((s) => {
      const frame = document.querySelector(`${s} iframe`);
      return frame && frame.contentWindow.sameLoad !== true && frame.contentDocument?.readyState === 'complete';
    }, view('Q', 'phone'), { timeout: 10000 }).then(() => true, () => false);
    await sleep(600);
    const reloaded = await opacity(view('Q', 'phone'));
    ok('a page loaded to sleep that reloads in place shows its animations ended too', again && reloaded === 1, { again, reloaded });

    await page.evaluate(() => document.querySelector('.row[data-id="F"] .link').click());
    const playing = await page.waitForFunction((s) => {
      const doc = document.querySelector(`${s}[data-level="awake"][data-page] iframe`)?.contentDocument;
      return doc?.getAnimations().some((run) => run.playState === 'running');
    }, view('F', 'desktop'), { timeout: 3000 }).then(() => true, () => false);
    ok('zooming to a still autoplays the entrance animation', playing);
    await page.click('#zoom-fit');
    await page.waitForSelector(`${view('D', 'desktop')}[data-level="awake"]`);
    const f = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().toJSON(), view('F', 'phone'));
    await page.mouse.click(f.x + f.width / 2, f.y + f.height / 2);
    await page.waitForSelector(`${view('F', 'phone')}[data-level="live"][data-page]`, { timeout: 10000 }).catch(() => {});
    const opened = await opacity(view('F', 'phone'));
    ok('a page taking over from its still starts as the still shows it', opened !== null && opened > 0.99, opened);

    appendFileSync(join(w.nav, 'fade.html'), '<style>main{animation-duration:10s}</style><p id="updated">Updated</p>');
    const replay = await page.waitForFunction((s) => {
      const frame = document.querySelector(`${s}[data-level="live"][data-page][data-still] iframe`);
      const doc = frame?.contentDocument;
      return doc?.querySelector('#updated') && (doc.getAnimations()[0]?.playState ?? 'missing');
    }, view('F', 'phone'), { timeout: 10000 }).then((state) => state.jsonValue(), () => 'no reload');
    ok('a live page replays its animation on a file change', replay === 'running', replay);

    const night = await browser.newPage({ viewport: { width: 1600, height: 2000 }, colorScheme: 'dark' });
    await night.goto(`${w.hub}/b/navigation/`);
    const up = await night.waitForSelector(`${view('D', 'desktop')}[data-level="awake"][data-page]`, { timeout: 20000 }).then(() => true, () => false);
    await sleep(300);
    const dusk = await pixel(view('D', 'desktop'), night);
    ok('in dark mode too, a page dark by its own color-scheme shows dark', up && dusk[0] + dusk[1] + dusk[2] < 150, dusk);

    await night.click('#full');
    await night.click('#zoom-fit');
    const preview = night.locator(view('F', 'desktop'));
    await preview.locator('.still').waitFor();
    await preview.locator('.veil').click();
    await preview.locator('iframe').waitFor({ state: 'attached' });
    await sleep(500);
    ok('an automatic Full pages refit keeps the opened preview interactive', await preview.evaluate((v) => v.dataset.level === 'live' && 'page' in v.dataset && !v.querySelector('iframe').inert));
    await night.click('#zoom-fit');
    ok('explicit Fit exits the opened preview', await night.locator('.view[data-level="live"]').count() === 0);
    ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
  }
});

// Picks and comments sent at once must all land: the server queues its writes.
// A board in a hidden tab lets go of its event stream, as a browser allows
// six connections to one server, and catches up on what changed when shown.
const tabs = flow(async (engine, w, name, ok) => {
  const browser = await engine.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    // Hides or shows a tab, as a switch of tabs would.
    const show = (page, on) => page.evaluate((shown) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !shown });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (shown ? 'visible' : 'hidden') });
      document.dispatchEvent(new Event('visibilitychange'));
    }, on);
    const others = [];
    for (let i = 0; i < 6; i += 1) {
      const other = await ctx.newPage();
      await other.goto(`${w.hub}/b/navigation/`);
      await other.waitForSelector('.row >> nth=2');
      await show(other, false);
      others.push(other);
    }
    const page = await ctx.newPage();
    const opened = await page.goto(`${w.hub}/b/navigation/`, { timeout: 8000 }).then(() => page.waitForSelector('.row >> nth=2', { timeout: 8000 })).then(() => true, () => false);
    ok('a board opens while six other board tabs sit hidden', opened);

    const back = others[0];
    const asked = [];
    back.on('request', (r) => r.url().includes('/still/09.html') && asked.push(new URL(r.url()).searchParams.get('v')));
    appendFileSync(join(w.nav, '09.html'), '<p>Changed while hidden</p>');
    await sleep(800);
    const early = asked.length;
    await show(back, true);
    for (let i = 0; i < 30 && !asked.includes('1'); i += 1) await sleep(100);
    ok('a hidden tab hears of a page that changed meanwhile once shown', early === 0 && asked.includes('1'), { early, asked });
  } finally {
    await browser.close();
  }
});

// A frame zoomed to wakes soon after the canvas settles, while stills keep
// landing for other frames.
const wake = flow(async (engine, w, name, ok) => {
  w.save(w.nav, crowded());
  await sleep(300);
  const browser = await engine.launch({ headless: true });
  try {
    // A first visit, so the hub has every still.
    const first = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await first.goto(`${w.hub}/b/navigation/`);
    await first.waitForFunction(() => document.querySelectorAll('.view[data-still]').length === document.querySelectorAll('.view').length, null, { timeout: 30000 }).catch(() => {});
    await first.close();
    // Then each still lands alone, 120 ms after the one before.
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    let gate = Promise.resolve();
    await page.route(/\/still\//, async (route) => {
      const turn = gate.then(() => sleep(120));
      gate = turn;
      await turn;
      await route.continue().catch(() => {});
    });
    await page.goto(`${w.hub}/b/navigation/`);
    await page.waitForSelector('.row >> nth=3');
    await sleep(300);
    const took = await page.evaluate(async () => {
      const box = document.querySelector('.row[data-id="09"] .frame[data-size="desktop"] .view');
      const from = performance.now();
      document.querySelector('.row[data-id="09"] .link').click();
      await new Promise((done) => {
        const look = () => (box.dataset.level === 'awake' ? done() : requestAnimationFrame(look));
        look();
      });
      return Math.round(performance.now() - from);
    });
    ok('a frame zoomed to wakes soon though stills keep landing', took < 900, took);
  } finally {
    await browser.close();
  }
});

// The messages a board's event stream sends, collected as they come.
const listen = async (w, query, signal) => {
  const res = await fetch(`${w.hub}/b/navigation/api/events${query}`, { signal });
  const heard = [];
  (async () => {
    const text = new TextDecoder();
    let buf = '';
    for await (const chunk of res.body) {
      buf += text.decode(chunk, { stream: true });
      for (let cut = buf.indexOf('\n\n'); cut >= 0; cut = buf.indexOf('\n\n')) {
        const block = buf.slice(0, cut);
        buf = buf.slice(cut + 2);
        const data = block.match(/^data: (.*)$/m)?.[1];
        if (data) heard.push({ id: block.match(/^id: (.*)$/m)?.[1], ...JSON.parse(data) });
      }
    }
  })().catch(() => {});
  return heard;
};

const race = async (w) => {
  const base = `${w.hub}/b/navigation`;
  const post = (path, data) => fetch(base + path, { method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify(data) });
  let lost = 0;
  let bad = 0;
  for (let round = 0; round < 20; round += 1) {
    const want = ['01', '05', '09'].map((id, i) => ({ id, status: ['kept', 'cut', 'open'][(round + i) % 3] }));
    const res = await Promise.all([...want.map((pick) => post('/api/pick', pick)), post('/api/comment', { id: '05', round: 1, text: `c${round}` })]);
    bad += res.filter((r) => r.status !== 200).length;
    const board = await (await fetch(`${base}/api/board`)).json();
    for (const pick of want) if (board.options.find((o) => o.id === pick.id).rounds.at(-1).status !== pick.status) lost += 1;
    if (board.options[1].rounds[0].said?.at(-1) !== `c${round}`) lost += 1;
  }
  assert.deepEqual({ lost, bad }, { lost: 0, bad: 0 });
};

// A JPEG's size, read from its start-of-frame marker.
const jpegSize = (buf) => {
  for (let i = 2; i + 9 < buf.length; i += 2 + buf.readUInt16BE(i + 2)) {
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
  }
  return null;
};

const still = async (w, path) => {
  const res = await fetch(`${w.hub}/b/navigation/still/${path}`);
  return { res, body: Buffer.from(await res.arrayBuffer()) };
};

const stills = async (w) => {
  let { res, body } = await still(w, '01.html?w=390&h=844&s=1');
  assert.equal(res.status, 200, body.toString());
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(jpegSize(body), { w: 390, h: 844 });
  assert.equal(res.headers.get('x-mock-gl'), '0');
  const before = body;

  ({ res, body } = await still(w, 'tall.html?w=390&h=844&s=0.5&full=1'));
  const tall = jpegSize(body);
  assert.equal(res.headers.get('x-mock-tall'), '2944');
  assert.ok(Math.abs(tall.w - 195) <= 1 && Math.abs(tall.h - 1472) <= 1, JSON.stringify(tall));
  ({ body } = await still(w, 'tall.html?w=390&h=844&s=2&full=1'));
  assert.equal(jpegSize(body).w, 390, 'a whole page is pictured at no more than its own size');
  ({ res, body } = await still(w, '01.html?w=4100&h=844&s=0.25'));
  assert.equal(res.status, 200, 'a frame wider than 4000 px is pictured too');
  assert.equal(jpegSize(body).w, 1025);
  ({ body } = await still(w, 'tall.html?w=3840&h=844&s=1&full=1'));
  assert.equal(jpegSize(body).w, 1920, 'a whole page this wide is pictured smaller, so the tallest would stay in bounds');

  writeFileSync(join(w.nav, 'drawn.html'), '<!doctype html><body style="margin:0;background:#fff"><script>const t0 = performance.now(); const step = (t) => { const k = Math.min(Math.max((t - t0) / 300, 0), 1); document.body.style.background = `rgb(${255 * (1 - k)},${255 * (1 - k)},${255 * (1 - k)})`; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);</script>');
  writeFileSync(join(w.nav, 'black.html'), '<!doctype html><body style="margin:0;background:rgb(0,0,0)">');
  const drawn = (await still(w, 'drawn.html?w=390&h=844&s=0.25')).body;
  const black = (await still(w, 'black.html?w=390&h=844&s=0.25')).body;
  assert.ok(drawn.equals(black), 'an intro drawn by script is pictured once it ends');

  writeFileSync(join(w.nav, 'scheme.html'), '<!doctype html><style>:root{color-scheme:light dark;background:light-dark(white,black)}</style><p>Hi');
  const light = (await still(w, 'scheme.html?w=390&h=844&s=0.25')).body;
  const dark = (await still(w, 'scheme.html?w=390&h=844&s=0.25&c=dark')).body;
  assert.ok(!dark.equals(light), 'the page is pictured in the light or dark setting the board asks for');

  writeFileSync(join(w.nav, 'gl.html'), '<!doctype html><canvas></canvas><script>document.querySelector("canvas").getContext("webgl")</script>');
  ({ res } = await still(w, 'gl.html?w=390&h=844'));
  assert.ok(Number(res.headers.get('x-mock-gl')) >= 1, res.headers.get('x-mock-gl'));

  appendFileSync(join(w.nav, '01.html'), '<p style="position:fixed;top:0;margin:0;font-size:48px">Changed</p>');
  await sleep(300);
  ({ res, body } = await still(w, '01.html?w=390&h=844&s=1'));
  assert.equal(res.status, 200);
  assert.ok(!body.equals(before), 'the picture changed with its file');

  // A stylesheet change re-takes only the pages that loaded it. An editor's
  // temp file, renamed over a page at once, counts as that page alone. A page
  // that was away hears what changed since.
  writeFileSync(join(w.nav, 'look.css'), 'body{margin:0;background:rgb(200,0,0)}');
  writeFileSync(join(w.nav, 'styled.html'), '<!doctype html><link rel="stylesheet" href="look.css"><p>Styled</p>');
  await sleep(300);
  const stop = new AbortController();
  const heard = await listen(w, '', stop.signal);
  const red = (await still(w, 'styled.html?w=390&h=844&s=0.25')).body;
  const next = async (from) => {
    for (let i = 0; i < 30 && !heard.slice(from).some((m) => m.type === 'files'); i += 1) await sleep(100);
    return heard.slice(from).find((m) => m.type === 'files');
  };
  let from = heard.length;
  writeFileSync(join(w.nav, 'look.css'), 'body{margin:0;background:rgb(0,0,200)}');
  const css = await next(from);
  assert.deepEqual(css?.paths.toSorted(), ['look.css', 'styled.html'], 'a stylesheet change names the pages that loaded it');
  const blue = (await still(w, 'styled.html?w=390&h=844&s=0.25')).body;
  assert.ok(!blue.equals(red), 'a page is pictured again when its stylesheet changes');
  from = heard.length;
  writeFileSync(join(w.nav, '09.html.tmp.1.abc'), '<!doctype html><p>Saved</p>');
  renameSync(join(w.nav, '09.html.tmp.1.abc'), join(w.nav, '09.html'));
  assert.deepEqual((await next(from))?.paths, ['09.html'], 'a page saved through a temp file names that page alone');
  const missed = await listen(w, `?since=${encodeURIComponent(css.id)}`, stop.signal);
  for (let i = 0; i < 20 && !missed.some((m) => m.type === 'files'); i += 1) await sleep(100);
  assert.deepEqual(missed.find((m) => m.type === 'files')?.paths, ['09.html'], 'a page that was away hears what changed since');
  stop.abort();

  mkdirSync(join(w.nav, '.private'), { recursive: true });
  writeFileSync(join(w.nav, '.private', 'p.html'), 'hidden');
  for (const path of ['missing.html', '..%2Fnavigation%2F01.html', '.private/p.html']) {
    ({ res } = await still(w, `${path}?w=390&h=844`));
    assert.equal(res.status, 404, path);
  }
};

// A shared file that was there before the hub began watching may be used by a
// page opened earlier, as before a hub restart, so its change reaches every
// page, though the hub has since seen other pages load other files.
const restarted = async (w) => {
  writeFileSync(join(w.nav, 'shared.css'), 'p{color:red}');
  writeFileSync(join(w.nav, 'own.css'), 'p{color:blue}');
  writeFileSync(join(w.nav, 'own.html'), '<!doctype html><link rel="stylesheet" href="own.css"><p>Own</p>');
  w.cli('stop');
  w.cli('serve', w.nav, '--port', new URL(w.hub).port);
  const stop = new AbortController();
  const heard = await listen(w, '', stop.signal);
  await fetch(`${w.hub}/b/navigation/f/own.css`, { headers: { referer: `${w.hub}/b/navigation/f/own.html` } });
  const next = async (from) => {
    for (let i = 0; i < 30 && !heard.slice(from).some((m) => m.type === 'files'); i += 1) await sleep(100);
    return heard.slice(from).find((m) => m.type === 'files')?.paths ?? [];
  };
  let from = heard.length;
  writeFileSync(join(w.nav, 'shared.css'), 'p{color:green}');
  assert.ok((await next(from)).includes('*'), 'a shared file no page is known to use reaches every page');
  from = heard.length;
  writeFileSync(join(w.nav, 'own.css'), 'p{color:green}');
  assert.deepEqual((await next(from)).toSorted(), ['own.css', 'own.html'], 'a file a page is known to use reaches that page');
  from = heard.length;
  writeFileSync(join(w.nav, 'fresh.css'), 'p{color:green}');
  assert.ok(!(await next(from)).includes('*'), 'a file made since watching began reaches no other page');
  stop.abort();
};

const inWorld = (run, opts) => async () => {
  const w = await makeWorld(opts);
  try {
    await run(w);
  } finally {
    w.close();
  }
};

const runPanel = async (engine, w) => {
  const start = w.cli('start').trim();
  w.cli('round', w.nav, '01', '--src', 'tall.html');
  const data = {
    skills: ['Mock · shots', 'Impeccable / Layout · scan', 'Impeccable / Animate · motion capture'],
    agents: ['Motion reviewer · Reviewer model · 70 tokens'], tools: ['Playwright'],
    guides: ['Impeccable · onboard', 'Impeccable · distill', 'Craft floor'],
    passed: ['Desktop'], failed: ['Color mismatch'], skipped: ['Phone'],
    model: 'Test model', input: 100, cached: 85, output: 10, costUsd: 0.03,
  };
  w.cli('report', w.nav, '01/2', '--start', start, '--data', JSON.stringify(data));
  assert.throws(() => w.cli('report', w.nav, '01/2', '--start', start, '--data', JSON.stringify(data)), /Already reported/);
  const saved = await w.read(w.nav);
  assert.equal(saved.runs[0].costUsd, undefined);
  assert.equal(saved.runs[0].historical, false);
  assert.equal(saved.runs[0].firstMs, saved.options[0].rounds[1].addedAt - Number(start));
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({ hasTouch: true });
    page.setDefaultTimeout(6000);
    const path = w.hub + '/b/navigation/#01/2';
    const panel = page.locator('#behind');
    const bar = page.getByRole('banner').getByRole('button', { name: 'Run details' });
    await page.goto(w.hub + '/b/navigation/');
    await page.setViewportSize({ width: 320, height: 700 });
    await bar.waitFor({ state: 'visible' });
    assert.equal(await bar.getAttribute('title'), 'Run details');
    assert.equal(await bar.innerText(), '');
    assert.equal(await bar.locator('svg[aria-hidden="true"]').count(), 1);
    for (let i = 0; i < 10; i++) await page.keyboard.press('-');
    await page.waitForFunction(() => document.querySelector('#zoom-level').value === '5%');
    assert.ok(await bar.evaluate((node) => node.offsetHeight >= 32 && node.parentNode.scrollWidth <= node.parentNode.clientWidth));
    const icon = await bar.boundingBox();
    await page.touchscreen.tap(icon.x + icon.width + 5, icon.y + icon.height / 2);
    await panel.waitFor({ state: 'visible' });
    assert.equal(page.url(), w.hub + '/b/navigation/#behind');
    assert.equal(await bar.getAttribute('aria-expanded'), 'true');
    const summary = panel.locator('summary');
    assert.equal(await summary.count(), 1);
    assert.equal(await summary.innerText(), 'Details');
    assert.equal(await panel.locator('table').isVisible(), false);
    const brief = await panel.innerText();
    assert.match(brief, /1 preview/);
    assert.match(brief, /Skills invoked\s+Mock/);
    assert.doesNotMatch(await panel.textContent(), /Impeccable/i);
    assert.deepEqual(saved.runs[0].skills, data.skills);
    assert.match(brief, /Agents\s+Motion reviewer/);
    assert.match(brief, /Tools run\s+Playwright/);
    assert.deepEqual(saved.runs[0].guides, data.guides);
    assert.doesNotMatch(await panel.textContent(), /Guidance read|onboard|distill|Craft floor|motion capture/i);
    assert.match(brief, /Color mismatch/);
    assert.doesNotMatch(brief, /shots|scan|Test model|Reviewer model|Desktop|Phone|[Tt]okens|Run usage/);
    await summary.press('Enter');
    assert.ok(await panel.locator('table').isVisible());
    await summary.press('Space');
    assert.ok(await panel.locator('table').isHidden());
    await panel.locator('button').click();
    assert.ok(await bar.evaluate((node) => document.activeElement === node));
    await page.keyboard.press('Enter');
    assert.ok(await panel.isVisible());
    await bar.click();
    assert.ok(await panel.isHidden());
    assert.equal(await bar.getAttribute('aria-expanded'), 'false');
    await page.goto(w.hub + '/b/navigation/#01/1');
    await bar.click();
    assert.ok(await panel.isVisible());
    assert.match(await panel.innerText(), /1 run · 1 preview/);
    await bar.click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path + '/behind');
    assert.equal(await page.getByRole('button', { name: 'Run details' }).count(), 1);
    await panel.waitFor({ state: 'visible' });
    assert.equal(await bar.getAttribute('aria-expanded'), 'true');
    await summary.click();
    assert.equal(await panel.locator('tfoot td').last().textContent(), '110');
    const text = await panel.innerText();
    for (const item of ['Reviewer model · 70 tokens', 'Desktop', 'Unchecked', 'Phone', 'Main model', 'Test model', 'Reused input']) assert.ok(text.includes(item), item);
    assert.doesNotMatch(await panel.locator('details').innerText(), /Mock|Impeccable|Motion reviewer|Playwright|Color mismatch/);
    assert.doesNotMatch(text, /cost|\$/i);
    await page.keyboard.press('Escape');
    assert.equal(page.url(), path);
    assert.ok(await bar.evaluate((node) => document.activeElement === node));
    const talk = page.locator('.round.sel .talk');
    await talk.click();
    await page.fill('#comment-text', 'Draft');
    await bar.click();
    assert.ok(await panel.isVisible());
    assert.ok(await panel.locator('table').isHidden());
    assert.equal(await page.locator('#comments').isVisible(), false);
    await panel.locator('button').click();
    await talk.click();
    assert.equal(await page.inputValue('#comment-text'), 'Draft');
    assert.deepEqual(await w.read(w.nav), saved);

    await page.keyboard.press('Escape');
    w.cli('report', w.nav, '05/2', '--data', JSON.stringify({ tools: ['Legacy utility'], firstMs: 1, allMs: 1, totalMs: 2 }));

    await page.locator('.round.sel .cut').click();
    await page.waitForSelector('.round.sel[hidden]', { state: 'attached' });
    assert.ok(await bar.isEnabled());
    await bar.click();
    await panel.getByText(/2 runs · 2 previews/).waitFor();
    assert.equal(page.url(), w.hub + '/b/navigation/#behind');
    assert.match(await panel.innerText(), /Color mismatch/);
    await summary.click();
    assert.equal(await panel.locator('table').count(), 2);

    w.cli('round', w.nav, '05', '--src', 'tall.html');
    const next = page.locator('.row[data-id="05"] .round[data-round="3"]');
    await next.waitFor();
    assert.match(await panel.innerText(), /2 runs · 2 previews/);
    assert.doesNotMatch(await panel.innerText(), /Round 3/);
    w.cli('report', w.nav, '05/3,09/1', '--data', JSON.stringify({ skills: ['Mock', 'Impeccable / Layout', 'Impeccable / Polish'], agents: [], tools: ['Playwright'], guides: ['Impeccable · layout, distill'], firstMs: 1000, allMs: 2000, totalMs: 3000 }));
    await panel.getByText(/3 runs · 4 previews/).waitFor();
    const total = Math.round((saved.runs[0].totalMs + 2 + 3000) / 1000);
    assert.match(await panel.innerText(), new RegExp(`${total}s total`));
    assert.equal(await panel.locator('table').count(), 3);
    assert.deepEqual(await panel.locator('dl').first().locator('dd').allTextContents(), ['Mock', 'Motion reviewer', 'Playwright, Legacy utility']);
    assert.doesNotMatch(await panel.innerText(), /Guidance read|onboard|distill|Craft floor/i);
    assert.doesNotMatch(await panel.textContent(), /Impeccable/i);
    const latest = panel.locator('details section').first();
    assert.deepEqual(await latest.locator('li').allTextContents(), ['05 Before opening · Round 3', '09 Two clients at once · Round 1']);
    assert.equal(await page.getByRole('button', { name: 'Run details' }).count(), 1);
    await page.goto(w.hub + '/b/navigation/#05/2/behind');
    await page.waitForSelector('.row[data-id="05"] .round.sel[data-round="2"]');
    assert.match(await panel.innerText(), /3 runs · 4 previews/);

    for (const o of saved.options) w.cli('hide', w.nav, o.id);
    await page.goto('about:blank');
    await page.goto(w.hub + '/b/navigation/#behind');
    await bar.waitFor();
    assert.ok(await panel.isVisible());
    await summary.click();
    assert.deepEqual(await latest.locator('li').allTextContents(), ['05 Before opening · Round 3', '09 Two clients at once · Round 1']);
  } finally {
    await browser.close();
  }
};

// Forward a visitor's HTTPS requests to the disposable hub, keeping the
// browser's real Origin and using the same Host and protocol as a tunnel.
const sharedReview = async (engine, w) => {
  const browser = await engine.launch({ headless: true });
  const origin = 'https://mock.test';
  const path = '/b/navigation/#05/1';
  const round = '.row[data-id="05"] .round[data-round="1"]';
  try {
    w.cli('report', w.nav, '05/1', '--data', JSON.stringify({ skills: ['Design'], agents: ['Private reviewer'], tools: ['Browser'], firstMs: 1, allMs: 1, totalMs: 2 }));
    w.cli('share', origin);
    const local = await browser.newPage();
    const visitor = await browser.newPage();
    for (const page of [local, visitor]) page.setDefaultTimeout(9000);
    await visitor.route(origin + '/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const headers = { ...req.headers(), host: url.host, 'x-forwarded-proto': 'https' };
      const response = await route.fetch({ url: w.hub + url.pathname + url.search, headers });
      await route.fulfill({ response });
    });
    await local.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } }));
    await local.goto(w.hub + path);
    const link = local.locator(round + ' .link');
    assert.equal(await link.evaluate((a) => a.href), origin + path);
    await link.click();
    const copied = await local.evaluate(() => window.copied);
    assert.equal(copied, origin + path);
    await visitor.goto(copied);
    const panel = visitor.locator(round);
    await panel.waitFor();
    assert.equal(await visitor.locator('#report').isVisible(), false);
    assert.equal(await visitor.evaluate(async () => 'runs' in await (await fetch('api/board')).json()), false);
    await panel.locator('.keep').click();
    await local.waitForSelector(round + '[data-status="kept"]');
    assert.equal(await panel.locator('.cut').isVisible(), false);
    await panel.locator('.talk').click();
    const text = 'On this round only <b>thanks</b>';
    await visitor.fill('#comment-text', text);
    await visitor.click('.say button');
    assert.equal(await visitor.locator('.quotes li').innerText(), text);
    await visitor.reload();
    await visitor.waitForSelector(round + '[data-status="kept"]');
    assert.equal(await panel.locator('.talk').innerText(), 'Comment 1');
    const saved = await w.read(w.nav);
    assert.deepEqual(saved.options[1].rounds[0].said, [text]);
    assert.equal(saved.options[1].rounds[1].said, undefined);
    await local.click(round + ' .keep');
    await visitor.waitForSelector(round + '[data-status="open"]');
    await visitor.click('#zoom-fit');
    await visitor.waitForSelector(round + ' .talk');
    w.cli('unshare');
    await local.waitForFunction(({ round, href }) => document.querySelector(round + ' .link').href === href, { round, href: w.hub + path });
  } finally {
    await browser.close();
  }
};

const previewScroll = flow(async (engine, w, name, ok) => {
  const board = salonTall();
  board.options = board.options.slice(-1);
  board.sizes = { phone: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };
  w.save(w.nav, board);
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1240, height: 800 } });
    page.setDefaultTimeout(5000);
    await page.goto(`${w.hub}/b/navigation/#T/1`);
    for (const size of ['desktop', 'phone']) {
      const view = `.frame[data-size="${size}"] .view`;
      if (size === 'desktop') await page.waitForSelector(view + '[data-level="awake"][data-page]');
      else {
        await page.waitForSelector(view + '[data-still]:not(:has(iframe))');
        await page.route('**/f/tall.html', async (route) => {
          await sleep(250);
          await route.continue();
        });
      }
      await page.locator(view + ' .veil').click();
      await page.mouse.wheel(0, 300);
      const scrolled = await page.waitForFunction((selector) => document.querySelector(selector + ' iframe')?.contentWindow.scrollY > 0, view, { timeout: 1500 }).catch(() => false);
      ok(`${size} receives the first scroll after activation`, Boolean(scrolled));
      await page.keyboard.press('Escape');
    }
  } finally {
    await browser.close();
  }
});

const usable = {};
for (const name of ['chromium', 'webkit']) {
  const engine = pw?.[name];
  usable[name] = engine && (await engine.launch({ headless: true }).then((b) => b.close().then(() => true), () => false));
  const skip = !usable[name] && 'no Playwright build for this engine';
  test(`${name}: home page and board switcher`, { skip }, inWorld((w) => hub(engine, w, name)));
  test(`${name}: the board report counts runs once, lists rounds and preserves draft feedback`, { skip }, inWorld((w) => runPanel(engine, w), { env: { MOCK_STILLS: 'off' } }));
  test(`${name}: shared review links, Keep and Comment`, { skip }, inWorld((w) => sharedReview(engine, w), { env: { MOCK_STILLS: 'off' } }));
  test(`${name}: round panels, picks, comments and Full pages`, { skip }, inWorld((w) => rounds(engine, w, name)));
  test(`${name}: preview scroll after activation`, { skip }, inWorld((w) => previewScroll(engine, w, name)));
  test(`${name}: zoom and links to a round`, { skip }, inWorld((w) => zoom(engine, w, name)));
  test(`${name}: what each frame shows, and how many pages run`, { skip }, inWorld((w) => levels(engine, w, name)));
  test(`${name}: with stills off, frames show their pages`, { skip }, inWorld((w) => bare(engine, w, name), { env: { MOCK_STILLS: 'off' } }));
  test(`${name}: the example highlights the reservation action on entry`, { skip }, inWorld((w) => example(engine, w), { env: { MOCK_STILLS: 'off' } }));
  test(`${name}: failed stills, focus and taps on an opening frame`, { skip }, inWorld((w) => faults(engine, w, name)));
  test(`${name}: pages take over from their stills as the stills show them`, { skip }, inWorld((w) => handover(engine, w, name)));
  test(`${name}: hidden board tabs free their connection and catch up when shown`, { skip }, inWorld((w) => tabs(engine, w, name)));
  test(`${name}: a frame wakes soon after the canvas settles`, { skip }, inWorld((w) => wake(engine, w, name)));
}

test('simultaneous boards with the same name get distinct links', inWorld(async (w) => {
  const dirs = Array.from({ length: 10 }, (_, i) => join(w.root, String(i), 'review'));
  for (const dir of dirs) w.save(dir, salon());
  const replies = await Promise.all(dirs.map((dir) => w.run('serve', dir)));
  const links = replies.map(({ stdout }) => stdout.split(' ')[1]);
  assert.equal(new Set(links).size, dirs.length);
  const list = w.cli('list');
  dirs.forEach((dir, i) => assert.ok(list.includes(`${links[i]}  ${dir}`)));
}));

test('summary respects the scope and leaves forgotten boards unlisted', inWorld(async (w) => {
  const summary = w.cli('summary', w.nav, '--only', '05');
  assert.match(summary, /05 Before opening/);
  assert.doesNotMatch(summary, /In the chair|Two clients/);
  assert.throws(() => w.cli('summary', w.nav, '--only', 'absent'), /No matching option/);
  w.cli('forget', w.wheel);
  assert.match(w.cli('summary', w.wheel), /not served/);
  assert.ok(!w.cli('list').includes(w.wheel));
}));

test('a second installation recognizes the same hub and warns when versions differ', inWorld(async (w) => {
  const other = join(w.root, 'second install');
  copy(source, other, files);
  const env = { HOME: w.root, USERPROFILE: w.root, MACH_NO_UPDATE_CHECK: '1', MOCK_HOME: join(w.root, 'home') };
  const run = (...args) => {
    const result = spawnSync(process.execPath, [join(other, 'board/mock.mjs'), ...args], { env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stderr;
  };
  const original = w.cli('list');
  assert.doesNotMatch(run('doctor'), /different version/);
  appendFileSync(join(other, 'board/serve.mjs'), '\n// Updated hub\n');
  assert.match(run('doctor'), /different version.*idle.*stop/);
  assert.match(run('serve', w.nav), /different version/);
  assert.equal(w.cli('list'), original);
  const start = w.cli('start').trim();
  run('round', w.nav, '01', '--src', 'tall.html');
  w.cli('quote', w.nav, '01', 'Keep the heading');
  run('report', w.nav, '01/2', '--start', start, '--data', '{"tools":["Mock"]}');
  const board = await w.read(w.nav);
  assert.equal(board.options[0].rounds[1].run, 0);
  assert.deepEqual(board.options[0].rounds[1].said, ['Keep the heading']);
  assert.ok(board.runs[0].allMs >= 0);
}));

test('a tunnel allows only comments and Keep on visible rounds at the approved HTTPS origin', inWorld(async (w) => {
  const host = 'mock.ngrok.app';
  const origin = 'https://' + host;
  const get = (path, headers = {}, method = 'GET', body) => new Promise((resolve, reject) => {
    const req = request(w.hub + path, { method, headers: { host, 'x-forwarded-proto': 'https', ...headers } }, (res) => {
      let data = '';
      res.setEncoding('utf8').on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ code: res.statusCode, data, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });
  const path = '/b/navigation/';
  const post = (op, input, headers) => get(path + 'api/' + op, { origin, 'content-type': 'application/json', ...headers }, 'POST', JSON.stringify(input));
  w.cli('quote', w.nav, '01', 'First impression');
  w.cli('keep', w.nav, '05', '--round', '1');
  w.cli('cut', w.nav, '05', '--round', '2');
  w.cli('hide', w.nav, '09');
  w.cli('note', w.nav, '01', 'Local note');
  w.cli('report', w.nav, '01/1', '--data', '{"tools":["Mock"],"model":"Local only","firstMs":1,"allMs":1,"totalMs":2}');
  const original = await w.read(w.nav);
  symlinkSync(w.wheel, join(w.nav, 'outside'), 'junction');
  assert.equal((await get('/')).code, 403);
  for (const bad of ['http://' + host, 'https://' + host + path]) assert.throws(() => w.cli('share', bad), /HTTPS origin/);
  w.cli('share', 'https://' + host);
  assert.ok(w.cli('summary', w.nav).includes(`Review link: ${origin}${path}`));
  assert.equal((await get('/', { host: 'other.ngrok.app' })).code, 403);
  assert.equal((await get('/', { host: new URL(w.hub).host })).code, 403);
  assert.equal((await get('/', { 'x-forwarded-proto': 'https, http' })).code, 403);
  for (const url of ['/', path, '/_shell/board.js', path + 'f/01.html']) assert.equal((await get(url)).code, 200);
  const cards = await get('/api/boards');
  assert.equal(JSON.parse(cards.data).length, 3);
  const nav = JSON.parse(cards.data).find((card) => card.id === 'navigation');
  assert.equal(nav.cover, '05.html');
  assert.equal(nav.kept, 1);
  assert.equal(nav.comments, 1);
  assert.equal(nav.brief, undefined);
  assert.equal(cards.headers['x-hub'], undefined);
  assert.ok(!cards.data.includes(w.root));
  const board = await get(path + 'api/board');
  const review = JSON.parse(board.data);
  assert.equal(review.options.length, 2);
  assert.equal(review.runs, undefined);
  assert.equal(review.options[0].rounds[0].run, undefined);
  assert.deepEqual(review.options[0].rounds[0].said, ['First impression']);
  assert.equal(review.options[1].rounds[0].status, 'kept');
  for (const file of ['f/board.json', 'f/outside/01.html', 'still/board.json']) assert.equal((await get(path + file)).code, 404);
  for (const op of ['pick', 'comment', 'edit']) assert.equal((await get(path + 'api/' + op, { origin: w.hub }, 'POST')).code, 403);
  const pick = { id: '01', round: 1, status: 'kept' };
  const comment = { id: '05', round: 1, text: 'Keep the first layout ☀️\n"Round one"' };
  for (const headers of [{ origin: 'https://other.ngrok.app' }, { origin: 'null' }, { 'content-type': 'text/plain' }]) {
    assert.equal((await post('comment', comment, headers)).code, 403);
  }
  assert.equal((await post('edit', { op: 'hide', id: '01' })).code, 403);
  for (const input of [{ ...pick, status: 'cut' }, { ...pick, id: '09' }, { ...pick, round: null }, { ...pick, id: '05', round: 2 }, { ...pick, id: '05', round: 2, status: 'open' }]) {
    assert.equal((await post('pick', input)).code, 400);
  }
  for (const input of [{ ...comment, id: '09' }, { ...comment, text: 'x'.repeat(2001) }, { ...comment, round: 1.5 }, { ...comment, text: ' ' }]) {
    assert.equal((await post('comment', input)).code, 400);
  }
  assert.deepEqual(await w.read(w.nav), original);
  const saves = await Promise.all([post('comment', comment), post('pick', pick)]);
  for (const result of [board, ...saves]) {
    assert.equal(result.code, 200);
    const saved = JSON.parse(result.data);
    assert.equal(saved.options.length, 2);
    assert.equal(saved.brief, undefined);
    assert.equal(saved.log, undefined);
    assert.ok(!result.data.includes('Local note'));
  }
  const saved = await w.read(w.nav);
  assert.deepEqual(saved.options[1].rounds[0].said, [comment.text]);
  assert.ok(w.cli('summary', w.nav).includes(`said: ${JSON.stringify(comment.text)}`));
  assert.equal(saved.options[0].rounds[0].status, 'kept');
  assert.equal(saved.options[1].rounds[1].status, 'cut');
  assert.equal((await post('pick', { ...pick, status: 'open' })).code, 200);
  assert.equal((await w.read(w.nav)).options[0].rounds[0].status, 'open');
  w.cli('unshare');
  assert.equal((await get(path)).code, 403);
  assert.equal((await post('comment', comment)).code, 403);
  assert.equal((await fetch(w.hub + path)).status, 200);
}));

test('a malformed round cannot change picks or post to the latest round', inWorld(async (w) => {
  const before = await w.read(w.nav);
  assert.throws(() => w.cli('cut', w.nav, '05', '--round'), /round/);
  assert.throws(() => w.cli('cut', w.nav, '05', '--roun', '1'), /roun/);
  assert.throws(() => w.cli('quote', w.nav, '05', 'Oops', '--round', 'NaN'), /round/);
  assert.deepEqual(await w.read(w.nav), before);
}));

test('system and feedback save together, and only files can be used as sources', inWorld(async (w) => {
  const css = 'system/tokens.css';
  mkdirSync(join(w.nav, 'system'));
  writeFileSync(join(w.nav, css), 'body { color: navy }');
  const comment = { id: '01', round: 1, text: 'Keep the type' };
  const [response] = await Promise.all([
    fetch(w.hub + '/b/navigation/api/comment', {
      method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json' }, body: JSON.stringify(comment),
    }),
    w.run('system', w.nav, css),
    w.run('keep', w.nav, '01', '--round', '1'),
  ]);
  assert.equal(response.status, 200);
  const board = await w.read(w.nav);
  assert.equal(board.system, css);
  assert.deepEqual(board.options[0].rounds[0].said, [comment.text]);
  assert.equal(board.options[0].rounds[0].status, 'kept');
  assert.match(w.cli('summary', w.nav, '--only', '01'), /System: system\/tokens.css/);
  assert.throws(() => w.cli('system', w.nav, 'system'), /system file/);
  assert.throws(() => w.cli('round', w.nav, '01', '--src', 'system'), /system.*file/);
  assert.throws(() => w.cli('round', w.nav, '01', '--src', '01.html'), /round 1/);
  assert.deepEqual(await w.read(w.nav), board);
  board.options[0].rounds[0].src = 'system';
  w.save(w.nav, board);
  assert.throws(() => w.cli('check', w.nav), /system.*file/);
}));

test('local shots exercise controls after capture and fail a missing result', { skip: !usable.chromium && 'no Chromium' }, inWorld(async (w) => {
  writeFileSync(join(w.nav, '01.html'), `<button onclick="this.textContent='Done'">Go</button>`);
  const check = (text) => w.cli('shots', w.nav, '--local', '--only', '01', '--sketch', '--steps',
    JSON.stringify([{ click: 'button' }, { expect: text }]));
  assert.throws(() => check('never'), /round 1.*step 2/);
  assert.equal(check('Done').trim().split('\n').length, 2);
  writeFileSync(join(w.nav, '01.html'), `<button onclick="location.href='09.html'">Go</button>`);
  assert.throws(() => check('Done'), /navigation blocked/);
}));

test('shots checks only the requested latest uncut revision even with an older pick', { skip: !usable.chromium && 'no Playwright Chromium' }, inWorld(async (w) => {
  w.cli('keep', w.nav, '05', '--round', '1');
  w.cli('round', w.nav, '05', '--src', 'tall.html');
  w.cli('round', w.nav, '05', '--src', '09.html');
  w.cli('cut', w.nav, '05', '--round', '4');
  const files = w.cli('shots', w.nav, '--only', '05').trim().split('\n');
  assert.equal(files.length, 3);
  const strip = readFileSync(files.at(-1));
  assert.ok(strip.readUInt32BE(16) < 500, 'only one phone in the strip');
  assert.ok(strip.readUInt32BE(20) > 2400, 'only round 3 has a tall page');
  const older = w.cli('shots', w.nav, '--only', '05', '--round', '1').trim().split('\n');
  assert.ok(readFileSync(older.at(-1)).readUInt32BE(20) < 1200, 'round 1 has a short page');
  assert.throws(() => w.cli('shots', w.nav, '--round', '1'), /--only/);
  assert.throws(() => w.cli('shots', w.nav, '--only', '01,05', '--round', '1'), /--only/);
  assert.throws(() => w.cli('shots', w.nav, '--only', '05', '--round', '9'), /no round 9/);
  assert.throws(() => w.cli('shots', w.nav, '--only', '05', '--round', '4'), /cut/);
  const local = w.cli('shots', w.nav, '--local', '--only', '05', '--sketch').trim().split('\n');
  assert.equal(local.length, 2);
  const sketch = w.cli('shots', w.nav, '--only', '01,05', '--sketch').trim().split('\n');
  assert.deepEqual(sketch, files.slice(0, 2));
}));

test('picks and comments sent together all save', inWorld(race));
test('a shared file changed after a hub restart reaches every page', inWorld(restarted));
test("the hub takes still pictures of a board's pages", { skip: !usable.chromium && 'no Playwright Chromium on this machine' }, inWorld(stills));
test('stills can be turned off', inWorld(async (w) => {
  const { res } = await still(w, '01.html?w=390&h=844');
  assert.equal(res.status, 204);
}, { env: { MOCK_STILLS: 'off' } }));

test('new boards and the demo start with phone, tablet and desktop in that order', inWorld(async (w) => {
  const dir = join(w.root, 'new-board');
  w.cli('init', dir, '--title', 'New page');
  w.cli('demo');
  for (const folder of [dir, join(w.root, 'home/examples/listening-room')]) {
    assert.deepEqual(Object.entries((await w.read(folder)).sizes), [
      ['phone', [390, 844]], ['tablet', [820, 1180]], ['desktop', [1440, 900]],
    ]);
  }
  assert.match(w.cli('summary', w.nav), /Sizes: phone 390x844, desktop 1440x900/);
}));

test('the demo opens a writable copy and reopening keeps feedback', inWorld(async (w) => {
  const dir = join(w.root, 'home/examples/listening-room');
  assert.ok(w.cli('demo').includes(w.hub + '/b/listening-room/'));
  assert.match(w.cli('check', dir), /is valid/);
  w.cli('keep', dir, '01', '--round', '2');
  w.cli('quote', dir, '01', 'Bring back the blue', '--round', '2');
  w.cli('demo');
  const latest = (await w.read(dir)).options[0].rounds[1];
  assert.equal(latest.status, 'kept');
  assert.deepEqual(latest.said, ['Bring back the blue']);
  assert.match(w.cli('summary', dir), /Bring back the blue/);
}));

test('shots keeps paths on stdout and reports review cues for each affected size', { skip: !usable.chromium && 'no Chromium' }, inWorld(async (w) => {
  writeFileSync(join(w.nav, '01.html'), `<!doctype html>
    <style>p { line-height: 1.1 } b { background: linear-gradient(red,blue); background-clip: text }</style>
    <b>Label</b><p>One<br>Two</p><button>Tap</button><img src="missing.jpg"><script>throw new Error('Page failed')</script>`);
  const { stdout, stderr } = await w.run('shots', w.nav, '--only', '01');
  assert.equal(stdout.trim().split('\n').length, 3);
  assert.match(stderr, /phone.*Phone control/);
  assert.doesNotMatch(stderr, /desktop.*Phone control/);
  for (const issue of ['Gradient text', 'line height', 'Broken image', 'Page failed']) {
    assert.ok(stderr.includes(issue), stderr);
  }
}));
