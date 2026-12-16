import type Lenis from "lenis";
import { decodeLabel, many, one } from "./dom";
import { initCarousel } from "./carousel";
import { initComparison } from "./comparison";

const motion = matchMedia("(prefers-reduced-motion: no-preference)");

const play = (
  el: Element,
  keys: Keyframe[],
  duration = 540,
  delay = 0,
  easing = "cubic-bezier(.18,.84,.23,1)",
) => {
  el.getAnimations()
    .filter((a) => a.id === "mach")
    .forEach((a) => a.cancel());
  if (motion.matches)
    el.animate(keys, {
      id: "mach",
      duration,
      delay,
      easing,
      fill: "backwards",
    });
};
motion.addEventListener("change", () =>
  document
    .getAnimations()
    .filter((a) => a.id === "mach")
    .forEach((a) => a.cancel()),
);
const lift = (el: Element, delay = 0) =>
  play(
    el,
    [
      { translate: "0 16px", opacity: 0.18 },
      { translate: "0 0", opacity: 1 },
    ],
    260,
    delay,
  );
const typeset = (el: Element, i = 0) =>
  play(
    el,
    [
      {
        clipPath: "inset(-15% 0 98% -10%)",
        transform: "translateY(65%) skewY(5deg)",
      },
      { clipPath: "inset(-15% -10% -25% -10%)", transform: "none" },
    ],
    340,
    i * 32,
  );
const wheel = matchMedia("(hover: hover) and (pointer: fine)");
let lenis: Lenis | undefined;
const smooth = async () => {
  if (!wheel.matches || !motion.matches) {
    lenis?.destroy();
    lenis = undefined;
    return;
  }
  const { default: Glide } = await import("lenis");
  if (wheel.matches && motion.matches)
    lenis ??= new Glide({
      lerp: 0.14,
      autoRaf: true,
      anchors: { immediate: true },
    });
};
wheel.addEventListener("change", smooth);
motion.addEventListener("change", smooth);
void smooth();

initCarousel(motion);
initComparison(motion);

many(".install").forEach((button) => {
  button.addEventListener("click", async () => {
    play(
      one("svg", button),
      [{ translate: "0 0" }, { translate: "0 -6px" }, { translate: "0 0" }],
      320,
    );
    const code = one("code", button);
    const status = one("output", button);
    try {
      await navigator.clipboard.writeText(code.textContent);
      status.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
      status.textContent = "Selected · Copy with ⌘C or Ctrl+C";
    }
    setTimeout(() => (status.textContent = ""), 2600);
  });
});

many("nav a").forEach((a, i) => lift(a, i * 20));
many("h1 span").forEach(typeset);
lift(one(".intro p"), 65);
lift(one(".intro .install"), 90);

many(".intro small, .end small, .bar > span").forEach(decodeLabel);
