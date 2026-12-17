// Measures the design values one round uses, so a design system starts from
// evidence. Reads the round's HTML, its inline styles and its local
// stylesheets, and counts every colour, size, gap, radius, shadow and timing.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const groups = {
  colour: 'Colour',
  family: 'Font family',
  size: 'Font size',
  weight: 'Font weight',
  leading: 'Line height',
  tracking: 'Letter spacing',
  space: 'Padding, margin and gap',
  radius: 'Radius',
  border: 'Border width',
  shadow: 'Shadow',
  duration: 'Duration',
  easing: 'Easing',
  breakpoint: 'Breakpoint',
};

const colourRe = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^)]*\)/gi;
const lengthRe = /-?\d*\.?\d+(?:px|rem|em|vw|vh|svh|dvh|%|ch)\b|\bclamp\([^;]*?\)\)?|\bcalc\([^;]*?\)/gi;
const durationRe = /(?<![\w.-])\d*\.?\d+m?s\b/g;
const easingRe = /cubic-bezier\([^)]*\)|steps\([^)]*\)|linear\([^)]*\)|\bease(?:-in-out|-in|-out)?\b|\blinear\b/g;

// Property name to group. Shorthands like `font` and `border` are split below.
const byProp = (prop) => {
  if (/^(color|background(-color)?|fill|stroke|outline-color|border(-\w+)?-color|caret-color|accent-color|text-decoration-color)$/.test(prop)) return 'colour';
  if (prop === 'font-family') return 'family';
  if (prop === 'font-size') return 'size';
  if (prop === 'font-weight') return 'weight';
  if (prop === 'line-height') return 'leading';
  if (prop === 'letter-spacing') return 'tracking';
  if (/^(padding|margin|gap|row-gap|column-gap)(-|$)/.test(prop)) return 'space';
  if (/radius$/.test(prop)) return 'radius';
  if (/^border(-(top|right|bottom|left))?(-width)?$/.test(prop) || prop === 'outline-width') return 'border';
  if (/shadow$/.test(prop)) return 'shadow';
  return null;
};

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

// Every `prop: value` declaration, with custom properties kept apart.
const declarations = (css) => {
  const out = [];
  for (const m of strip(css).matchAll(/([-\w]+)\s*:\s*([^;{}]+)/g)) out.push([m[1].toLowerCase(), m[2].trim()]);
  return out;
};

const add = (found, group, value, prop) => {
  const key = value.replace(/\s+/g, ' ').trim();
  if (!key || /^(inherit|initial|unset|none|auto|0|normal|transparent|currentcolor)$/i.test(key)) return;
  const entry = (found[group] ??= new Map()).get(key) ?? { value: key, count: 0, props: new Set() };
  entry.count += 1;
  entry.props.add(prop);
  found[group].set(key, entry);
};

const measure = (css) => {
  const found = {};
  const custom = new Map();
  for (const [prop, value] of declarations(css)) {
    if (prop.startsWith('--')) {
      custom.set(prop, [...(custom.get(prop) ?? []), value]);
      continue;
    }
    const group = byProp(prop);
    if (group === 'colour') for (const c of value.match(colourRe) ?? [value]) add(found, 'colour', c, prop);
    else if (group === 'family') add(found, group, value, prop);
    else if (group === 'border') for (const l of value.match(lengthRe) ?? []) add(found, group, l, prop);
    else if (group === 'shadow') {
      add(found, group, value, prop);
      for (const c of value.match(colourRe) ?? []) add(found, 'colour', c, prop);
    } else if (group) for (const part of value.match(lengthRe) ?? [value]) add(found, group, part, prop);
    else if (/^(transition|animation)/.test(prop)) {
      for (const d of value.match(durationRe) ?? []) add(found, 'duration', d, prop);
      for (const e of value.match(easingRe) ?? []) add(found, 'easing', e, prop);
    } else if (prop === 'border' || /^border-(top|right|bottom|left)$/.test(prop)) {
      for (const c of value.match(colourRe) ?? []) add(found, 'colour', c, prop);
    } else if (prop === 'font') {
      const size = value.match(/(\d*\.?\d+(?:px|rem|em|%))(?:\s*\/\s*([\d.]+\w*))?/);
      if (size) add(found, 'size', size[1], prop);
      if (size?.[2]) add(found, 'leading', size[2], prop);
    } else if (/^(background|outline|fill|stroke|box-shadow|text-shadow|filter)/.test(prop) || prop.startsWith('background')) {
      for (const c of value.match(colourRe) ?? []) add(found, 'colour', c, prop);
    }
  }
  for (const m of strip(css).matchAll(/@media[^{]*\((?:min|max)-width\s*:\s*([^)]+)\)/g)) add(found, 'breakpoint', m[1], '@media');
  return { found, custom };
};

