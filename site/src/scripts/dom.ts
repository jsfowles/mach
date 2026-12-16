import { DEFAULTS, decoder, type Decoder } from "./decode";

export const one = (s: string, root: ParentNode = document) =>
  root.querySelector<HTMLElement>(s)!;
export const many = (s: string) => [
  ...document.querySelectorAll<HTMLElement>(s),
];

export const decodeLabel = (el: HTMLElement) => {
  let run: Decoder | undefined;
  document.fonts.ready.then(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      run = decoder(el, { ...DEFAULTS, stagger: 0.65 }, { graze: true });
      run.decode();
    });
    observer.observe(el);
  });

  return (text: string) => {
    if (run) run.decode(text);
    else el.textContent = text;
  };
};
