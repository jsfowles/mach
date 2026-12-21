// The motion values a mock lets the reviewer change. The page lists them in
// <script type="application/json" data-tune>, and the hub and the board both read
// that list here. Each one is a CSS custom property on :root.
const units = ['', 'ms', 's', 'px', 'em', 'rem', '%', 'deg', 'vw', 'vh'];
const most = 8;
const short = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= 40;
// A value goes into a style element, so it can never end the rule it sits in.
const safe = (value) => typeof value === 'string' && /^[^;{}<>\\]{1,2000}$/.test(value);

const flaw = (knob) => {
  if (!/^--[a-z][\w-]*$/i.test(knob?.name)) return 'each value needs a name such as "--speed"';
  if (!short(knob.label)) return `${knob.name} needs a short label`;
  if (knob.choices !== undefined) {
    const all = Object.entries(knob.choices ?? {});
    return all.length >= 2 && all.length <= 4 && all.every(([name, value]) => short(name) && safe(value)) ? null : `${knob.name} needs 2 to 4 choices, each a name and a CSS value`;
  }
  if (![knob.from, knob.to, knob.step].every(Number.isFinite) || knob.from === knob.to || !(knob.step > 0)) return `${knob.name} needs from, to and a step above 0`;
  if (!units.includes(knob.unit ?? '')) return `${knob.name} has a unit the board does not know`;
  if (!Array.isArray(knob.ends) || knob.ends.length !== 2 || !knob.ends.every(short)) return `${knob.name} needs ends, such as ["Slower", "Faster"]`;
  return null;
};

export const readKnobs = (json) => {
  let knobs;
  try {
    knobs = JSON.parse(json);
  } catch {
    throw new Error('The data-tune list does not parse.');
  }
  if (!Array.isArray(knobs) || !knobs.length || knobs.length > most) throw new Error(`The data-tune list needs 1 to ${most} values.`);
  const why = knobs.map(flaw).find(Boolean) ?? (new Set(knobs.map(({ name }) => name)).size < knobs.length ? 'a name is used twice' : null);
  if (why) throw new Error(`In the data-tune list, ${why}.`);
  return knobs;
};

// The list in a page's source, or null when the page has none.
export const knobsIn = (html) => {
  const json = html.match(/<script\b[^>]*\sdata-tune\b[^>]*>([\s\S]*?)<\/script>/i)?.[1];
  return json === undefined ? null : readKnobs(json);
};

// A slider moves in steps. A range that spans many times its smallest value, such
// as 150ms to 2s, moves by share, so the short end is as easy to set as the long.
const byShare = ({ from, to }) => Math.min(from, to) > 0 && Math.max(from, to) / Math.min(from, to) >= 5;
export const stops = (knob) => (byShare(knob) ? 100 : Math.max(1, Math.round(Math.abs(knob.to - knob.from) / knob.step)));
export const valueAt = (knob, place) => {
  const { from, to, step } = knob;
  const share = place / stops(knob);
  const raw = byShare(knob) ? from * (to / from) ** share : from + (to - from) * share;
  const value = Number((Math.round(raw / step) * step).toFixed(4));
  return Math.min(Math.max(value, Math.min(from, to)), Math.max(from, to));
};
export const placeOf = (knob, value) => {
  const { from, to } = knob;
  const inside = Math.min(Math.max(value, Math.min(from, to)), Math.max(from, to));
  const share = byShare(knob) ? Math.log(inside / from) / Math.log(to / from) : (inside - from) / (to - from);
  return share * stops(knob);
};

export const cssOf = (knob, value) => (knob.choices ? knob.choices[value] : `${value}${knob.unit ?? ''}`);

// What the page has now: a number in the knob's unit, a choice's name, or null.
const squash = (css) => css.replace(/\s/g, '');
export const valueIn = (knob, css) => {
  if (knob.choices) return Object.keys(knob.choices).find((name) => squash(knob.choices[name]) === squash(css)) ?? null;
  const number = Number.parseFloat(css);
  if (!Number.isFinite(number)) return null;
  const inMs = /ms\s*$/.test(css);
  if (knob.unit === 'ms' && !inMs && /s\s*$/.test(css)) return Number((number * 1000).toFixed(4));
  if (knob.unit === 's' && inMs) return number / 1000;
  return number;
};

export const wordsOf = (knob, value) => {
  if (knob.choices) return value ?? '';
  return knob.unit === 'ms' ? `${(value / 1000).toFixed(2)}s` : `${value}${knob.unit ?? ''}`;
};

// The page with the reviewer's values written in, and what changed in plain words.
// `was` and `now` map each name to its value. Returns { why } when it refuses.
export const tuned = (html, was, now) => {
  const knobs = knobsIn(html);
  if (!knobs) return { why: 'This page has no motion values to change.' };
  const changed = knobs.filter(({ name }) => Object.hasOwn(now ?? {}, name) && now[name] !== was?.[name]);
  if (!changed.length) return { why: 'Nothing changed.' };
  for (const knob of changed) {
    const value = now[knob.name];
    const ok = knob.choices ? Object.hasOwn(knob.choices, value) : Number.isFinite(value) && value >= Math.min(knob.from, knob.to) && value <= Math.max(knob.from, knob.to);
    if (!ok) return { why: `${knob.label} is out of range.` };
  }
  // A page tuned before keeps its other values.
  const mark = /<style data-tuned>([\s\S]*?)<\/style>\n?/;
  const before = [...(html.match(mark)?.[1] ?? '').matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, css]) => [name, css]);
  const css = new Map([...before, ...changed.map((knob) => [knob.name, cssOf(knob, now[knob.name])])]);
  const style = `<style data-tuned>:root:root { ${[...css].map(([name, value]) => `${name}: ${value};`).join(' ')} }</style>\n`;
  const bare = html.replace(mark, '');
  const page = /<\/head>/i.test(bare) ? bare.replace(/<\/head>/i, (end) => style + end) : `${bare}\n${style}`;
  const old = (knob) => (was?.[knob.name] === undefined || was[knob.name] === null || !(knob.choices ? Object.hasOwn(knob.choices, was[knob.name]) : Number.isFinite(was[knob.name])) ? '' : `${wordsOf(knob, was[knob.name])} to `);
  return { page, note: `Tuned on the board. ${changed.map((knob) => `${knob.label} ${old(knob)}${wordsOf(knob, now[knob.name])}.`).join(' ')}` };
};
