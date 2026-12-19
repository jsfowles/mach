import type Lenis from "lenis";
import { arrival, decodeLabel, many, one } from "./dom";
import { initCarousel } from "./carousel";
import { initComparison } from "./comparison";
import { lift, motion, play, typeset } from "./motion";
import { initReveal } from "./reveal";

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
initComparison();
initReveal();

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
many("h1 span").forEach((el, i) => typeset(el, i));
lift(one(".intro p"), 65);
lift(one(".intro .install"), 90);

many(".intro small, .bar > span").forEach((el) => decodeLabel(el));
many(".system small").forEach((el) => decodeLabel(el, arrival));
document.documentElement.classList.remove("boot");
