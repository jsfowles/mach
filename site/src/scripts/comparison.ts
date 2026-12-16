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

export const initComparison = (motion: MediaQueryList) => {
  const list = new Intl.ListFormat("en");
  const output = one(".demo output");
  const hint = output.textContent.trim();
  const picks = new Set<number>();
  const compare = one(".compare");
  const setLabel = decodeLabel(one("small", compare));
  many(".compare figcaption").forEach(decodeLabel);
  const [originalSlot, proof] = many(".compare figure");

  const reveal = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      reveal.disconnect();
      const overlay = one(".revision > .poster", proof);
      if (!overlay) return;
      const wipe = overlay.animate(
        [
          { clipPath: "polygon(-20% 0, 100% 0, 100% 100%, 0 100%)" },
          { clipPath: "polygon(100% 0, 100% 0, 100% 100%, 120% 100%)" },
        ],
        {
          id: "mach",
          duration: 1100,
          easing: "cubic-bezier(.77,0,.175,1)",
          fill: "forwards",
        },
      );
      wipe.finished.then(
        () => overlay.remove(),
        () => overlay.remove(),
      );
    },
    { rootMargin: "0px 0px -100px" },
  );

  const prepare = () => {
    reveal.disconnect();
    proof.querySelector(".revision > .poster")?.remove();
    if (!motion.matches) return;
    const overlay = copyPoster(one(".poster", originalSlot), "proofArc");
    overlay.setAttribute("aria-hidden", "true");
    const revision = one(".revision", proof);
    revision.append(overlay);
    reveal.observe(revision);
  };
  prepare();
  motion.addEventListener("change", prepare);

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
      one(".poster", proof).replaceWith(revised);
      prepare();
    }),
  );
};
