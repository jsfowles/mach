import { el, here, passKey, url } from './dom.js';
import { filePart, remote, tallest } from './shape.mjs';

// A frame narrower than this on screen is too small to watch or use.
const watchable = 240;
// A page that stops running stays loaded this long, so looking away and back
// does not reload it.
const linger = 10000;
// Keep visible previews on the board. Use spare slots for recently used pages.
export const plan = (items, limit = 16) => {
  const active = items.find((item) => item.live) ?? items
    .filter((item) => item.seen && item.wide >= watchable)
    .sort((a, b) => a.d - b.d || b.wide - a.wide)[0];
  const visible = items.filter((item) => item.seen || item.live).length;
  const warm = new Set(items
    .filter((item) => !item.hidden && !item.seen && item.page && item.idle < linger)
    .sort((a, b) => a.idle - b.idle)
    .slice(0, Math.max(0, limit - visible)));
  return items.map((item) => {
    if (item.live) return 'live';
    if (item === active) return 'awake';
    return item.seen || warm.has(item) ? 'asleep' : 'none';
  });
};

// `pane` is the area that counts as the screen. `entered` runs when a tap opens
// a frame, with `small` true when it was too small to use where it sat.
// `focused` runs when Tab reaches a frame. `grew` runs after Full pages changed
// a frame's height. `ready` runs when a page has loaded. `left` runs when Esc
// inside a page leaves it.
export const createFrames = ({ pane = null, entered = () => {}, focused = () => {}, grew = () => {}, ready = () => {}, left = () => {} } = {}) => {
  const recs = new Map();
  let live = null;
  // The frames of the round being tuned, which all play while they are on screen.
  let driven = new Set();
  let pendingY = 0;
  let leaving = false;
  let full = false;
  let moving = false;
  // Whether the canvas has been looked at with frames on it.
  let looked = false;
  let timer = 0;
  let later = 0;
  const soon = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      sweep();
    }, moving ? 64 : 200);
  };

  // A paused page has its animations stopped and the frames its scripts ask
  // for held, which stops a canvas or shader loop. A script that saved its own
  // copy of requestAnimationFrame keeps running, so a page out of use unloads.
  // A held frame asked for again on waking keeps the id the page was given,
  // so the page can still cancel it.
  const hold = (rec, win) => {
    const ask = win.requestAnimationFrame.bind(win);
    const cancel = win.cancelAnimationFrame.bind(win);
    const state = { waiting: new Map(), ask, moved: new Map() };
    let last = 0;
    win.requestAnimationFrame = (run) => {
      if (!rec.asleep) return ask(run);
      last -= 1;
      state.waiting.set(last, run);
      return last;
    };
    win.cancelAnimationFrame = (id) => {
      if (!state.waiting.delete(id)) cancel(state.moved.get(id) ?? id);
    };
    rec.held = state;
  };

  // Only a loaded page is reached into: touching a frame's document before
  // then makes the browser build one for nothing.
  const pause = (rec) => {
    rec.asleep = true;
    if (!rec.ready) return;
    const runs = (rec.frame.contentDocument?.getAnimations() ?? []).filter((run) => run.playState === 'running');
    for (const run of runs) run.pause();
    rec.runs.push(...runs);
  };

  const play = (rec) => {
    rec.asleep = false;
    // One that was replayed or removed since is no longer this page's to play.
    for (const run of rec.runs) if (run.playState === 'paused') run.play();
    rec.runs = [];
    if (!rec.held?.waiting.size) return;
    const moved = new Map();
    for (const [id, run] of rec.held.waiting) moved.set(id, rec.held.ask(run));
    rec.held.waiting.clear();
    rec.held.moved = moved;
  };

  const scale = (rec) => {
    const wide = rec.box.clientWidth;
    if (rec.frame && wide > 0) rec.frame.style.transform = `scale(${wide / rec.w})`;
  };

  // A frame keeps its size at every level, so the camera can aim at it. With
  // Full pages on, it grows to its page's whole height, measured at its normal
  // height so a section sized to the screen keeps its size. A page that is not
  // loaded keeps its last measured height.
  const stretch = (rec) => {
    rec.box.style.height = `${rec.h}px`;
    if (rec.ready && !rec.frame.hasAttribute('popover')) {
      const height = rec.frame.contentDocument?.documentElement.scrollHeight ?? rec.h;
      rec.tall = Math.min(height, tallest);
      rec.box.toggleAttribute('data-overflow', rec.tall > rec.h);
    }
    if (full && rec.tall > rec.h) rec.box.style.height = `${rec.tall}px`;
  };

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
        if (e.key !== 'Escape' || live !== rec) return;
        leave();
        left();
      });
      doc.addEventListener('keydown', passKey);
      doc.addEventListener('animationstart', () => {
        if (rec.asleep) pause(rec);
      });
      hold(rec, frame.contentWindow);
      if (rec.asleep) settle(doc);
    }
    if (rec.asleep) {
      if (rec.thumb) {
        // Give a thumbnail time to draw its canvas.
        rec.asleep = false;
        setTimeout(() => {
          if (rec.frame === frame) pause(rec);
        }, 300);
      } else pause(rec);
    }
    rec.observer?.disconnect();
    if (!rec.thumb) {
      stretch(rec);
      if (full) grew();
      if (doc?.body) {
        rec.observer = new ResizeObserver(() => {
          // An expanded page measures itself against its new viewport.
          if (full && rec.tall > rec.h) return;
          stretch(rec);
          if (full && rec.tall > rec.h) grew();
        });
        rec.observer.observe(doc.body);
      }
    }
    rec.box.dataset.page = '';
    if (rec === live && pendingY) {
      if (!full) doc?.defaultView.scrollBy({ top: pendingY, behavior: 'instant' });
      pendingY = 0;
    }
    const at = document.activeElement;
    if (live === rec && rec.opening && (!at || at === document.body || rec.box.contains(at))) frame.focus({ preventScroll: true });
    rec.opening = false;
    if (doc && !rec.thumb) ready(rec.box, doc);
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
    rec.box.insertBefore(frame, rec.box.querySelector('.veil'));
    if (rec.thumb) scale(rec);
  };

  const pageOff = (rec) => {
    if (!rec.frame) return;
    rec.observer?.disconnect();
    rec.observer = null;
    rec.frame.remove();
    Object.assign(rec, { frame: null, ready: false, runs: [], held: null, asleep: true });
    delete rec.box.dataset.page;
  };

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
    live.frame?.removeAttribute('popover');
    live = null;
    pendingY = 0;
  };

  const release = (rec) => {
    pageOff(rec);
    sized.unobserve(rec.box);
    recs.delete(rec.box);
    if (live === rec) deactivate();
  };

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
      } else if (rec.hidden && target.clientWidth > 0) shown = true;
    }
    // A frame shown again from a folded or cut panel takes its level at once.
    if (shown) requestAnimationFrame(sweep);
    soon();
  });

  // Sample visibility during gestures without starting playback until rest.
  const sweep = () => {
    const p = (pane ?? document.documentElement).getBoundingClientRect();
    const cx = p.left + p.width / 2;
    const cy = p.top + p.height / 2;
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
      rec.hidden = b.width === 0;
      rec.seen = !rec.hidden && b.left < p.right && b.right > p.left && b.top < p.bottom && b.bottom > p.top;
      rec.d = rec.hidden ? Infinity : Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top - cy, 0, cy - b.bottom));
      list.push(rec);
    }
    if (live && !live.seen) leave();
    if (list.length > 0) looked = true;
    const levels = plan(list.map((rec) => ({
      live: rec === live, seen: rec.seen, wide: rec.wide, d: rec.d,
      hidden: rec.hidden, page: Boolean(rec.frame), idle: now - rec.since,
    })));
    let wait = Infinity;
    for (const [i, rec] of list.entries()) {
      const wanted = rec.seen && levels[i] === 'asleep' && driven.has(rec.box) ? 'awake' : levels[i];
      const level = moving && wanted === 'awake' ? 'asleep' : wanted;
      if (level === 'none') pageOff(rec);
      else pageOn(rec);
      if (rec.seen) rec.since = now;
      if (level === 'live' || level === 'awake') play(rec);
      else if (!rec.asleep) pause(rec);
      rec.level = level;
      if (rec.box.dataset.level !== level) rec.box.dataset.level = level;
      if (!rec.seen && rec.frame) wait = Math.min(wait, linger - (now - rec.since));
    }
    clearTimeout(later);
    if (wait < Infinity) later = setTimeout(soon, Math.max(wait, 0));
  };

  const enter = (rec) => {
    if (live === rec) return;
    leave();
    // A tap can switch pages before the next camera sweep.
    for (const other of recs.values()) {
      if (other === rec || other.level !== 'awake') continue;
      pause(other);
      other.level = 'asleep';
      other.box.dataset.level = other.level;
    }
    live = rec;
    rec.box.addEventListener('wheel', scrollPreview, { passive: false });
    rec.level = 'live';
    rec.box.dataset.level = 'live';
    pageOn(rec);
    if (rec.frame.loading === 'lazy') rec.frame.loading = 'eager';
    play(rec);
    rec.since = performance.now();
    rec.frame.inert = false;
    entered(rec.box, { frame: rec.frame, small: rec.box.getBoundingClientRect().width < watchable });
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
    rec.level = 'asleep';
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

  return {
    make: ({ file, base = here, size: [w, h], label = '', thumb = false }) => {
      const box = el('div', { class: 'view', style: thumb ? null : `width: ${w}px; height: ${h}px` });
      const rec = { box, file, base, src: url(file, base), w, h, label, thumb, frame: null, ready: false, asleep: true, runs: [], held: null, tall: null, opening: false, level: '', since: -Infinity, seen: false, hidden: thumb, wide: 0, d: thumb ? -1 : Infinity };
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
      if (thumb) pageOn(rec, true);
      return box;
    },

    placed: (now, fitted) => {
      if (!now) {
        const stopped = moving;
        moving = false;
        clearTimeout(timer);
        timer = 0;
        return stopped || !looked || fitted ? sweep() : soon();
      }
      if (moving) return soon();
      moving = true;
      clearTimeout(timer);
      timer = 0;
      soon();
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

    page: (box) => {
      const rec = recs.get(box);
      return rec?.ready ? rec.frame.contentDocument : null;
    },

    pages: () => [...recs.values()].filter((rec) => rec.ready && !rec.thumb && rec.frame.contentDocument).map((rec) => [rec.box, rec.frame.contentDocument]),

    drive: (boxes) => {
      if (boxes.length === driven.size && boxes.every((box) => driven.has(box))) return;
      driven = new Set(boxes);
      soon();
    },

    full: (on) => {
      full = on;
      for (const rec of recs.values()) {
        if (rec.thumb) continue;
        stretch(rec);
      }
      grew();
    },

    reload: (paths) => {
      const all = paths.includes('*');
      for (const rec of recs.values()) {
        if (rec.base !== here || remote(rec.file) || !(all || paths.includes(filePart(rec.file)))) continue;
        if (rec.frame) {
          rec.ready = false;
          delete rec.box.dataset.page;
          rec.frame.src = rec.src;
        }
      }
    },
  };
};
