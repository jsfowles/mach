// Every frame on a page: one round's page at one size, in a box. This module
// decides what each box shows: a still picture of the page that the hub takes,
// the page paused, or the page running. Hosts build what sits around a box; the
// box and everything in it belong here.
import { el, here, url } from './dom.js';
import { filePart, remote, stillScales, tallest } from './shape.mjs';

// A frame narrower than this on screen is too small to watch or use.
const watchable = 240;
// A page that stops running stays loaded this long, so looking away and back
// does not reload it.
const linger = 10000;
// The hub sends a still it has at once. One still out this many ms after it
// was asked for is one the hub has to take first.
const grace = 100;

// The hub said it takes no stills, so every frame shows its page.
let stillsOff = false;
// The hub kept a frame waiting past `grace` for a still, so it is taking them.
let slow = false;

// Still requests in flight from this page, across every set of frames, kept
// low so pages and the reviewer's picks still get connections to the hub. A free slot
// goes to the nearest frame waiting in any set; thumbnails count as nearest.
// A frame hidden since it was queued, as in a folded or cut panel, drops out.
let pulling = 0;
const sets = new Set();

const pump = () => {
  while (pulling < 3) {
    let best = null;
    for (const set of sets) for (const rec of set.queue) if (!best || rec.d < best.rec.d) best = { rec, set };
    if (!best) return;
    best.set.queue.delete(best.rec);
    if (!best.rec.hidden) best.set.start(best.rec);
  }
};

// Picks each frame's level from one look at the canvas. Each item says whether
// the frame is live; seen on screen, how wide it is there and its distance d
// from the middle; hidden in a folded or cut panel; has a still; is fixed,
// showing only its page because no still can be had; has its page loaded; was
// touched, used by the reviewer since its page loaded; how many WebGL contexts its page
// makes (gl, null until known, and counted as one meanwhile); and for how many
// ms its page has been idle. `slow` says the hub is taking stills, so frames
// wait on it for theirs.
// Levels: live; awake, page running; asleep, page paused; still, picture shown;
// none, nothing yet. `page` says whether the page stays loaded.
export const plan = (items, { gl = 8, loaded = 16, slow = false } = {}) => {
  const out = items.map(() => ({ level: 'none', page: false }));
  const all = items.map((_, i) => i);
  let pages = 0;
  let contexts = 0;
  const cost = (i) => items[i].gl ?? 1;
  const fits = (i) => cost(i) === 0 || contexts + cost(i) <= gl;
  const keep = (i, level) => {
    out[i] = { level, page: true };
    pages += 1;
    contexts += cost(i);
  };

  // These keep their page whatever the budget, as there is nothing else to
  // show, except a fixed frame while it is hidden.
  for (const i of all) if (items[i].live) keep(i, 'live');
  for (const i of all) if (items[i].fixed && !items[i].live && !items[i].hidden) keep(i, 'asleep');

  // Explicit interaction owns playback. Otherwise autoplay just the closest
  // watchable preview, preferring the wider frame when distances tie.
  if (!items.some((item) => item.live)) {
    const near = all
      .filter((i) => items[i].seen && items[i].wide >= watchable && (items[i].fixed || fits(i)))
      .sort((a, b) => items[a].d - items[b].d || items[b].wide - items[a].wide);
    const first = near[0];
    if (first !== undefined) {
      if (items[first].fixed) out[first].level = 'awake';
      else keep(first, 'awake');
    }
  }

  // The rest show their still. A page the reviewer used, one with no still yet, or one
  // that ran a moment ago stays loaded and paused while the budget allows. A
  // used page shows itself, so it keeps his scroll and input. While the hub is
  // slow, a frame in view with no still yet then loads its page meanwhile,
  // nearest first, so a board whose stills are being taken isn't left blank,
  // and one whose stills are ready loads no page it would drop again.
  const rest = all.filter((i) => out[i].level === 'none');
  const stay = rest
    .filter((i) => items[i].page && !items[i].hidden && (items[i].touched || !items[i].still || items[i].idle < linger))
    .sort((a, b) => items[b].touched - items[a].touched || items[a].idle - items[b].idle);
  for (const i of stay) if (pages < loaded && fits(i)) keep(i, items[i].still && !items[i].touched ? 'still' : 'asleep');
  const waiting = rest.filter((i) => slow && out[i].level === 'none' && items[i].seen && !items[i].still).sort((a, b) => items[a].d - items[b].d);
  for (const i of waiting) if (pages < loaded && fits(i)) keep(i, 'asleep');
  for (const i of rest) if (out[i].level === 'none' && items[i].still) out[i].level = 'still';
  return out;
};

