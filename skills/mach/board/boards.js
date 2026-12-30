// What the home page and a board's switcher share: the list of boards on the
// shared server, which ones changed since the reviewer last opened them, and a tile's parts.
import { el, url } from './dom.js';
import { createFrames } from './frames.js';
import { sizesDefault } from './shape.mjs';

let cached;
let request = 0;
export const fetchBoards = async (onShare) => {
  try {
    const current = ++request;
    const prior = cached;
    const headers = prior?.tag ? { 'If-None-Match': prior.tag } : {};
    const res = await fetch('/api/boards', { headers });
    if (current !== request) return;
    if (!res.ok && res.status !== 304) return null;
    onShare?.(res.headers.get('x-mock-share'));
    if (res.status === 304) return prior.list;
    const list = await res.json();
    if (current !== request) return;
    if (location.protocol !== 'https:') {
      list.sort((a, b) => (b.latest?.at ?? 0) - (a.latest?.at ?? 0) || a.title.localeCompare(b.title));
    }
    cached = { tag: res.headers.get('etag'), list };
    return list;
  } catch {
    return null;
  }
};

// A batch opens together. A single new round goes straight to that round.
export const boardHref = ({ id, latest }) => {
  const ref = latest?.at && !latest.comparison ? `#${encodeURIComponent(latest.id)}/${latest.n}` : '';
  return `/b/${id}/${ref}`;
};

// Keep unchanged frames connected. Removing and reinserting an iframe reloads its page.
export const syncItems = (parent, items, key, make) => {
  const old = new Map([...parent.children].map((node) => [node.itemKey, node]));
  const keys = items.map(key);
  const keep = new Set(keys);
  for (const [id, node] of old) if (!keep.has(id)) node.remove();
  items.forEach((item, i) => {
    const id = keys[i];
    const node = old.get(id) ?? make(item, i);
    node.itemKey = id;
    const next = parent.children[i] ?? null;
    if (node === next) return;
    if (node.isConnected && parent.moveBefore) parent.moveBefore(node, next);
    else parent.insertBefore(node, next);
  });
};

// A background tab counts when it comes forward. Embedded previews never count.
let currentProject;
const saveProject = () => {
  if (currentProject && window === window.top && document.hasFocus() && localStorage.getItem('mach-project') !== currentProject) {
    localStorage.setItem('mach-project', currentProject);
  }
};
window.addEventListener('focus', saveProject);
export const rememberProject = (project) => {
  currentProject = project;
  saveProject();
};

export const seen = () => JSON.parse(localStorage.getItem('mock-boards-seen') ?? '{}');
export const markSeen = (b) => {
  const was = seen();
  if (was[b.id] !== b.changed) localStorage.setItem('mock-boards-seen', JSON.stringify({ ...was, [b.id]: b.changed }));
};
export const isFresh = (b, was = seen()) => b.changed > (was[b.id] ?? 0);

export const addSettings = () => {
  const button = el('button', { id: 'gear', type: 'button', popovertarget: 'settings', 'aria-label': 'Settings', title: 'Settings' });
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path stroke-linejoin="round" d="M10 2h4l.6 2.5 2 .9 2.3-1.2 2.8 2.9-1.1 2.2.8 2.1 2.6.6v4l-2.6.6-.8 2.1 1.1 2.2-2.8 2.9-2.3-1.2-2 .9L14 26h-4l-.6-2.5-2-.9-2.3 1.2-2.8-2.9 1.1-2.2-.8-2.1L0 16v-4l2.6-.6.8-2.1-1.1-2.2 2.8-2.9 2.3 1.2 2-.9Z" transform="translate(2 .33) scale(.8333)"/>
    <circle cx="12" cy="12" r="3.5"/>
  </svg>`;
  const panel = el('div', { id: 'settings', popover: true, 'aria-label': 'Settings', role: 'group' });
  // Shows the saved value, saves each change and follows other tabs.
  const remember = (name, group, apply) => {
    const key = 'mach-' + name;
    const restore = () => apply(localStorage.getItem(key));
    restore();
    group.addEventListener('input', (event) => {
      apply(event.target.value);
      localStorage.setItem(key, event.target.value);
    });
    window.addEventListener('storage', (event) => {
      if (event.key === key || event.key === null) restore();
    });
    window.addEventListener('pageshow', restore);
    panel.append(group);
  };
  const choices = (name, title, values) => {
    const legend = el('legend', { text: title });
    const group = el('fieldset', { class: name }, [legend]);
    const inputs = values.map((value) => {
      const input = el('input', { type: 'radio', name, value, 'aria-label': value });
      const label = el('label', { title: value }, [input]);
      if (name === 'accent') label.dataset.accent = value;
      else label.append(value);
      group.append(label);
      return input;
    });
    const apply = (saved) => {
      const selected = inputs.find((input) => input.value === saved) ?? inputs[0];
      selected.checked = true;
      document.documentElement.dataset[name] = selected.value;
      if (name === 'accent') legend.textContent = title + ' · ' + selected.value;
    };
    remember(name, group, apply);
  };
  const dots = () => {
    const input = el('input', { type: 'range', min: 0, max: 100, step: 5, value: 50, 'aria-label': 'Dot brightness' });
    const group = el('fieldset', { class: 'dots' }, [el('legend', { text: 'Dots' }), input]);
    remember('dots', group, (saved) => {
      input.value = saved ?? input.defaultValue;
      document.documentElement.style.setProperty('--dots', input.value + '%');
    });
  };
  choices('appearance', 'Appearance', ['System', 'Light', 'Dark']);
  if (document.querySelector('.pane')) dots();
  choices('accent', 'Accent', ['Terracotta', 'Blue', 'Teal', 'Violet', 'Rose', 'Graphite']);
  document.querySelector('.bar').append(button, panel);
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

export const facts = (b) => [b.state === 'Built' && b.state, plural(b.options, 'option'), ago(b.latest?.at || b.changed)].filter(Boolean).join(' · ');

// Boards grouped by repo. Repos sort by name and boards keep the server's order.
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
  thumb.replaceChildren(src ? thumbs.make({ file: b.cover, base, size: b.size, thumb: true }) : el('p', { text: 'Waiting for the first preview' }));
};
