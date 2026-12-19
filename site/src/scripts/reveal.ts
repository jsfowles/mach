import { arrival, many, one } from "./dom";
import { motion, play, typeset } from "./motion";

type Box = { x: number; y: number; w: number; h: number; name?: string };

// The frames inside the board picture, in the picture's own pixels.
const boardFrames: Box[] = [
  { x: 0, y: 0, w: 2200, h: 123 },
  { x: 0, y: 200, w: 470, h: 716, name: "Round 1" },
  { x: 218, y: 365, w: 232, h: 498 },
  { x: 498, y: 200, w: 1140, h: 716, name: "Round 2" },
  { x: 519, y: 365, w: 848, h: 531 },
  { x: 1386, y: 365, w: 232, h: 498 },
  { x: 1641, y: 168, w: 527, h: 600, name: "Comment" },
];

const travel = "cubic-bezier(.5,0,.2,1)";
const trace = 520;
const step = 70;

const rise = (el: Element, delay: number) =>
  play(
    el,
    [
      { translate: "0 28px", opacity: 0 },
      { translate: "0 0", opacity: 1 },
    ],
    700,
    delay,
  );

const part = (name: string, parent: HTMLElement) => {
  const el = document.createElement("i");
  el.className = name;
  parent.append(el);
  return el;
};

// Four edges run out from the top left corner and meet at the bottom right.
const drawBox = (box: Box, parent: HTMLElement, delay: number) => {
  const draft = document.createElement("div");
  draft.className = "draft";
  draft.setAttribute("aria-hidden", "true");
  Object.assign(draft.style, {
    left: `${box.x}px`,
    top: `${box.y}px`,
    width: `${box.w}px`,
    height: `${box.h}px`,
  });
  const half = trace / 2;
  for (const [name, axis, wait] of [
    ["top", "scaleX", 0],
    ["left", "scaleY", 0],
    ["right", "scaleY", half],
    ["bottom", "scaleX", half],
  ] as const)
    play(
      part(name, draft),
      [{ transform: `${axis}(0)` }, { transform: "none" }],
      half,
      delay + wait,
      travel,
    );
  if (box.name) {
    const tag = document.createElement("span");
    tag.textContent = box.name;
    draft.append(tag);
    play(tag, [{ opacity: 0 }, { opacity: 1 }], 160, delay + 80);
  }
  parent.append(draft);
  return draft;
};

const addHandles = (draft: HTMLElement) =>
  [
    ["0", "0", 0],
    ["100%", "0", trace / 2],
    ["0", "100%", trace / 2],
    ["100%", "100%", trace],
  ].forEach(([left, top, delay]) => {
    const handle = part("handle", draft);
    Object.assign(handle.style, { left, top });
    play(handle, [{ opacity: 0 }, { opacity: 1 }], 80, Number(delay));
  });

const countUp = (tag: HTMLElement, { name, w, h }: Box) => {
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / trace));
    tag.textContent = `${name} · ${Math.round(w * t)}×${Math.round(h * t)}`;
    if (t < 1) requestAnimationFrame(tick);
  };
  tick(start);
};

// Where an element sits in its section, whatever transform it carries.
const boxIn = (section: HTMLElement, el: HTMLElement): Box => {
  const home = section.getBoundingClientRect();
  const at = el.getBoundingClientRect();
  return {
    x: at.left - home.left - section.clientLeft,
    y: at.top - home.top - section.clientTop,
    w: at.width,
    h: at.height,
  };
};

type Drawing = { name: string; frame?: string; inner?: string };

const draw = async (el: HTMLElement, { name, frame, inner }: Drawing) => {
  const section = el.closest("section")!;
  const box = {
    ...boxIn(section, frame ? one(frame, el) : el),
    name,
  };
  const draft = drawBox(box, section, 0);
  addHandles(draft);
  countUp(one("span", draft), box);

  let boxes = 0;
  if (el instanceof HTMLImageElement) {
    // A phone shows part of the picture, so the frames shift and clip with it.
    const scale = Math.max(box.w / 2200, box.h / 1000);
    const at = getComputedStyle(el).objectPosition;
    const shift = at.includes("px") ? -parseFloat(at) : 0;
    for (const f of boardFrames) {
      const x = Math.max(0, f.x * scale - shift);
      const w = Math.min((f.x + f.w) * scale - shift, box.w) - x;
      if (w < 24) continue;
      boxes += 1;
      const at = { ...f, x, w, y: f.y * scale, h: f.h * scale };
      drawBox(at, draft, boxes * step);
    }
    await el.decode().catch(() => {});
  }

  const ink = trace * 0.75 + boxes * step;
  el.removeAttribute("data-wait");
  play(el, [{ opacity: 0 }, { opacity: 1 }], 420, ink, "ease-out");
  if (inner)
    el.querySelectorAll(inner).forEach((row, i) =>
      rise(row, ink + 120 + i * 40),
    );
  draft.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 360,
    delay: ink + 240,
    fill: "both",
  }).onfinish = () => draft.remove();
};