// `pane` is the area that counts as the screen. `entered` runs when a tap opens
// a frame, with `small` true when it was too small to use where it sat.
// `focused` runs when Tab reaches a frame. `grew` runs after Full pages changed
// a frame's height.
export const createFrames = ({ pane = null, entered = () => {}, focused = () => {}, grew = () => {} } = {}) => {
  const recs = new Map();
  const queue = new Set();
  let live = null;
  let pendingY = 0;
  let leaving = false;
  let full = false;
  let moving = false;
  // Whether the canvas has been looked at with frames on it.
  let looked = false;
  let timer = 0;
  let later = 0;
  let again = 0;

  // One look a moment from now. A look already on its way is left to come, so
  // stills that land one after another don't keep putting it off.
  const soon = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      sweep();
    }, 200);
  };

  // Full pages stretches frames on the canvas, never thumbnails.
  const fullOf = (rec) => full && !rec.thumb;

  // A page follows the browser's light or dark setting, so its still does too.
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const scheme = () => (dark.matches ? 'dark' : 'light');

  // Whether a still asked for or taken shows the frame's page as it is now,
  // in the current Full pages mode and color scheme.
  const same = (ask, rec) => ask.v === rec.v && ask.full === fullOf(rec) && ask.c === scheme();
  const current = (rec) => rec.got !== null && same(rec.got, rec);

  // A paused page has its animations stopped and the frames its scripts ask
  // for held, which stops a canvas or shader loop. A script that saved its own
  // copy of requestAnimationFrame keeps running, so a page out of use unloads.
  // A held frame asked for again on waking keeps the id the page was given,
  // so the page can still cancel it.
  const hold = (rec, win) => {
    const ask = win.requestAnimationFrame.bind(win);
    const cancel = win.cancelAnimationFrame.bind(win);
    const state = { held: new Map(), ask, moved: new Map() };
    let last = 0;
    win.requestAnimationFrame = (run) => {
      if (!rec.asleep) return ask(run);
      last -= 1;
      state.held.set(last, run);
      return last;
    };
    win.cancelAnimationFrame = (id) => {
      if (!state.held.delete(id)) cancel(state.moved.get(id) ?? id);
    };
    rec.held = state;
  };

  // Only a loaded page is reached into: touching a frame's document before
  // then makes the browser build one for nothing.
  const pause = (rec) => {
    rec.asleep = true;
    if (!rec.ready) {
      // A page can already animate before load, when we can't pause it yet.
      if (rec.still && (!rec.touched || rec.opening)) pageOff(rec);
      return;
    }
    const runs = (rec.frame.contentDocument?.getAnimations() ?? []).filter((run) => run.playState === 'running');
    for (const run of runs) run.pause();
    rec.runs.push(...runs);
  };

  const play = (rec) => {
    rec.asleep = false;
    for (const run of rec.runs) run.play();
    rec.runs = [];
    if (!rec.held?.held.size) return;
    const moved = new Map();
    for (const [id, run] of rec.held.held) moved.set(id, rec.held.ask(run));
    rec.held.held.clear();
    rec.held.moved = moved;
  };

  const scale = (rec) => {
    const wide = rec.box.clientWidth;
    if (rec.frame && wide > 0) rec.frame.style.transform = `scale(${wide / rec.w})`;
  };

  // A frame keeps its size at every level, so the camera can aim at it. With
  // Full pages on, it grows to its page's whole height, measured at its normal
  // height so a section sized to the screen keeps its size. A page that is not
  // loaded uses the height the hub measured.
  const stretch = (rec) => {
    rec.box.style.height = `${rec.h}px`;
    if (!full) return;
    const doc = rec.ready ? rec.frame.contentDocument : null;
    const tall = doc ? doc.documentElement.scrollHeight : (rec.tall ?? rec.h);
    rec.box.style.height = `${Math.min(Math.max(tall, rec.h), tallest)}px`;
  };

  // Ends a page's finite animations at once, as its still pictures them.
  const settle = (doc) => {
    for (const run of doc.getAnimations()) if (run.playbackRate && run.effect?.getComputedTiming().endTime < Infinity) run.finish();
  };

  const loaded = (rec, frame) => {
    if (rec.frame !== frame) return;
    rec.ready = true;
    rec.runs = [];
    rec.held = null;
    const doc = frame.contentDocument;
    if (doc) {
      doc.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && live === rec) leave();
      });
      doc.addEventListener('animationstart', () => {
        if (rec.asleep) pause(rec);
      });
      hold(rec, frame.contentWindow);
      // Autoplay includes entrance animations. A click on a still keeps
      // its final pose so the target doesn't move under the pointer.
      if (rec.asleep || (rec === live && !rec.shown && rec.still)) settle(doc);
    }
    if (rec.asleep) {
      if (rec.thumb) {
        // Give a fallback thumbnail time to draw its canvas.
        rec.asleep = false;
        setTimeout(() => {
          if (rec.frame === frame) pause(rec);
        }, 300);
      } else pause(rec);
    }
    if (fullOf(rec)) {
      stretch(rec);
      grew();
    }
    // Only take focus if the reviewer is still waiting for this page.
    const show = () => {
      if (rec.frame !== frame || !rec.ready || frame.contentDocument !== doc) return;
      rec.shown = true;
      rec.box.dataset.page = '';
      if (rec === live && pendingY) {
        if (!full) doc?.defaultView.scrollBy({ top: pendingY, behavior: 'instant' });
        pendingY = 0;
      }
      const at = document.activeElement;
      if (live === rec && rec.opening && (!at || at === document.body || rec.box.contains(at))) frame.focus({ preventScroll: true });
      rec.opening = false;
    };
    // Fixed frames have no still. Otherwise wait for paint before removing it.
    if (rec.fixed) show();
    else requestAnimationFrame(() => requestAnimationFrame(show));
  };

  const pageOn = (rec, lazy = false) => {
    if (rec.frame) return;
    const frame = el('iframe', {
      src: rec.src,
      title: rec.label,
      inert: true,
      loading: lazy ? 'lazy' : null,
      tabindex: rec.thumb ? '-1' : null,
      style: rec.thumb ? `width: ${rec.w}px; height: ${rec.h}px` : null,
    });
    frame.addEventListener('load', () => loaded(rec, frame));
    rec.frame = frame;
    rec.ready = false;
    rec.shown = false;
    rec.box.insertBefore(frame, rec.box.querySelector('.veil'));
    if (rec.thumb) scale(rec);
  };

  const pageOff = (rec) => {
    if (!rec.frame) return;
    rec.frame.remove();
    Object.assign(rec, { frame: null, ready: false, runs: [], held: null, asleep: true, touched: false });
    delete rec.box.dataset.page;
    delete rec.box.dataset.touched;
  };

  const drop = (rec) => {
    if (!rec.still) return;
    URL.revokeObjectURL(rec.still.src);
    rec.still.remove();
    rec.still = null;
    rec.got = null;
    delete rec.box.dataset.still;
  };

  // A frame with no still to show holds its page, loaded as it nears the
  // screen. A hidden one waits until it is shown.
  const fix = (rec) => {
    rec.fixed = true;
    queue.delete(rec);
    drop(rec);
    if (rec.thumb || !rec.hidden) pageOn(rec, true);
    soon();
  };

  const bucket = (wide, w) => stillScales.find((s) => s >= (wide * devicePixelRatio) / w) ?? stillScales.at(-1);
  const cap = (rec) => Math.min(rec.need, fullOf(rec) ? 1 : 2);

  // Asks the hub for a still at least `s` times the frame's size, or with no
  // `s` at the scale the frame last wanted, of the page as it is now. One
  // request per frame at a time. A frame in a folded or cut panel asks once it
  // is shown. Every frame wanted at once is queued before the first goes out.
  const want = (rec, s) => {
    if (s !== undefined) rec.need = s;
    if (stillsOff) {
      if (!rec.fixed) fix(rec);
      rec.failed = false;
      return;
    }
    // A frame showing its page because its still failed asks again once its
    // page, Full pages mode or color scheme changes, and keeps its page until
    // the new still lands.
    const healing = rec.failed && !same(rec.miss, rec);
    if ((rec.fixed && !healing) || rec.hidden || rec.need === 0 || rec.busy) return;
    if (rec.miss && same(rec.miss, rec)) return;
    if (current(rec) && rec.got.s >= cap(rec)) return;
    queue.add(rec);
    queueMicrotask(pump);
  };

  // A request that got no answer, as when the page reloads or the hub
  // restarts, starts no other: the frames ask again a little later.
  const start = (rec) => {
    pulling += 1;
    rec.busy = true;
    pull(rec).then((went) => {
      pulling -= 1;
      rec.busy = false;
      rec.fresh = false;
      if (!went) {
        clearTimeout(again);
        again = setTimeout(retry, 3000);
        return;
      }
      if (recs.has(rec.box)) want(rec);
      pump();
    });
  };
  sets.add({ queue, start, look: () => sweep() });

  const retry = () => {
    for (const rec of recs.values()) want(rec);
  };

  // The picture is decoded before it goes in, so swapping it never blanks.
  // Returns false when the hub gave no answer. A still the hub fails to take
  // is not asked for again until the page, Full pages mode or color scheme
  // changes: the frame keeps a still that still matches its page, and
  // otherwise shows the page meanwhile.
  const pull = async (rec) => {
    const ask = { s: cap(rec), v: rec.v, full: fullOf(rec), c: scheme() };
    const q = new URLSearchParams({ w: rec.w, h: rec.h, s: ask.s, v: ask.v, c: ask.c });
    if (ask.full) q.set('full', '1');
    const path = rec.file.split('/').map(encodeURIComponent).join('/');
    // A still not back within `grace` is being taken, so the frames in view
    // that wait for theirs, in any set, load their pages meanwhile.
    const tardy = setTimeout(() => {
      if (slow) return;
      slow = true;
      for (const set of sets) set.look();
    }, grace);
    const res = await fetch(`${rec.base}still/${path}?${q}`).catch(() => null);
    clearTimeout(tardy);
    const blob = res?.status === 200 ? await res.blob().catch(() => null) : null;
    if (!res || (res.status === 200 && !blob)) return false;
    if (res.status === 204) stillsOff = true;
    if (blob && rec.hidden && !rec.thumb) return true;
    const img = blob && el('img', { class: 'still', alt: '', src: URL.createObjectURL(blob) });
    const ok = img && (await img.decode().then(() => true, () => false));
    if (!ok) {
      if (img) URL.revokeObjectURL(img.src);
      if (stillsOff) {
        for (const r of recs.values()) want(r);
      } else if (recs.has(rec.box) && same(ask, rec)) {
        rec.miss = ask;
        if (!current(rec)) {
          fix(rec);
          rec.failed = true;
        }
      }
      return true;
    }
    const had = rec.got;
    if (!recs.has(rec.box) || (rec.hidden && !rec.thumb) || ask.full !== fullOf(rec) || ask.c !== scheme() || (had && ask.v < had.v)) {
      URL.revokeObjectURL(img.src);
      return true;
    }
    drop(rec);
    rec.box.prepend(img);
    rec.still = img;
    rec.got = ask;
    rec.miss = null;
    rec.gl = Number(res.headers.get('x-mock-gl')) || 0;
    rec.tall = Number(res.headers.get('x-mock-tall')) || null;
    // The picture fills exactly the area it shows, though the hub rounds its
    // pixel size.
    img.style.aspectRatio = `${rec.w} / ${ask.full ? Math.min(rec.tall ?? rec.h, tallest) : rec.h}`;
    rec.box.dataset.still = '';
    if (rec.failed) {
      rec.fixed = false;
      rec.failed = false;
      if (rec.thumb) pageOff(rec);
    }
    if (fullOf(rec) && !rec.ready) {
      stretch(rec);
      grew();
    }
    if (!had) soon();
    return true;
  };

  // A wheel gesture started on the still can keep targeting it after paint.
  // Events inside the iframe already scroll natively and never bubble here.
  const scrollPreview = (e) => {
    if (full || e.ctrlKey || e.metaKey || !e.deltaY) return;
    e.preventDefault();
    e.stopPropagation();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? live.h : 1;
    const top = e.deltaY * unit;
    if (!('page' in live.box.dataset)) pendingY += top;
    else live.frame.contentDocument?.defaultView.scrollBy({ top, behavior: 'instant' });
  };

  const deactivate = () => {
    live.box.removeEventListener('wheel', scrollPreview);
    live = null;
    pendingY = 0;
  };

  const release = (rec) => {
    pageOff(rec);
    drop(rec);
    queue.delete(rec);
    sized.unobserve(rec.box);
    recs.delete(rec.box);
    if (live === rec) deactivate();
  };

  // A frame shown, hidden, resized or removed makes the canvas look again. A
  // thumbnail also scales its page and asks for a still of its new size.
  const sized = new ResizeObserver((entries) => {
    let shown = false;
    for (const { target } of entries) {
      const rec = recs.get(target);
      if (!rec) continue;
      if (!target.isConnected) release(rec);
      else if (rec.thumb) {
        rec.hidden = target.clientWidth === 0;
        if (rec.hidden) continue;
        scale(rec);
        want(rec, bucket(target.clientWidth, rec.w));
      } else if (rec.hidden && target.clientWidth > 0) shown = true;
    }
    // A frame shown again from a folded or cut panel takes its level at once.
    if (shown) requestAnimationFrame(sweep);
    soon();
  });

  // Once the canvas is still: one read of every frame's place, then each frame
  // takes the level plan gives it.
  const sweep = () => {
    if (moving) return;
    const p = (pane ?? document.documentElement).getBoundingClientRect();
    const cx = p.left + p.width / 2;
    const cy = p.top + p.height / 2;
    // Frames this near the middle take stills sharp enough for their size on
    // screen; the rest take the smallest until they come near.
    const reach = Math.hypot(p.width, p.height);
    const now = performance.now();
    const list = [];
    for (const rec of [...recs.values()]) {
      if (!rec.box.isConnected) {
        release(rec);
        continue;
      }
      if (rec.thumb) continue;
      const b = rec.box.getBoundingClientRect();
      if (rec === live && b.width < watchable && b.width < rec.wide) leave();
      rec.wide = b.width;
      // A frame just shown from a folded or cut panel waits for its still,
      // which comes soon, instead of loading its page meanwhile.
      if (rec.hidden && b.width > 0 && !rec.got && !rec.fixed) rec.fresh = true;
      rec.hidden = b.width === 0;
      // Folded and cut rounds can fetch their still again from the hub.
      // Keep offscreen rounds ready for panning.
      if (rec.hidden && rec.still) {
        drop(rec);
        rec.miss = null;
      }
      rec.seen = !rec.hidden && b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top;
      rec.d = rec.hidden ? Infinity : Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top - cy, 0, cy - b.bottom));
      list.push(rec);
    }
    if (live && !live.seen) leave();
    if (list.length > 0) looked = true;
    const levels = plan(
      list.map((rec) => ({ live: rec === live, seen: rec.seen, wide: rec.wide, d: rec.d, hidden: rec.hidden, still: Boolean(rec.got) || rec.fresh, fixed: rec.fixed, page: Boolean(rec.frame), touched: rec.touched, gl: rec.gl, idle: now - rec.since })),
      { slow },
    );
    let wait = Infinity;
    for (const [i, rec] of list.entries()) {
      const { level, page } = levels[i];
      if (page) pageOn(rec, rec.fixed);
      else pageOff(rec);
      if (level === 'live' || level === 'awake') {
        play(rec);
        rec.since = now;
      } else pause(rec);
      rec.level = level;
      if (rec.box.dataset.level !== level) rec.box.dataset.level = level;
      if (page && level === 'still') wait = Math.min(wait, linger - (now - rec.since));
      want(rec, rec.d < reach ? bucket(rec.wide, rec.w) : stillScales[0]);
      if (rec.fresh && !rec.busy && !queue.has(rec)) {
        rec.fresh = false;
        soon();
      }
    }
    clearTimeout(later);
    if (wait < Infinity) later = setTimeout(soon, Math.max(wait, 0));
  };

  const enter = (rec) => {
    if (live === rec) return;
    entered(rec.box, { small: rec.box.getBoundingClientRect().width < watchable });
    leave();
    // A tap can switch pages before the next camera sweep.
    for (const other of recs.values()) {
      if (other === rec || other.level !== 'awake') continue;
      pause(other);
      other.level = other.still && !other.touched ? 'still' : 'asleep';
      other.box.dataset.level = other.level;
    }
    live = rec;
    rec.box.addEventListener('wheel', scrollPreview, { passive: false });
    rec.touched = true;
    rec.level = 'live';
    rec.box.dataset.level = 'live';
    rec.box.dataset.touched = '';
    pageOn(rec);
    if (rec.frame.loading === 'lazy') rec.frame.loading = 'eager';
    play(rec);
    rec.since = performance.now();
    rec.frame.inert = false;
    rec.opening = !('page' in rec.box.dataset);
    if (!rec.opening) rec.frame.focus({ preventScroll: true });
  };

  // Ends live use, and with a node only when the node is outside the live
  // frame. Focus goes back to the frame's veil without bringing it into view.
  const leave = (node) => {
    if (!live || (node && live.box.contains(node))) return false;
    const rec = live;
    deactivate();
    rec.frame.inert = true;
    pause(rec);
    rec.level = rec.frame ? 'asleep' : 'still';
    rec.box.dataset.level = rec.level;
    leaving = true;
    rec.box.querySelector('.veil').focus({ preventScroll: true });
    leaving = false;
    soon();
    return true;
  };

  addEventListener('message', (e) => {
    if (e.data?.mock === 'leave' && live && e.source === live.frame?.contentWindow) leave();
  });

  dark.addEventListener('change', retry);

  return {
    // A box for one round's page. `file` is the round's src from board.json and
    // `base` the path of the board it belongs to. A thumbnail fills the element
    // it is put in, is never used live, shows its page only paused, and gets
    // its still ahead of any frame on the canvas.
    make: ({ file, base = here, size: [w, h], label = '', thumb = false }) => {
      const box = el('div', { class: 'view', style: thumb ? null : `width: ${w}px; height: ${h}px` });
      const rec = { box, file, base, src: url(file, base), w, h, label, thumb, frame: null, ready: false, asleep: true, runs: [], held: null, still: null, got: null, miss: null, need: 0, busy: false, v: 0, gl: null, tall: null, fixed: false, failed: false, fresh: false, touched: false, opening: false, level: '', since: -Infinity, seen: false, hidden: thumb, wide: 0, d: thumb ? -1 : Infinity };
      if (!thumb) {
        const veil = el('button', { class: 'veil', type: 'button', 'aria-label': `${label}. Press Enter to focus this preview.` });
        // Pointerup already opened the frame. A synthetic mouse click after zoom can hit the board behind it.
        veil.addEventListener('touchend', (e) => e.preventDefault());
        veil.addEventListener('click', (e) => {
          if (e.detail === 0) enter(rec);
        });
        veil.addEventListener('focus', () => {
          if (!leaving) focused(box);
        });
        box.append(veil);
      }
      recs.set(box, rec);
      sized.observe(box);
      // The hub pictures only its own files, and a query would be lost.
      if (stillsOff || remote(file) || /[?#]/.test(file)) fix(rec);
      return box;
    },

    // The camera redrew; `now` says whether it is still moving. Moving pauses
    // every page but the live one, and stills stand in for them. On Fit,
    // switch small previews to stills before painting the overview.
    placed: (now, fitted) => {
      if (!now) {
        moving = false;
        clearTimeout(timer);
        timer = 0;
        return !looked || fitted ? sweep() : soon();
      }
      if (moving) return;
      moving = true;
      for (const rec of recs.values()) if (rec !== live) pause(rec);
    },

    // A click that did not drag. Opens the frame it landed on, if not open
    // already, and returns true, or returns false when it missed every frame.
    tap: (node) => {
      const rec = recs.get(node.closest('.view'));
      if (!rec) return false;
      enter(rec);
      return true;
    },

    leave,

    full: (on) => {
      full = on;
      for (const rec of recs.values()) {
        if (rec.thumb) continue;
        stretch(rec);
        want(rec);
      }
      grew();
    },

    // The hub's list of changed files, with every page that loaded one, or '*'
    // for every page. A page on it reloads where it runs or the reviewer used it;
    // elsewhere it unloads, and its still is taken again.
    reload: (paths) => {
      const all = paths.includes('*');
      for (const rec of recs.values()) {
        if (rec.base !== here || remote(rec.file) || !(all || paths.includes(filePart(rec.file)))) continue;
        rec.v += 1;
        if (rec.frame && (rec.fixed || rec.touched || rec.level === 'awake' || rec.level === 'live')) {
          rec.ready = false;
          delete rec.box.dataset.page;
          rec.frame.src = rec.src;
        } else pageOff(rec);
        want(rec);
      }
    },
  };
};
