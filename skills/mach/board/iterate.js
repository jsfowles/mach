// Iterate: the reviewer keeps rounds and presses a button, and the chat that made
// the board makes the next ones. The side panel shows what will be sent, then
// steps aside. The live note sits on the round being changed.
import { el } from './dom.js';
import { cellsOf, commentMax, keptRounds, liveNote, madeRounds, quietMax, resolveRound, runPhase, staleTarget } from './shape.mjs';

const rounds = (n) => `${n} round${n === 1 ? '' : 's'}`;
const titles = {
  idle: () => 'Iterate',
  waiting: () => 'Waiting for the agent',
  working: (run) => `Iterating on ${rounds(run.refs.length)}`,
  done: (run, made) => (made.length ? `${made.length} new round${made.length === 1 ? '' : 's'}` : 'Finished'),
  absent: () => 'No agent is listening',
  failed: () => 'The agent stopped',
};
const helps = {
  waiting: (run) => run.target ? `${run.target}${run.field ? ` · ${run.field}` : ''} is queued.` : (run.note ? 'Your picks and note are sent.' : 'Your picks are sent.'),
  absent: (run) => run.target ? 'Ask the chat that made this board to pick up this exact request.' : 'Go to the chat that made this board and say “iterate”. Your picks are saved, so it starts from them.',
  failed: (run, made, ready) => `${ready} of ${rounds(run.refs.length)} ready. ${ready < run.refs.length && !run.target ? 'The rest are still kept, so you can try again.' : ''}`,
};
const icons = { done: 'm3 8.5 3.2 3.2L13 4.8', absent: 'M8 3v6M8 12.4v.1', failed: 'M8 3v6M8 12.4v.1' };
const icon = (name) => {
  const box = el('span', { class: 'sign', 'aria-hidden': 'true' });
  box.innerHTML = `<svg viewBox="0 0 16 16"><path stroke-linejoin="round" d="${icons[name]}"/></svg>`;
  return box;
};
const button = (text, act, cls) => {
  const node = el('button', { type: 'button', class: cls, text });
  node.addEventListener('click', act);
  return node;
};
const clock = (ms) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

