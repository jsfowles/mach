import { addSettings, boardHref, byProject, drawThumb, facts, fetchBoards, plural, rememberProject, syncItems } from './boards.js';
import { el } from './dom.js';

const shelf = document.getElementById('shelf');
const count = document.getElementById('count');
const heading = document.querySelector('.bar h1');
const shared = location.protocol === 'https:';
let project = new URLSearchParams(location.search).get('project');
addSettings();

const emptyShelf = () => {
  if (shared) return el('p', { class: 'none', text: 'No boards to view yet.' });
  return el('section', { class: 'start' }, [
    el('h2', { text: 'Start your first board' }),
    el('p', { text: 'Open your project in Codex or Claude Code and paste this into the chat.' }),
    el('blockquote', { text: 'Show me two signup page designs in Mach and send me the link.' }),
  ]);
};

const dayOf = (at, today, yesterday) => {
  if (!at) return 'Undated';
  const date = new Date(at);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
};

const stamp = (at, first) => {
  const date = new Date(at);
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return el('time', {
    datetime: date.toISOString(), title: date.toLocaleString(), class: first && 'newest',
    text: first ? `Latest · ${time}` : time,
  });
};

const tile = (b, first) => {
  const latest = b.latest;
  const group = latest?.comparison;
  const title = el('div', { class: 'byline' }, [el('h3', { text: b.title })]);
  if (latest?.at) title.append(stamp(latest.at, first));
  let detail = b.latest === null ? 'No visible mocks' : 'Board unavailable';
  if (shared) detail = facts(b);
  else if (group) detail = `Compare ${plural(group.length, 'option')} · ${group.join(' · ')}`;
  else if (latest) detail = `${latest.name} · ${latest.id} · Round ${latest.n}`;

  const mat = el('div', { class: 'mat', inert: true, 'aria-hidden': true });
  const cover = shared ? b : latest;
  if (cover?.cover) {
    const thumb = el('div', { class: 'thumb' });
    mat.style.setProperty('--ratio', cover.size[0] / cover.size[1]);
    drawThumb(thumb, { ...cover, id: b.id });
    mat.append(thumb);
  }
  return el('li', {}, [el('a', { href: boardHref(b), target: window === window.top ? '_self' : '_blank', rel: 'noopener' }, [
    mat, title, el('p', { text: [detail, b.tree].filter(Boolean).join(' · ') }),
  ])]);
};

const section = ([name, boards]) => {
  const day = el('div', { class: 'day' }, [el('h2', { text: name })]);
  const at = boards[0].latest?.at;
  if (at) day.append(el('p', { text: new Date(at).toLocaleDateString('en-US', { weekday: 'long' }) }));
  return el('section', { class: 'day-group' }, [
    day, el('ol', { role: 'list' }),
  ]);
};

let drawn = '';
const draw = async () => {
  const list = await fetchBoards();
  if (list === undefined) return;
  if (!list) {
    count.textContent = 'Reconnecting…';
    return;
  }
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  let boards = list;
  if (!shared) {
    if (!project && list.length) {
      const last = localStorage.getItem('mach-project');
      project = list.some((b) => b.project === last) ? last : list[0].project;
    }
    boards = list.filter((b) => b.project === project);
  }
  const summary = boards.length ? plural(boards.length, 'board') : '';
  if (count.textContent !== summary) count.textContent = summary;
  const layout = JSON.stringify([today.toDateString(), boards.map((b) => [b.id, b.title, b.tree, shared ? b.changed : b.latest])]);
  if (drawn === layout) return;
  drawn = layout;
  if (!shared && project) {
    rememberProject(boards[0]?.project);
    heading.textContent = `${project[0].toUpperCase()}${project.slice(1)} boards`;
    document.title = `${heading.textContent} · Mach`;
  }
  const groups = shared ? byProject(boards) : Map.groupBy(boards, (b) => dayOf(b.latest?.at, today, yesterday));
  const active = document.activeElement?.pathname;
  if (!boards.length) return shelf.replaceChildren(emptyShelf());
  const days = [...groups];
  syncItems(shelf, days, ([name]) => JSON.stringify([today.toDateString(), name]), section);
  days.forEach(([, items], i) => {
    const key = (b) => JSON.stringify([b.id, b.title, b.tree, shared ? b.changed : b.latest, b === boards[0]]);
    syncItems(shelf.children[i].querySelector('ol'), items, key, (b) => tile(b, b === boards[0]));
  });
  if (active && active !== document.activeElement?.pathname) Array.from(shelf.querySelectorAll('a')).find((a) => a.pathname === active)?.focus({ preventScroll: true });
};

draw();
setInterval(() => document.hidden || draw(), 4000);
document.addEventListener('visibilitychange', () => document.hidden || draw());
