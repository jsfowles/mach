// What the home page and a board's switcher share: the list of boards on the
// shared server, which ones changed since the reviewer last opened them, and a tile's parts.
import { el, url } from './dom.js';
import { createFrames } from './frames.js';
import { sizesDefault } from './shape.mjs';

export const fetchBoards = async (onShare) => {
  try {
    const res = await fetch('/api/boards');
    if (!res.ok) return null;
    onShare?.(res.headers.get('x-mock-share'));
    return await res.json();
  } catch {
    return null;
  }
};

export const seen = () => JSON.parse(localStorage.getItem('mock-boards-seen') ?? '{}');
export const markSeen = (b) => localStorage.setItem('mock-boards-seen', JSON.stringify({ ...seen(), [b.id]: b.changed }));
export const isFresh = (b, was = seen()) => b.changed > (was[b.id] ?? 0);

export const accentPicker = () => {
  const key = 'mach-accent';
  const colors = ['Terracotta', 'Blue', 'Teal', 'Violet', 'Rose', 'Graphite'];
  const select = el('select', {}, colors.map((text) => el('option', { text })));
  const apply = (value) => {
    select.value = colors.includes(value) ? value : colors[0];
    document.documentElement.dataset.accent = select.value;
  };
  apply(localStorage.getItem(key));
  select.addEventListener('change', () => {
    apply(select.value);
    localStorage.setItem(key, select.value);
  });
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  return el('label', { class: 'accent' }, ['Accent', select]);
};

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const clock = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const ago = (ms) => {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return clock.format(-mins, 'minute');
  if (mins < 60 * 24) return clock.format(-Math.round(mins / 60), 'hour');
  return clock.format(-Math.round(mins / 60 / 24), 'day');
};

export const facts = (b) => [plural(b.options, 'option'), b.kept > 0 && `${b.kept} kept`, b.comments > 0 && plural(b.comments, 'comment'), ago(b.changed)].filter(Boolean).join(' · ');

// Boards by repo, in the order the server lists them.
export const byProject = (list) => [...new Set(list.map((b) => b.project))].sort().map((project) => [project, list.filter((b) => b.project === project)]);

// One shrunken picture of the board's leading option stands in for the board.
const thumbs = createFrames();

export const drawThumb = (thumb, b) => {
  const [w, h] = b.size ?? sizesDefault.desktop;
  const base = `/b/${b.id}/`;
  const src = b.cover ? url(b.cover, base) : '';
  thumb.style.aspectRatio = `${w} / ${h}`;
  if (thumb.dataset.src === src) return;
  thumb.dataset.src = src;
  thumb.replaceChildren(src ? thumbs.make({ file: b.cover, base, size: b.size, thumb: true }) : el('p', { text: 'No options yet' }));
};