// `open` says whether the panel is the open side panel and `show` opens or closes
// it. `fit` shows the whole board. `tell` shows a short message.
export const createIterate = ({ world, getBoard, selection, open, show, fit, tell, copy }) => {
  const go = button('', () => {
    if (!open()) {
      const captured = selection();
      if (target !== captured?.ref || field !== captured?.field) draft = '';
      target = captured?.ref;
      field = captured?.field;
    }
    show(!open());
  }, 'iterate');
  go.setAttribute('aria-controls', 'iterate');
  const panel = el('aside', { class: 'side', id: 'iterate', 'aria-label': 'Iterate', hidden: true });
  const spoken = el('p', { class: 'spoken', role: 'status' });
  document.getElementById('tally').after(go);
  document.getElementById('comments').after(panel, spoken);

  let run = null;
  let targeted = false;
  let target = null;
  let field;
  let was;
  let draft = '';
  let busy = false;
  let timer = 0;

  const send = async (data) => {
    if (busy) return false;
    busy = true;
    asked++;
    try {
      const res = await fetch('api/iterate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      if (!res.ok) throw new Error(await res.text());
      run = await res.json();
      return true;
    } catch (err) {
      tell(err.message);
      return false;
    } finally {
      busy = false;
    }
  };
  const start = async () => {
    const retry = runPhase(run) === 'failed';
    const note = retry ? run.note : draft;
    const ref = retry ? run.target : target;
    const refs = ref ? [ref] : keptRounds(getBoard()).map((r) => r.ref);
    if (!await send({ op: 'start', refs, target: ref ?? undefined, field: ref ? (retry ? run.field : field) : undefined, note })) return;
    if (draft === note) draft = '';
    draw();
  };
  const cancel = async () => {
    const { note } = run;
    if (!await send({ op: 'cancel' })) return;
    draft ||= note;
    draw();
    tell(madeRounds(getBoard(), run).length ? 'Cancelled. Finished rounds stay.' : 'Cancelled. Your picks stay.');
  };
  const close = async () => {
    if (await send({ op: 'close' })) draw();
  };

  // Redraw a part only when its words change, so typing and focus survive.
  const put = (box, sig, build) => {
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const had = box !== document.activeElement && box.contains(document.activeElement);
    box.replaceChildren(...build());
    if (had) box.querySelector('button, textarea')?.focus({ preventScroll: true });
  };

  const form = () => {
    const field = el('textarea', { id: 'iterate-note', rows: 3, maxlength: commentMax, placeholder: 'Optional' });
    field.value = draft;
    field.addEventListener('input', () => { draft = field.value; });
    field.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      start();
    });
    return el('div', { class: 'say' }, [
      el('label', { for: 'iterate-note', text: 'Anything else to change?' }),
      field,
      el('div', { class: 'send' }, [el('span', { class: 'hint', text: '⌘ Return to start' }), button('Start', start, 'main')]),
    ]);
  };
  const pick = ({ id, name, round, said }) => el('li', {}, [
    el('b', { text: id }), ' ', el('strong', { text: name }), el('span', { text: ` · Round ${round}` }),
    ...(said.length ? said.map((words) => el('p', { text: `“${words}”` })) : [el('p', { text: 'No comments yet.' })]),
  ]);
  const steps = (made) => {
    const all = [
      ...run.steps.map(({ at, text, on }) => ({ at, id: on?.split('/')[0], text })),
      ...made.map(({ at, id, round }) => ({ at, id, text: `Round ${round} is ready`, href: `#${encodeURIComponent(id)}/${round}` })),
    ].sort((a, b) => a.at - b.at);
    if (!all.length) return [];
    return [el('ol', { class: 'steps' }, all.map(({ at, id, text, href }) => el('li', {}, [
      el('time', { text: clock(at - run.at) }),
      el('span', {}, [...(id ? [el('b', { text: id }), ' '] : []), href ? el('a', { href, text }) : text]),
    ])))];
  };

  const drawPanel = (phase, kept, made, ready) => {
    const isOpen = open();
    panel.hidden = !isOpen;
    if (!isOpen) return;
    const board = getBoard();
    const issue = target && (!targeted
      ? `This server only edits kept rounds. Send ${target}${field ? ' · ' + field : ''} in chat to change just this selection.`
      : staleTarget(board, target));
    const selected = target && !issue && resolveRound(board, target);
    const sig = JSON.stringify([phase, run?.at, target, field, issue, selected?.round?.said, phase === 'idle' ? kept : [run.steps.length, made.length]]);
    put(panel, sig, () => {
      const top = el('header', {}, [el('h2', { text: titles[phase](run, made) }), button('Close', () => show(false))]);
      if (phase === 'idle') {
        if (target) {
          const all = button('Use kept rounds instead', () => { target = null; field = undefined; draft = ''; draw(); });
          if (issue) return [top, el('p', { text: issue }), all];
          const { option, index, round } = selected;
          const name = cellsOf(board.flow).get(option.id)?.name ?? option.name;
          return [top, el('p', { text: field ? `Change only ${field} on this frame.` : 'Change this frame only.' }),
            el('ul', { class: 'picks' }, [pick({ id: option.id, name, round: index + 1, said: round.said ?? [] })]), form(), ...(kept.length ? [all] : [])];
        }
        if (kept.length > 20) return [top, el('p', { text: 'Select one frame, or keep up to 20 rounds for a batch.' })];
        if (!kept.length) return [top, el('p', { text: 'Press Keep on a round you like. Then come back here to get a new version of it.' })];
        return [top, el('p', { text: 'You get a new version of each round you kept.' }), el('ul', { class: 'picks' }, kept.map(pick)), form()];
      }
      const acts = {
        waiting: () => [button('Cancel', cancel)],
        working: () => [button('Cancel', cancel)],
        done: () => [button('Show them', async () => {
          await close();
          show(false);
          fit();
        }, 'main')],
        absent: () => {
          const request = run.target ? `Pick up the selected Iterate request for ${run.target}${run.field ? ` · ${run.field}` : ''} on ${location.href.split(/[?#]/)[0]}.` : 'iterate';
          return [button(run.target ? 'Copy request' : 'Copy “iterate”', async () => tell(await copy(request) ? 'Copied. Paste it in the chat.' : request), 'main'), button('Cancel', cancel)];
        },
        failed: () => ((run.target ? !staleTarget(board, run.target) : kept.length) ? [button('Try again', start, 'main'), button('Dismiss', close)] : [button('Dismiss', close)]),
      }[phase]();
      const help = helps[phase]?.(run, made, ready);
      return [
        top,
        ...(help ? [el('p', { text: help })] : []),
        ...(run.note ? [el('p', { text: `Your note: “${run.note}”` })] : []),
        ...steps(made),
        el('div', { class: 'acts' }, acts),
      ];
    });
  };

  const drawRounds = (phase, made) => {
    const going = phase === 'waiting' || phase === 'working';
    const { on, next, text } = going ? liveNote(run, made) : { next: [] };
    const words = phase === 'waiting' ? titles.waiting() : text;
    const fresh = new Set(phase === 'idle' ? [] : made.map(({ id, round }) => `${id}/${round}`));
    for (const node of world.querySelectorAll('.round')) {
      const ref = `${node.closest('.row').dataset.id}/${node.dataset.round}`;
      node.classList.toggle('fresh', fresh.has(ref));
      const live = ref === on ? 'now' : next.includes(ref) ? 'next' : '';
      let line = node.querySelector('.live');
      if (!live) {
        line?.remove();
        delete node.dataset.live;
        continue;
      }
      if (!line) {
        line = el('p', { class: 'live' });
        node.querySelector('.why').after(line);
      }
      node.dataset.live = live;
      put(line, live + words, () => (live === 'now' ? [el('span', { class: 'thread', 'aria-hidden': 'true' }, Array.from({ length: 8 }, (_, at) => el('i', { style: `--at: ${at}` }))), el('span', { text: words })] : [el('span', { text: 'Next' })]));
    }
  };

  const draw = () => {
    const board = getBoard();
    if (!board) return;
    const kept = keptRounds(board);
    const made = run ? madeRounds(board, run) : [];
    const ready = new Set(made.map(({ from }) => from)).size;
    // A run that went quiet after its last round still finished.
    const now = runPhase(run);
    const phase = now === 'failed' && ready === run.refs.length ? 'done' : now;
    const before = was;
    const moved = before !== undefined && before !== phase;
    was = phase;
    // Once it is sent the panel steps aside. A problem brings it back.
    if (moved && before !== 'waiting' && ['waiting', 'working'].includes(phase) && open() && !run.steps.length) return show(false);
    if (moved && ['absent', 'failed'].includes(phase) && !open()) return show(true);

    go.hidden = !board.options.some((o) => !o.hidden);
    go.setAttribute('aria-expanded', String(open()));
    go.classList.toggle('main', phase === 'idle' && kept.length > 0 && !open());
    const label = phase === 'working' ? `Iterating · ${ready} of ${run.refs.length} ready` : titles[phase](run, made);
    put(go, label, () => [...(icons[phase] ? [icon(phase)] : []), label]);
    drawPanel(phase, kept, made, ready);
    drawRounds(phase, made);

    const heard = phase === 'idle' ? '' : phase === 'working' ? `${label}. ${liveNote(run, made).text}` : label;
    if (spoken.textContent !== heard) spoken.textContent = heard;

    clearTimeout(timer);
    const ends = phase === 'waiting' ? run.until : phase === 'working' ? run.news + quietMax : 0;
    if (ends) timer = setTimeout(draw, ends - Date.now() + 50);
  };

  let asked = 0;
  const load = async () => {
    const id = ++asked;
    const res = await fetch('api/iterate').catch(() => null);
    const next = res?.ok ? await res.json().catch(() => undefined) : undefined;
    if (next === undefined || id !== asked || busy) return;
    targeted = res.headers.get('x-mach-selection') === '1';
    run = next;
    draw();
  };

  // A new pick after a finished run starts the next one.
  const picked = () => was === 'done' && close();

  return { draw, load, picked, focus: () => (panel.querySelector('textarea') ?? panel.querySelector('button'))?.focus({ preventScroll: true }), button: go, panel };
};
