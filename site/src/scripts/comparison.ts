import { arrival, decodeLabel, many, one } from "./dom";

const copyPoster = (source: HTMLElement, id: string) => {
  const poster = source.cloneNode(true) as HTMLElement;
  // Inline SVG text paths must point to their own copy of the arc.
  if (poster.querySelector("textPath")) {
    one("path[id]", poster).id = id;
    one("textPath", poster).setAttribute("href", "#" + id);
  }
  return poster;
};

const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

// One cycle: rest on the original, turn over, rest on the revision, turn back.
const rests = [1.4, 2.6];
const turnTime = 1.15;
const cycle = rests[0] + rests[1] + 2 * turnTime;
const position = (t: number) => {
  let s = t % cycle;
  let turns = Math.floor(t / cycle) * 2;
  for (const rest of rests) {
    if (s < rest) return { turns, p: 0, left: rest - s };
    s -= rest;
    if (s < turnTime) return { turns, p: s / turnTime, left: 0 };
    s -= turnTime;
    turns += 1;
  }
  return { turns, p: 0, left: 0 };
};

// The card shows the original on its front and the revision on its back, and
// leans a little toward the mouse. It sleeps between turns and off screen.
const initFlip = (motion: MediaQueryList, figure: HTMLElement) => {
  const card = one(".card", figure);
  const tags = figure.querySelectorAll<HTMLElement>("[data-round]");
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  let height = 0;
  let side = -1;
  let shown = false;
  let raf = 0;
  let nap = 0;
  let clock = 0;
  let last = 0;

  const draw = () => {
    const { turns, p, left } = position(clock);
    const e = ease(p);
    const arc = Math.sin(Math.PI * p);
    lean.x += (lean.toX - lean.x) * 0.08;
    lean.y += (lean.toY - lean.y) * 0.08;
    const turn = 180 * (turns + e) + lean.x * 17;
    const lift = 0.03 * arc * height;
    card.style.transform =
      `translate3d(0, ${-lift}px, ${0.14 * arc * height}px) ` +
      `rotateX(${9 * arc - lean.y * 12.6}deg) rotateY(${turn}deg) rotateZ(${-2.9 * arc}deg)`;
    // Shade the card as it turns away, and keep true color at rest.
    const face = Math.cos((turn * Math.PI) / 180);
    const facing = Math.abs(face);
    // WebKit can show the far side through, so only the near one is drawn.
    card.dataset.face = face > 0 ? "front" : "back";
    card.style.setProperty("--dim", (0.28 * (1 - facing)).toFixed(3));
    // The label turns over with the card, when the card is edge-on.
    const next = Math.round(turns + e) % 2;
    if (next !== side) {
      side = next;
      tags.forEach((tag) =>
        tag.classList.toggle("on", Number(tag.dataset.round) === side),
      );
    }
    const leaning =
      Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) > 0.001;
    return leaning ? 0 : left;
  };

  const tick = (now: number) => {
    clock += Math.min(now - last, 50) / 1000;
    last = now;
    const left = draw();
    if (left) nap = window.setTimeout(wake, left * 1000);
    else raf = requestAnimationFrame(tick);
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    clearTimeout(nap);
    nap = 0;
  };

  // Picks the clock up where the nap left it.
  const wake = () => {
    if (nap) clock += (performance.now() - last) / 1000;
    stop();
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const sync = () => {
    stop();
    const live = motion.matches;
    figure.classList.toggle("live", live);
    if (!live) {
      card.style.transform = "";
      side = -1;
      tags.forEach((tag) =>
        tag.classList.toggle("on", tag.dataset.round === "1"),
      );
      return;
    }
    draw();
    if (shown && !document.hidden) wake();
  };

  // The front face is a copy of the original round, made for the card alone.
  const refresh = () => {
    card.querySelector(".front")?.remove();
    const front = copyPoster(one(".first .poster"), "frontArc");
    front.classList.add("front");
    front.setAttribute("aria-hidden", "true");
    card.prepend(front);
  };

  new ResizeObserver(() => {
    height = card.offsetHeight;
    // A camera about three card-heights away, as in the chosen mock.
    figure.style.perspective = `${Math.round(height * 3.3)}px`;
  }).observe(card);
  addEventListener("pointermove", (e) => {
    if (!shown || !motion.matches || e.pointerType !== "mouse") return;
    const box = figure.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    lean.toX = Math.min(Math.max(x, 0), 1) - 0.5;
    lean.toY = Math.min(Math.max(y, 0), 1) - 0.5;
    if (nap) wake();
  });
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    sync();
  }).observe(figure);
  document.addEventListener("visibilitychange", sync);
  motion.addEventListener("change", sync);
  refresh();
  sync();
  return refresh;
};

// Matches the flip rules in index.scss.
const flips = matchMedia(
  "(prefers-reduced-motion: no-preference) and (max-width: 960px)",
);

export const initComparison = () => {
  const compare = one(".compare");
  decodeLabel(one("small", compare), arrival);
  many(".first figcaption, .flip [data-round]").forEach((el) =>
    decodeLabel(el, arrival),
  );
  initFlip(flips, one(".flip", compare));
};
