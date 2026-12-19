export const motion = matchMedia("(prefers-reduced-motion: no-preference)");

export const play = (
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
    return el.animate(keys, {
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
export const lift = (el: Element, delay = 0) =>
  play(
    el,
    [
      { translate: "0 16px", opacity: 0.18 },
      { translate: "0 0", opacity: 1 },
    ],
    260,
    delay,
  );
export const typeset = (el: Element, i = 0, duration = 340) =>
  play(
    el,
    [
      {
        clipPath: "inset(-15% 0 98% -10%)",
        transform: "translateY(65%) skewY(5deg)",
      },
      { clipPath: "inset(-15% -10% -25% -10%)", transform: "none" },
    ],
    duration,
    i * 32,
  );
