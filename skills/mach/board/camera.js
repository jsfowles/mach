// The canvas camera: pan, zoom, fitting the board and landing on one element.
//
// Labels and buttons on the canvas are sized in --u, one screen pixel in canvas
// units, so they hold their size while frames zoom. That makes the layout depend
// on the zoom, and the camera owns that loop: it sets --u as the zoom changes and
// keeps the frame the reviewer aimed at where it was while the layout shifts around it.

// A tile narrower than this on screen is too small to compare.
const smallest = 280;

// `press` says whether a pointer-down may start a drag. `tap` gets a click that
// did not drag. `placed` runs after each redraw with the view.
export const createCamera = ({ stage, pane, world, press, tap, placed }) => {
  const cam = {
    view: { k: 1, x: 0, y: 0 },
    // Fit keeps following the board as options arrive, until the reviewer moves the view.
    auto: false,
    moving: false,
    dragging: false,
  };

  const labelFloor = () => world.hasAttribute('data-matrix') ? 0.09 : 0.12;
  const unitFor = (k) => `${1 / Math.min(Math.max(k, labelFloor()), 1.5)}px`;
  const setUnit = (k) => world.style.setProperty('--u', unitFor(k));
  const transform = () => {
    const { k, x, y } = cam.view;
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  };

  let aim = null;
  stage.addEventListener('pointermove', (e) => {
    aim = { x: e.clientX, y: e.clientY };
  });

  const nearest = () => {
    const p = pane.getBoundingClientRect();
    const at = aim ?? { x: p.left + p.width / 2, y: p.top + p.height / 2 };
    let found = null;
    let near = Infinity;
    for (const box of world.querySelectorAll('.view')) {
      const b = box.getBoundingClientRect();
      if (b.width === 0) continue;
      const d = Math.hypot(Math.max(b.left - at.x, 0, at.x - b.right), Math.max(b.top - at.y, 0, at.y - b.bottom));
      if (d < near) [near, found] = [d, box];
    }
    return found;
  };

  // Resizes the labels for the current zoom and holds the frame nearest the
  // pointer where it was on screen. This runs on every frame of a zoom, so the
  // labels keep their size the whole way. One zoom keeps one held frame.
  let held = null;
  const reUnit = () => {
    const anchor = held ?? nearest();
    if (cam.moving) held = anchor;
    const before = anchor?.getBoundingClientRect();
    setUnit(cam.view.k);
    if (!anchor) return;
    const after = anchor.getBoundingClientRect();
    // Zooming out grows the labels relative to the frames. Keep an exposed
    // leading edge on screen instead of pushing it behind the pinned labels.
    const edge = (origin, delta) => world.hasAttribute('data-matrix') && origin >= 0
      ? Math.max(Math.min(origin, 16), origin + delta) : origin + delta;
    cam.view = { ...cam.view, x: edge(cam.view.x, before.left - after.left), y: edge(cam.view.y, before.top - after.top) };
    transform();
  };

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const minZoom = () => world.hasAttribute('data-matrix') ? 0.005 : 0.05;
  const clampZoom = (k) => Math.min(Math.max(k, minZoom()), 2);
  let wheel = null;
  let queued = false;
  const place = (time) => {
    queued = false;
    if (wheel) {
      const { x, y, from, target, start } = wheel;
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, time - start) / 120);
      scaleAt(x, y, target + (from - target) * (1 - t) ** 3);
      wheel.last = time;
      if (t < 1) draw();
      else wheel = null;
    }
    transform();
    const { k, x, y } = cam.view;
    if (world.style.getPropertyValue('--u') !== unitFor(k)) reUnit();

    // The dot grid is set on the pane alone, so moving it restyles nothing else.
    let grid = 24 * k;
    while (grid < 14) grid *= 2;
    while (grid > 56) grid /= 2;
    pane.style.backgroundSize = `${grid}px ${grid}px`;
    pane.style.backgroundPosition = `${cam.view.x % grid}px ${cam.view.y % grid}px`;
    placed(cam.view);
  };
  const draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(place);
  };
  cam.refresh = draw;

  let still = 0;
  // Marks the canvas as moving until it rests for a moment.
  const moved = () => {
    cam.auto = false;
    if (!cam.moving) {
      cam.moving = true;
      stage.classList.add('moving');
    }
    clearTimeout(still);
    still = setTimeout(() => {
      cam.moving = false;
      held = null;
      stage.classList.remove('moving');
      draw();
    }, 160);
  };

  const scaleAt = (px, py, k) => {
    const { view } = cam;
    cam.view = { k, x: px - ((px - view.x) / view.k) * k, y: py - ((py - view.y) / view.k) * k };
  };

  cam.zoomAt = (px, py, next) => {
    wheel = null;
    cam.auto = false;
    scaleAt(px, py, clampZoom(next));
    draw();
  };

  cam.zoomBy = (factor) => cam.zoomAt(pane.clientWidth / 2, pane.clientHeight / 2, cam.view.k * factor);

  cam.panBy = (dx, dy, auto = false) => {
    wheel = null;
    cam.auto = auto;
    cam.view = { ...cam.view, x: cam.view.x + dx, y: cam.view.y + dy };
    draw();
  };

  // Returns to a view saved earlier.
  cam.restore = (view) => {
    wheel = null;
    cam.auto = false;
    cam.view = view;
    setUnit(view.k);
    draw();
  };

  // The space a fitted thing may fill. `right` is the room a side panel takes.
  const room = (right) => ({ w: pane.clientWidth - 32 - right, h: pane.clientHeight - 48 - 32 });

  // Above the label floor, previews scale while labels hold their screen
  // size. Measure both ends and interpolate each axis. Below that floor, even
  // labels scale, so the smaller measurement alone is enough.
  const settleOn = (size, space) => {
    // A direct link often opens a round that already fits at natural size.
    const natural = !world.style.getPropertyValue('--u') ? size() : null;
    if (natural?.w && natural.h && natural.w <= space.w && natural.h <= space.h) {
      setUnit(1);
      return { k: 1, ...natural };
    }
    const measure = (k) => {
      setUnit(k);
      return size();
    };
    const floor = labelFloor();
    const small = measure(floor);
    if (!small.w || !small.h) return null;
    const limit = Math.min(space.w / small.w, space.h / small.h);
    if (limit <= floor) return { k: Math.max(minZoom(), limit), ...small };

    const large = natural ?? measure(1);
    if (large.w <= space.w && large.h <= space.h) return { k: 1, ...large };
    const scale = (min, max, room) => {
      if (max <= room) return 1;
      const start = min * floor;
      return floor + (1 - floor) * (room - start) / (max - start);
    };
    const k = Math.min(scale(small.w, large.w, space.w), scale(small.h, large.h, space.h));
    return { k, ...measure(k) };
  };

  // Shows the whole board, with its tiles in as many columns as makes them biggest.
  // Too many to be useful at that size stay readable and run down, unless `whole`
  // asks for every one.
  cam.fit = (right = 32, { count, wide, columns, trimGutter }, whole = false) => {
    wheel = null;
    cam.auto = true;
    const space = room(right);
    // An opened history can run past the columns.
    const size = () => ({ w: Math.max(world.offsetWidth, ...[...world.children].map((row) => row.offsetWidth)), h: world.offsetHeight });
    const settleIn = (cols, box = size) => {
      world.style.setProperty('--cols', cols);
      return settleOn(box, space);
    };
    // A long flow can extend to the right. Open on the first section at a
    // readable scale instead of shrinking every row to the longest one.
    const [first, next] = !whole && world.hasAttribute('data-matrix')
      ? world.querySelectorAll('[data-flow-heading="screens"]') : [];
    if (first) {
      const screens = first.querySelectorAll('.flow-screen');
      const across = Math.max(1, Math.round((space.w - 96) / smallest));
      const end = screens[Math.min(across, screens.length) - 1];
      const section = () => ({ w: end.offsetLeft + end.offsetWidth, h: next?.offsetTop ?? world.offsetHeight });
      let at = settleOn(section, space);
      if (at && at.k * wide < Math.min(smallest, space.w) && at.h * at.k >= space.h - 1) {
        at = settleOn(() => ({ w: section().w, h: 1 }), space);
      }
      if (at) {
        const width = Math.min(space.w, world.offsetWidth * at.k);
        cam.view = { k: at.k, x: 32 + (space.w - width) / 2, y: 32 };
        transform();
        draw();
        return;
      }
    }
    let best = { cols: 1, k: 0 };
    for (let cols = columns ?? 1; cols <= (columns ?? count); cols++) {
      const k = settleIn(cols)?.k ?? 0;
      if (k > best.k) best = { cols, k };
    }
    const least = Math.min(smallest, wide * 0.55, space.w);
    const down = !whole && count > 1 && best.k * wide < least;
    const at = down
      ? settleIn(columns ?? Math.min(count, Math.max(1, Math.floor((space.w + 28) / (least + 28)))), () => ({ w: size().w, h: 1 }))
      : settleIn(best.cols);
    if (!at) return;
    const height = at.h * at.k;
    const topAligned = down || world.hasAttribute('data-layout-overview');
    let top = topAligned ? 28 : 48 + Math.max(0, (space.h - height) / 2);
    if (trimGutter) top = Math.min(top, Math.max(0, pane.clientHeight - height));
    cam.view = { k: at.k, x: 32 + Math.max(0, (space.w - at.w * at.k) / 2), y: top };
    // A step link measures its destination immediately after fitting.
    transform();
    draw();
  };

  // Zooms to one element on the canvas, such as a round's panel.
  cam.focus = (node, right = 32, auto = false) => {
    wheel = null;
    cam.auto = auto;
    transform();
    const from = cam.view;
    const p = pane.getBoundingClientRect();
    const space = room(right);
    const box = () => node.getBoundingClientRect();
    const at = settleOn(() => {
      const rect = box();
      return { w: rect.width / from.k, h: rect.height / from.k };
    }, space);
    if (!at) return;
    const rect = box();
    const wx = (rect.left - p.left - from.x) / from.k;
    const wy = (rect.top - p.top - from.y) / from.k;
    cam.view = { k: at.k, x: 32 + (space.w - at.w * at.k) / 2 - wx * at.k, y: 48 + (space.h - at.h * at.k) / 2 - wy * at.k };
    draw();
  };

  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      moved();
      const unit = e.deltaMode === 1 ? 16 : 1;
      if (!e.ctrlKey && !e.metaKey) return cam.panBy(-e.deltaX * unit, -e.deltaY * unit);
      const box = pane.getBoundingClientRect();
      const delta = Math.max(-100, Math.min(100, e.deltaY * (e.deltaMode === 2 ? box.height : unit)));
      const from = cam.view.k;
      const base = wheel && (wheel.target - from) * delta <= 0 ? wheel.target : from;
      const target = clampZoom(base * Math.exp(-delta * 0.0015));
      // A stream of wheel events can arrive just before every paint.
      const start = wheel?.last ?? wheel?.start ?? performance.now();
      wheel = { x: e.clientX - box.left, y: e.clientY - box.top, from, target, start };
      draw();
    },
    { passive: false },
  );

  let pinch = 1;
  stage.addEventListener('gesturestart', (e) => {
    e.preventDefault();
    wheel = null;
    pinch = cam.view.k;
  });
  stage.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    moved();
    const box = pane.getBoundingClientRect();
    cam.zoomAt(e.clientX - box.left, e.clientY - box.top, pinch * e.scale);
  });

  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !press(e.target)) return;
    wheel = null;
    drag = { id: e.pointerId, from: e.target, sx: e.clientX, sy: e.clientY, x: cam.view.x, y: cam.view.y, moved: false };
    cam.dragging = true;
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    moved();
    stage.classList.add('panning');
    cam.view = { ...cam.view, x: drag.x + dx, y: drag.y + dy };
    draw();
  });

  const drop = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { from, moved: went } = drag;
    drag = null;
    cam.dragging = false;
    stage.classList.remove('panning');
    if (!went && e.type !== 'pointercancel') tap(from);
  };
  stage.addEventListener('pointerup', drop);
  stage.addEventListener('pointercancel', drop);

  return cam;
};
