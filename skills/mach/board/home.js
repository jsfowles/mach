// The home page: every board the shared server holds, grouped by project.
import { addSettings, byProject, drawThumb, facts, fetchBoards, isFresh, plural, seen } from './boards.js';
import { el } from './dom.js';

const shelf = document.getElementById('shelf');
const count = document.getElementById('count');
addSettings();
const tiles = new Map();
const needs = 'Needs a pick';

const make = (b) => {
  const tile = el('li', { class: 'tile' }, [
    el('div', { class: 'thumb' }),
    el('div', { class: 'top' }, [el('p', { class: 'state' }), el('p', { class: 'task' })]),
    el('h3', {}, [el('a', { href: `/b/${b.id}/` })]),
    el('p', { class: 'about' }),
    el('p', { class: 'facts' }),
  ]);
  tiles.set(b.id, tile);
  return tile;
};

const fill = (tile, b, was) => {
  drawThumb(tile.querySelector('.thumb'), b);
  const fresh = isFresh(b, was);
  tile.classList.toggle('fresh', fresh);
  const link = tile.querySelector('a');
  link.textContent = b.title;
  link.setAttribute('aria-label', fresh ? `${b.title}, changed since you last looked` : b.title);
  tile.querySelector('.task').textContent = [fresh && 'New', b.tree].filter(Boolean).join(' · ');
  tile.querySelector('.about').textContent = b.brief;
  const state = tile.querySelector('.state');
  state.textContent = b.state ?? '';
  state.hidden = !b.state;
  state.classList.toggle('needs', b.state === needs);
  tile.querySelector('.facts').textContent = facts({ ...b, state: '' });
};

let drawn = '';
const draw = async () => {
  const list = await fetchBoards();
  if (!list) return;
  const groups = byProject(list);
  const waiting = list.filter((b) => b.state === needs).length;
  count.textContent = list.length === 0 ? '' : [waiting > 0 && `${waiting} need${waiting === 1 ? 's' : ''} a pick`, `${plural(list.length, 'board')} in ${plural(groups.length, 'project')}`].filter(Boolean).join(' · ');
  const layout = JSON.stringify(groups.map(([project, boards]) => [project, boards.map((b) => b.id)]));
  if (layout !== drawn) {
    drawn = layout;
    for (const id of tiles.keys()) if (!list.some((b) => b.id === id)) tiles.delete(id);
    const none = el('p', { class: 'none', text: 'No boards yet. A board shows up here when an agent starts one.' });
    const parts = groups.flatMap(([project, boards]) => [
      el('h2', { text: project }),
      el('ul', { class: 'grid' }, boards.map((b) => tiles.get(b.id) ?? make(b))),
    ]);
    shelf.replaceChildren(...(list.length > 0 ? parts : [none]));
  }
  const was = seen();
  for (const b of list) fill(tiles.get(b.id), b, was);
};

draw();
setInterval(() => document.hidden || draw(), 4000);
document.addEventListener('visibilitychange', () => document.hidden || draw());
