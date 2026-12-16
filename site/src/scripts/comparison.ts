import { decodeLabel, many, one } from "./dom";
import { posters } from "./posters";

export const initComparison = () => {
  const list = new Intl.ListFormat("en");
  const output = one(".demo output");
  const hint = output.textContent.trim();
  const picks = new Set<number>();
  const pair = one(".pair");
  const compare = one(".compare");
  const setLabel = decodeLabel(one("small", compare));
  const toggle = one("button", compare);
  const showRevision = (show: boolean) => {
    one(".revision", pair).hidden = !show;
    toggle.setAttribute("aria-expanded", String(show));
    toggle.textContent = show ? "Back to round 1 ←" : "Show round 2 →";
  };
  toggle.addEventListener("click", () =>
    showRevision(one(".revision", pair).hasAttribute("hidden")),
  );
  many(".keep").forEach((button, i) =>
    button.addEventListener("click", () => {
      const kept = !picks.has(i);
      button.setAttribute("aria-pressed", String(kept));
      button.textContent = kept ? "✓ Kept" : "+ Keep";
      if (kept) picks.add(i);
      else picks.delete(i);
      const current = [...picks].at(-1) ?? 0;
      const { name, request } = posters[current];
      setLabel(`${picks.size ? "Your pick" : "Example"} / ${name}`);
      one("p", compare).textContent = "“" + request + "”";
      const original = one(".choices .p" + current).cloneNode(
        true,
      ) as HTMLElement;
      const revised = original.cloneNode(true) as HTMLElement;
      // The two inline SVGs need distinct text paths.
      if (original.querySelector("textPath"))
        [original, revised].forEach((card, i) => {
          one("path[id]", card).id = "compareArc" + i;
          one("textPath", card).setAttribute("href", "#compareArc" + i);
        });
      revised.classList.add("revision");
      pair.replaceChildren(original, revised);
      showRevision(picks.size > 0);
      const names = [...picks].map((index) => posters[index].name);
      output.textContent = picks.size
        ? `You kept ${list.format(names)}. See round 2 for ${name} below ↓`
        : hint;
    }),
  );
};
