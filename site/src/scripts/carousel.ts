import { decodeLabel, many, one } from "./dom";
import { posters } from "./posters";

export const initCarousel = (motion: MediaQueryList) => {
  // jsfowles Lab shuffle. The third print crosses behind the deck at 1.5 steps.
  const setLabel = decodeLabel(one(".current"));
  const deck = many(".stack .poster");
  const count = deck.length;
  let pos = 0;
  let target = 0;
  let glide = 0;
  let pitch = 0;
  let swing = 0;
  const paint = () => {
    deck.forEach((card, i) => {
      const d = i - pos - count * Math.round((i - pos) / count);
      const a = Math.abs(d);
      const depth = a <= 1 ? a : 1 + (a - 1) * 2;
      const x =
        Math.sign(d) *
        (a <= 1
          ? pitch * a + swing * Math.sin(Math.PI * a)
          : pitch * (2 - depth));
      const turn = motion.matches ? -Math.sign(d) * Math.min(a, 1) * 14 : 0;
      card.style.transform = `translateX(${x}px) rotateY(${turn}deg) scale(${1 - depth * 0.14})`;
      card.style.zIndex = a < 0.5 ? "2" : a <= 1 ? "1" : "0";
      card.style.opacity = a <= 1 ? "" : String(2 - depth);
    });
  };
  const rail = one(".stack");
  const measure = () => {
    const w = deck[0].offsetWidth;
    pitch = Math.max(24, ((rail.clientWidth - w) / 2) * 0.86 + w * 0.07);
    swing = w * 0.29;
    paint();
  };
  new ResizeObserver(measure).observe(rail);
  const settle = () => {
    cancelAnimationFrame(glide);
    glide = 0;
    delete rail.dataset.moving;
    pos = target;
    paint();
  };
  motion.addEventListener("change", settle);
  const shuffle = (step: number) => {
    target += step;
    // Drop only complete laps so repeated clicks never reverse direction.
    if (Math.abs(target - pos) >= count)
      target -= Math.sign(target - pos) * count;
    const index = ((target % count) + count) % count;
    deck.forEach(
      (card, i) => (card.dataset.place = String((i - index + count) % count)),
    );
    setLabel(posters[index].label);
    if (!motion.matches) return settle();
    if (glide) return;
    rail.dataset.moving = "";
    let last = performance.now();
    let velocity = 0;
    const tick = (now: number) => {
      const dt = Math.min(32, Math.max(0, now - last)) / 1000;
      last = now;
      const remaining = target - pos;
      const distance = Math.abs(remaining);
      // Keep the 100 ms launch. Ease the final third to zero with a cubic landing.
      const acceleration = 3.5 / 0.1;
      const limit = Math.min(5, 3.5 + 2 * Math.max(0, distance - 1));
      const projected = Math.max(0, distance - Math.abs(velocity) * dt);
      const brake = 3.5 * (projected / 0.35) ** (2 / 3);
      const goal = Math.sign(remaining) * Math.min(limit, brake);
      const change = acceleration * dt;
      const next =
        velocity + Math.max(-change, Math.min(change, goal - velocity));
      const travel = ((velocity + next) * dt) / 2;
      if (
        distance < 0.0001 ||
        (travel * remaining > 0 && Math.abs(travel) >= distance)
      )
        return settle();
      pos += travel;
      velocity = next;
      paint();
      glide = requestAnimationFrame(tick);
    };
    glide = requestAnimationFrame(tick);
  };
  many("[data-step]").forEach(
    (b) => (b.onclick = () => shuffle(Number(b.dataset.step))),
  );
};