// Wraps each word, to move a heading by word and find a paragraph's lines.
// Links and code keep their own element and count as one word.
const splitWords = (el: HTMLElement) =>
  [...el.childNodes].flatMap((node) => {
    if (node instanceof HTMLElement) return [node];
    if (!(node instanceof Text)) return [];
    const words: HTMLElement[] = [];
    const parts = node.data.split(/(\s+)/).map((text) => {
      if (!text.trim()) return text ? " " : "";
      const word = document.createElement("span");
      word.textContent = text;
      words.push(word);
      return word;
    });
    node.replaceWith(...parts);
    return words;
  });

const typeHeading = (el: HTMLElement) =>
  splitWords(el).forEach((word, i) => {
    word.style.display = "inline-block";
    typeset(word, i, 560);
  });

// A paragraph rises a line at a time, then goes back to plain text, so it
// still wraps when the window changes.
const riseLines = (el: HTMLElement, delay: number) => {
  const plain = [...el.childNodes].map((node) => node.cloneNode(true));
  const words = splitWords(el);
  const tops = new Map<Node, number>(words.map((w) => [w, w.offsetTop]));
  const lines: HTMLElement[] = [];
  let top = -Infinity;
  for (const node of [...el.childNodes]) {
    const at = tops.get(node);
    // Code sits a little off its line, so only a real drop starts a new one.
    if (at !== undefined && at - top > 10) {
      const line = document.createElement("span");
      line.style.cssText = "display:block;white-space:nowrap";
      lines.push(line);
      top = at;
    }
    lines.at(-1)?.append(node);
  }
  el.replaceChildren(...lines);
  const gap = Math.min(80, 420 / lines.length);
  const last = lines
    .map((line, i) =>
      play(
        line,
        [
          { opacity: 0, transform: "translateY(1.1em)" },
          { opacity: 1, transform: "none" },
        ],
        640,
        delay + i * gap,
      ),
    )
    .at(-1);
  const restore = () => el.replaceChildren(...plain);
  if (last) last.finished.then(restore, restore);
  else restore();
};

type Reveal = (el: HTMLElement, delay: number) => void;

const drawn =
  (drawing: Drawing): Reveal =>
  (el) =>
    void draw(el, drawing);

const reveals: [string, Reveal][] = [
  ["main h2", typeHeading],
  [
    ".requirements, section:not(.hero) p:not(.counts p), .demo figcaption, .request blockquote, .end blockquote",
    (el, delay) => riseLines(el, 120 + delay),
  ],
  [
    ".arrows, .request small, .system small, .first figcaption, .groups h3, .groups li, .pitch > a, .end .install, .end a, footer > *",
    rise,
  ],
  [".stack", drawn({ name: "Poster", frame: '[data-place="0"]' })],
  [".demo img", drawn({ name: "Board" })],
  [".first .poster", drawn({ name: "Poster" })],
  [".flip", drawn({ name: "Poster", frame: ".card" })],
  [
    "#system .sheet",
    drawn({ name: "System", inner: ".chips span, .ladder span, .counts p" }),
  ],
  ["#handoff .sheet", drawn({ name: "Handoff", inner: ".file li" })],
];

const pictures = ".stack, .demo img, .poster, .flip, .sheet";

// Each piece waits unseen until it scrolls into view, then plays once.
export const initReveal = () => {
  if (!motion.matches) return;
  const waiting = new Map<Element, Reveal>();
  const show: IntersectionObserverCallback = (entries, observer) => {
    let order = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      const el = target as HTMLElement;
      // A picture stays hidden until its drawing is ready to ink.
      if (!el.matches(pictures)) el.removeAttribute("data-wait");
      waiting.get(el)!(el, Math.min(order++, 8) * 40);
    }
  };
  const inView = new IntersectionObserver(show, { rootMargin: arrival });
  // The first and last of the page can't count on a scroll, so they play at
  // the edge.
  const atEnd = new IntersectionObserver(show);
  for (const [selector, reveal] of reveals)
    many(selector).forEach((el) => {
      el.dataset.wait = "";
      waiting.set(el, reveal);
      (el.closest(".hero, .end, footer") ? atEnd : inView).observe(el);
    });
};
