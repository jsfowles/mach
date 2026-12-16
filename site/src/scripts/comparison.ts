import { decodeLabel, many, one } from "./dom";
import { posters } from "./posters";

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
    if (s < rest) return { turns, p: 0 };
    s -= rest;
    if (s < turnTime) return { turns, p: s / turnTime };
    s -= turnTime;
    turns += 1;
  }
  return { turns, p: 0 };
};

// The card shows the original on its front and the revision on its back, and
// leans a little toward the pointer. It runs only while on screen.
const initFlip = (motion: MediaQueryList, figure: HTMLElement) => {
  const card = one(".card", figure);
  const tags = figure.querySelectorAll<HTMLElement>("[data-round]");
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  let height = 0;
  let side = -1;
  let shown = false;
  let raf = 0;
  let clock = 0;
  let last = 0;

  const draw = () => {
    const { turns, p } = position(clock);
    const e = ease(p);
    const arc = Math.sin(Math.PI * p);
    lean.x += (lean.toX - lean.x) * 0.08;
    lean.y += (lean.toY - lean.y) * 0.08;
    const turn = 180 * (turns + e) + lean.x * 17;
    const lift = (0.03 * arc + Math.sin(clock * 1.3) * 0.006) * height;
    card.style.transform =
      `translate3d(0, ${-lift}px, ${0.14 * arc * height}px) ` +
      `rotateX(${9 * arc - lean.y * 12.6}deg) rotateY(${turn}deg) rotateZ(${-2.9 * arc}deg)`;
    // Shade the card as it turns away, and keep true color at rest.
    const facing = Math.abs(Math.cos((turn * Math.PI) / 180));
    card.style.setProperty("--dim", (0.28 * (1 - facing)).toFixed(3));
    // The label turns over with the card, when the card is edge-on.
    const next = Math.round(turns + e) % 2;
    if (next !== side) {
      side = next;
      tags.forEach((tag) =>
        tag.classList.toggle("on", Number(tag.dataset.round) === side),
      );
    }
  };

  const tick = (now: number) => {
    clock += Math.min(now - last, 50) / 1000;
    last = now;
    draw();
    raf = requestAnimationFrame(tick);
  };

  const sync = () => {
    cancelAnimationFrame(raf);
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
    if (shown && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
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
    const box = card.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    lean.toX = Math.min(Math.max(x, 0), 1) - 0.5;
    lean.toY = Math.min(Math.max(y, 0), 1) - 0.5;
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

export const initComparison = (motion: MediaQueryList) => {
  const list = new Intl.ListFormat("en");
  const output = one(".demo output");
  const hint = output.textContent.trim();
  const picks = new Set<number>();
  const compare = one(".compare");
  const setLabel = decodeLabel(one("small", compare));
  many(".first figcaption, .flip [data-round]").forEach(decodeLabel);
  const originalSlot = one(".first", compare);
  const card = one(".flip .card", compare);
  const refreshFlip = initFlip(motion, one(".flip", compare));

  let current = 0;
  many(".keep").forEach((button, i) =>
    button.addEventListener("click", () => {
      const kept = !picks.has(i);
      button.setAttribute("aria-pressed", String(kept));
      button.textContent = kept ? "✓ Kept" : "+ Keep";
      if (kept) picks.add(i);
      else picks.delete(i);
      const names = [...picks].map((index) => posters[index].name);
      output.textContent = picks.size
        ? `You kept ${list.format(names)}.`
        : hint;

      const next = [...picks].at(-1) ?? 0;
      if (next === current) return;
      current = next;
      const { name, request } = posters[current];
      setLabel(`Example comment on ${name}`);
      one("blockquote", compare).textContent = "“" + request + "”";
      const source = one(".choices .p" + current);
      const revised = copyPoster(source, "revisionArc");
      revised.classList.add("revision");
      one(".poster", originalSlot).replaceWith(
        copyPoster(source, "originalArc"),
      );
      one(".revision", card).replaceWith(revised);
      refreshFlip();
    }),
  );
};
