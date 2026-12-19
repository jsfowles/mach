import { DEFAULTS, decoder, type Decoder } from "./decode";

export const one = (s: string, root: ParentNode = document) =>
  root.querySelector<HTMLElement>(s)!;
export const many = (s: string) => [
  ...document.querySelectorAll<HTMLElement>(s),
];

// Pieces come in this far up the window, where the reader is looking. A thumb
// flings faster than a wheel, so smaller screens start sooner.
export const arrival = matchMedia("(max-width: 1000px)").matches
  ? "0px 0px -6%"
  : "0px 0px -18%";

export const decodeLabel = (el: HTMLElement, margin = "0px") => {
  let run: Decoder | undefined;
  document.fonts.ready.then(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        run = decoder(el, { ...DEFAULTS, stagger: 0.65 }, { graze: true });
        run.decode();
      },
      { rootMargin: margin },
    );
    observer.observe(el);
  });

  return (text: string) => {
    if (run) run.decode(text);
    else el.textContent = text;
  };
};
