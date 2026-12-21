// The Tune sliders: the list a page gives, the numbers between the ends, and Save.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { knobsIn, placeOf, readKnobs, stops, tuned, valueAt, valueIn, wordsOf } from '../skills/mach/board/knobs.mjs';
import { madeRounds } from '../skills/mach/board/shape.mjs';
import { makeWorld } from './world.mjs';

const speed = { name: '--speed', label: 'Speed', from: 2000, to: 150, step: 10, unit: 'ms', ends: ['Slower', 'Faster'] };
const blur = { name: '--blur', label: 'Blur', from: 0, to: 40, step: 1, unit: 'px', ends: ['Sharper', 'Blurrier'] };
const stop = { name: '--stop', label: 'Stop', choices: { Hard: 'linear', Soft: 'cubic-bezier(0.16, 1, 0.3, 1)' } };
const page = (list = [speed, blur, stop]) => `<!doctype html><head><title>Poster</title><style>:root{--speed:320ms;--blur:2px;--stop:linear}</style></head><body><script type="application/json" data-tune>${JSON.stringify(list)}</script></body>`;

test('a slider reaches both ends, stays in range and comes back to the value it shows', () => {
  for (const knob of [speed, blur, { ...blur, from: -1.5, to: 1.5, step: 0.1 }]) {
    assert.equal(valueAt(knob, 0), knob.from);
    assert.equal(valueAt(knob, stops(knob)), knob.to);
    for (let at = 0; at <= stops(knob); at += 1) {
      const value = valueAt(knob, at);
      assert.ok(value >= Math.min(knob.from, knob.to) && value <= Math.max(knob.from, knob.to));
      assert.equal(valueAt(knob, placeOf(knob, value)), value);
    }
  }
  assert.equal(placeOf(blur, 90), stops(blur));
});

test('the values come from the page, whichever way its CSS writes them', () => {
  assert.equal(valueIn(speed, ' 0.32s'), 320);
  assert.equal(valueIn(speed, '320ms'), 320);
  assert.equal(valueIn(speed, ''), null);
  assert.equal(valueIn(stop, 'cubic-bezier(0.16,1,0.3,1)'), 'Soft');
  assert.equal(valueIn(stop, 'ease'), null);
  assert.equal(wordsOf(speed, 500), '0.50s');
  assert.equal(knobsIn('<p>No list</p>'), null);
});

test('a list that is wrong says what to fix, and can never break out of the style it is written to', () => {
  assert.throws(() => readKnobs('nope'), /does not parse/);
  assert.throws(() => readKnobs('[]'), /1 to 8/);
  assert.throws(() => readKnobs(JSON.stringify([speed, speed])), /used twice/);
  assert.throws(() => readKnobs(JSON.stringify([{ ...speed, name: 'speed' }])), /--speed/);
  assert.throws(() => readKnobs(JSON.stringify([{ ...blur, unit: 'px;}' }])), /unit/);
  assert.throws(() => readKnobs(JSON.stringify([{ ...stop, choices: { A: 'linear', B: 'x}</style>' } }])), /choices/);
});

test('tuning a tuned page again keeps its other values in one style', () => {
  const was = { '--speed': 320, '--blur': 2, '--stop': 'Hard' };
  const once = tuned(page(), was, { ...was, '--speed': 500 });
  assert.equal(once.note, 'Tuned on the board. Speed 0.32s to 0.50s.');
  const twice = tuned(once.page, { ...was, '--speed': 500 }, { '--speed': 500, '--blur': 8, '--stop': 'Soft' });
  assert.equal(twice.page.match(/data-tuned/g).length, 1);
  assert.match(twice.page, /:root:root \{ --speed: 500ms; --blur: 8px; --stop: cubic-bezier\(0\.16, 1, 0\.3, 1\); \}<\/style>\n<\/head>/);
  assert.equal(twice.note, 'Tuned on the board. Blur 2px to 8px. Stop Hard to Soft.');
  assert.match(tuned(page(), was, was).why, /Nothing changed/);
  assert.match(tuned(page(), was, { '--speed': 9 }).why, /out of range/);
  assert.match(tuned(page(), was, { '--stop': 'toString' }).why, /out of range/);
});

test('Save makes the next round from a copy, and refuses anything else', async () => {
  const w = await makeWorld();
  try {
    const api = `${w.hub}/b/navigation/api/tune`;
    const save = (data, headers = {}) => fetch(api, { method: 'POST', headers: { origin: w.hub, 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) });
    const was = { '--speed': 320, '--blur': 2, '--stop': 'Hard' };
    writeFileSync(join(w.nav, '05-r3.html'), page());
    assert.match(w.cli('round', w.nav, '05', '--from', '05/2', '--src', '05-r3.html?theme=dark#top'), /Tune shows: Speed, Blur, Stop/);
    writeFileSync(join(w.nav, '05-r4.html'), 'taken');

    const res = await save({ id: '05', round: 3, was, now: { ...was, '--speed': 500 } });
    assert.equal(res.status, 200);
    const { rounds } = (await w.read(w.nav)).options[1];
    assert.deepEqual([rounds[3].src, rounds[3].from, rounds[3].status, rounds[2].archived], ['05-r5.html?theme=dark#top', '05/3', 'open', true]);
    assert.match(readFileSync(join(w.nav, '05-r5.html'), 'utf8'), /--speed: 500ms;/);
    assert.equal(readFileSync(join(w.nav, '05-r3.html'), 'utf8'), page());
    assert.equal(readFileSync(join(w.nav, '05-r4.html'), 'utf8'), 'taken');
    assert.deepEqual(madeRounds(await w.read(w.nav), { at: 0, refs: [{ ref: '05/3' }] }), []);

    assert.equal((await save({ id: '05', round: 4, was, now: { '--speed': 200 } }, { origin: 'https://example.com' })).status, 403);
    for (const bad of [{ id: '01', round: 1, was, now: { '--speed': 500 } }, { id: '05', round: 4, was, now: { '--speed': 1 } }, { id: '05', round: 9, was, now: was }]) assert.equal((await save(bad)).status, 400);
    assert.equal((await w.read(w.nav)).options[1].rounds.length, 4);

    writeFileSync(join(w.nav, 'wrong.html'), page([{ ...speed, step: 0 }]));
    assert.match(w.cli('round', w.nav, '09', '--src', 'wrong.html'), /Tune will not show.*step/);
    for (const file of ['tune.js', 'tune.css', 'knobs.mjs']) assert.equal((await fetch(`${w.hub}/_shell/${file}`)).status, 200);
  } finally {
    w.close();
  }
});