// Local stylesheets and inline styles of one HTML page.
const sources = (file) => {
  const html = readFileSync(file, 'utf8');
  const css = [];
  const files = [];
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) css.push(m[1]);
  for (const m of html.matchAll(/\sstyle="([^"]*)"/gi)) css.push(`x{${m[1]}}`);
  for (const m of html.matchAll(/<link[^>]+href="([^"]+\.css)(?:\?[^"]*)?"[^>]*>/gi)) {
    if (/^(https?:)?\/\//.test(m[1])) continue;
    const path = join(dirname(file), m[1]);
    if (!existsSync(path)) continue;
    css.push(readFileSync(path, 'utf8'));
    files.push(path);
  }
  return { css: css.join('\n'), files };
};

const toRgb = (value) => {
  const hex = value.match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (hex) {
    // Colours with alpha depend on what sits behind them.
    if (hex.length === 4 || hex.length === 8) return null;
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  }
  const rgb = value.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  return rgb ? rgb.slice(1, 4).map(Number) : null;
};

const toPx = (value) => {
  const m = value.match(/^(-?\d*\.?\d+)(px|rem|em)$/);
  if (!m) return null;
  return Number(m[1]) * (m[2] === 'px' ? 1 : 16);
};

// Pairs close enough that they are probably one value tuned by eye.
const nearPairs = (group, entries) => {
  const pairs = [];
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const [a, b] = [entries[i].value, entries[j].value];
      if (group === 'colour') {
        const [x, y] = [toRgb(a), toRgb(b)];
        if (x && y && Math.hypot(...x.map((v, k) => v - y[k])) < 18) pairs.push([a, b]);
      } else if (['size', 'space', 'radius'].includes(group)) {
        const [x, y] = [toPx(a), toPx(b)];
        if (x !== null && y !== null && x !== y && Math.abs(x - y) <= Math.max(2, Math.min(x, y) * 0.08)) pairs.push([a, b]);
      }
    }
  }
  return pairs;
};

export const audit = (boardDir, src, label) => {
  const file = join(boardDir, src.split('?')[0]);
  if (!existsSync(file)) throw new Error(`${src} is missing`);
  const { css, files } = sources(file);
  const { found, custom } = measure(css);
  const lines = [`# Audit of ${label}`, '', `Source: \`${src}\`${files.length ? `, with ${files.map((f) => `\`${relative(boardDir, f)}\``).join(', ')}` : ''}.`, 'Counts are declarations, not elements. Nothing was changed.', ''];
  const summary = [];
  if (custom.size) {
    lines.push(`## Custom properties (${custom.size})`, '', 'A name with several values is overridden somewhere, such as a dark section.', '', '| Name | Values |', '| --- | --- |');
    for (const [name, values] of custom) lines.push(`| \`${name}\` | ${[...new Set(values)].map((v) => `\`${v}\``).join(', ')} |`);
    lines.push('');
    summary.push(`${custom.size} custom properties`);
  }
  for (const [group, title] of Object.entries(groups)) {
    const entries = [...(found[group]?.values() ?? [])].sort((a, b) => b.count - a.count);
    if (!entries.length) continue;
    summary.push(`${entries.length} ${title.toLowerCase()}`);
    lines.push(`## ${title} (${entries.length} distinct)`, '', '| Value | Uses | Where |', '| --- | --- | --- |');
    for (const e of entries) lines.push(`| \`${e.value.replaceAll('|', '\\|')}\` | ${e.count} | ${[...e.props].join(', ')} |`);
    const near = nearPairs(group, entries);
    if (near.length) lines.push('', `Near duplicates (${near.length}): ${near.slice(0, 12).map(([a, b]) => `\`${a}\` and \`${b}\``).join('; ')}${near.length > 12 ? '; …' : ''}.`);
    lines.push('');
  }
  return { markdown: lines.join('\n'), summary: summary.join(', ') };
};
