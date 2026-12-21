// Small helpers every page of the board shares.
import { pageUrl } from './shape.mjs';

export const el = (tag, attrs = {}, kids = []) => {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'text') node.textContent = val;
    else node.setAttribute(key, val === true ? '' : val);
  }
  node.append(...kids);
  return node;
};

// A board's page sits at /b/<id>/ on the shared server. A host that serves the
// page at /b/<id> sets a base element to keep its files under /b/<id>/.
export const here = new URL('.', document.baseURI).pathname;

export const url = (src, base = here) => pageUrl(src, base);

// An app can show the board in a frame, with its own list of boards. It names the
// shortcuts it wants to keep, such as 'meta+shift+KeyU', and the board passes those
// back. Others stay here. It can also give its accent, picked for a dark background.
let host = null;
if (globalThis.parent && parent !== window) {
  addEventListener('message', (e) => {
    const { machKeys, machAccent } = e.data ?? {};
    if (e.source !== parent || !Array.isArray(machKeys)) return;
    host = { origin: e.origin, keys: new Set(machKeys) };
    const root = document.documentElement;
    const colored = /^#[0-9a-f]{6}$/i.test(machAccent);
    root.dataset.framed = colored ? 'colored' : '';
    if (colored) root.style.setProperty('--accent', `light-dark(oklch(from ${machAccent} min(l, 0.5) c h), ${machAccent})`);
    else root.style.removeProperty('--accent');
  });
  parent.postMessage({ machReady: true }, '*');
}
export const passKey = (e) => {
  const combo = [e.metaKey && 'meta', e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', e.code].filter(Boolean).join('+');
  if (e.repeat || !host?.keys.has(combo)) return;
  e.preventDefault();
  parent.postMessage({ machKey: combo }, host.origin);
};
