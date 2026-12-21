// The Tune panel: sliders for the motion values a round's page lists. The page
// plays again with each change, and Save writes them into a new round.
import { el } from './dom.js';
import { cssOf, placeOf, readKnobs, stops, valueAt, valueIn, wordsOf } from './knobs.mjs';

const button = (text, act, cls) => {
  const node = el('button', { type: 'button', class: cls, text });
  node.addEventListener('click', act);
  return node;
};

// Plays a page's motion from its beginning. A page that runs its own motion
// listens for mach:replay and cancels it. Returns how long the motion takes, or
// 0 when nothing in it ends.
const restart = (doc) => {
  const win = doc.defaultView;
  const own = !win.dispatchEvent(new win.CustomEvent('mach:replay', { cancelable: true }));
  if (!own) {
    const off = doc.createElement('style');
    off.textContent = '*, *::before, *::after { animation: none !important; }';
    doc.head.append(off);
    doc.documentElement.getBoundingClientRect();
    off.remove();
  }
  const ends = doc.getAnimations().map((run) => run.effect?.getComputedTiming().endTime).filter((ms) => Number.isFinite(ms) && ms > 0);
  return ends.length ? Math.max(...ends) : own ? 2000 : 0;
};

// `panelOf` finds a round on the canvas. `next` is the number a new round gets.
// `save` sends the values and moves to the new round. `close` shuts the panel.
export const createTuner = ({ frames, panelOf, next, save, close }) => {
  const panel = el('aside', { class: 'side', id: 'tune', 'aria-label': 'Tune', hidden: true });
  document.getElementById('comments').after(panel);

  // The round being tuned. `was` is what its page has and `now` is what the sliders say.
  let at = null;
  let knobs = [];
  let was = {};
  let now = {};
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let busy = false;
  let timer = 0;
  let drawn = '';
  let parts = null;
  // Values that are not saved yet, so closing the panel does not lose them.
  const drafts = new Map();

  const key = ({ id, round }) => `${id}/${round}`;
  const isAt = (spot) => at !== null && spot !== null && key(at) === key(spot);
  const touched = () => knobs.some(({ name }) => now[name] !== was[name]);
  const boxes = () => (at ? [...(panelOf(at.id, at.round)?.querySelectorAll('.view') ?? [])] : []);
  const pages = () => boxes().map((box) => [box, frames.page(box)]).filter(([, doc]) => doc);

  const wear = (doc) => {
    for (const knob of knobs) {
      const value = now[knob.name];
      if (value === was[knob.name]) doc.documentElement.style.removeProperty(knob.name);
      else doc.documentElement.style.setProperty(knob.name, cssOf(knob, value));
    }
  };

  const replay = () => {
    clearTimeout(timer);
    if (!at) return;
    // A page off screen or under a moving camera is paused, so look again soon.
    const awake = pages().filter(([box]) => ['awake', 'live'].includes(box.dataset.level));
    const long = Math.max(0, ...awake.map(([, doc]) => restart(doc)));
    if (playing && (long || !awake.length)) timer = setTimeout(replay, awake.length ? Math.min(long, 8000) + 900 : 500);
  };

  const set = (name, value) => {
    now = { ...now, [name]: value };
    if (touched()) drafts.set(key(at), now);
    else drafts.delete(key(at));
    for (const [, doc] of pages()) wear(doc);
    draw();
    // Start again once the slider rests, so the move is seen from its beginning.
    clearTimeout(timer);
    timer = setTimeout(replay, 140);
  };

  const slider = (knob, i) => {
    const input = el('input', { type: 'range', id: `tune-${i}`, min: 0, max: stops(knob), step: 1, 'aria-describedby': `tune-ends-${i}` });
    const value = el('output', { for: `tune-${i}` });
    const tick = el('span', { class: 'tick', 'aria-hidden': 'true' });
    const share = (n) => placeOf(knob, n ?? knob.from) / stops(knob);
    input.addEventListener('input', () => set(knob.name, valueAt(knob, Number(input.value))));
    const row = el('div', { class: 'knob' }, [
      el('label', { for: `tune-${i}`, text: knob.label }), value,
      el('div', { class: 'track' }, [tick, input]),
      el('p', { class: 'ends', id: `tune-ends-${i}` }, knob.ends.map((text) => el('span', { text }))),
    ]);
    const drawKnob = () => {
      const n = now[knob.name];
      // A drag keeps the thumb where the pointer is, between two rounded values.
      if (valueAt(knob, Number(input.value)) !== n) input.value = Math.round(placeOf(knob, n ?? knob.from));
      input.style.setProperty('--at', input.value / stops(knob));
      tick.style.setProperty('--at', share(was[knob.name]));
      value.textContent = n === null ? 'Not set' : wordsOf(knob, n);
      input.setAttribute('aria-valuetext', value.textContent);
      row.classList.toggle('changed', n !== was[knob.name]);
    };
    return { row, draw: drawKnob };
  };

  const choice = (knob, i) => {
    const inputs = Object.keys(knob.choices).map((name) => {
      const input = el('input', { type: 'radio', name: `tune-${i}`, value: name });
      input.addEventListener('change', () => set(knob.name, name));
      return input;
    });
    const row = el('fieldset', { class: 'knob' }, [
      el('legend', { text: knob.label }),
      el('div', { class: 'picks' }, inputs.map((input) => el('label', {}, [input, el('span', { text: input.value })]))),
    ]);
    return { row, draw: () => {
      for (const input of inputs) input.checked = input.value === now[knob.name];
    } };
  };

  const reset = () => {
    now = was;
    drafts.delete(key(at));
    for (const [, doc] of pages()) wear(doc);
    draw();
    replay();
  };

  const keep = async () => {
    if (busy) return;
    busy = true;
    const spot = at;
    draw();
    const saved = await save(spot, was, now);
    busy = false;
    if (saved) drafts.delete(key(spot));
    draw();
  };

  const draw = () => {
    if (!at) return;
    const sig = JSON.stringify(knobs);
    if (!parts || drawn !== sig) {
      drawn = sig;
      const fields = knobs.map((knob, i) => (knob.choices ? choice : slider)(knob, i));
      const title = el('h2');
      const play = button('', () => {
        playing = !playing;
        draw();
        if (playing) replay();
        else clearTimeout(timer);
      });
      const back = button('Reset', reset);
      const go = button('', keep, 'main');
      parts = { fields, title, play, back, go };
      panel.replaceChildren(
        el('header', {}, [title, button('Close', close)]),
        ...fields.map(({ row }) => row),
        el('div', { class: 'acts' }, [play, back, go]),
      );
    }
    for (const field of parts.fields) field.draw();
    parts.title.textContent = `Tune round ${at.round}`;
    parts.play.textContent = playing ? 'Pause' : 'Play';
    parts.go.textContent = busy ? 'Saving…' : `Save as round ${next(at.id)}`;
    parts.go.disabled = busy || !touched();
    parts.back.disabled = busy || !touched();
    // A narrow screen leaves this much room for the panel under the design.
    document.documentElement.style.setProperty('--tune', `${panel.offsetHeight}px`);
  };

  const listOf = (doc) => {
    const list = doc.querySelector('script[data-tune]');
    if (!list) return [];
    try {
      return readKnobs(list.textContent);
    } catch (err) {
      console.warn(`${doc.location.pathname}: ${err.message}`);
      return [];
    }
  };

  // Takes the values from the page itself, so its own CSS is the one source.
  const begin = (doc) => {
    knobs = listOf(doc);
    if (!knobs.length) return close();
    for (const { name } of knobs) doc.documentElement.style.removeProperty(name);
    const css = doc.defaultView.getComputedStyle(doc.documentElement);
    was = Object.fromEntries(knobs.map((knob) => [knob.name, valueIn(knob, css.getPropertyValue(knob.name))]));
    now = { ...was, ...drafts.get(key(at)) };
    for (const [, page] of pages()) wear(page);
    draw();
    clearTimeout(timer);
    timer = setTimeout(replay, 300);
  };

  const spotOf = (box) => {
    const row = box.closest('.row');
    const round = box.closest('.round');
    return row && round ? { id: row.dataset.id, round: Number(round.dataset.round) } : null;
  };

  // Runs each time a page finishes loading.
  const ready = (box, doc) => {
    const tune = box.closest('.round')?.querySelector('.tune');
    if (!tune) return;
    tune.hidden = !listOf(doc).length;
    if (isAt(spotOf(box))) begin(doc);
  };

  // Shows the sliders for a round, or closes them with null.
  const show = (spot) => {
    if (spot === null ? at === null : isAt(spot)) return at && draw();
    for (const [, doc] of pages()) for (const { name } of knobs) doc.documentElement.style.removeProperty(name);
    if (at) panelOf(at.id, at.round)?.querySelector('.tune')?.setAttribute('aria-pressed', 'false');
    clearTimeout(timer);
    at = spot;
    panel.hidden = !at;
    frames.drive(boxes());
    if (!at) return;
    panelOf(at.id, at.round)?.querySelector('.tune')?.setAttribute('aria-pressed', 'true');
    const [first] = pages();
    if (first) return begin(first[1]);
    // The page is still loading. Its own values arrive with ready.
    was = now;
    draw();
  };

  // A round whose page has loaded and lists nothing cannot be tuned.
  const can = (id, round) => {
    const spot = panelOf(id, round);
    return Boolean(spot) && (!spot.querySelector('.tune').hidden || ![...spot.querySelectorAll('.view')].some((box) => frames.page(box)));
  };

  // The new round takes the old one's place on the canvas, so its boxes are new too.
  const drew = () => at && frames.drive(boxes());

  for (const [box, doc] of frames.pages()) ready(box, doc);
  return { panel, ready, show, can, drew, saving: () => busy };
};
