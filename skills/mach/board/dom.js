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

// An app can show the board in a frame. It names the shortcuts it wants to keep,
// such as 'meta+shift+KeyU', and the board passes those back. Others stay here.
let host = null;
if (globalThis.parent && parent !== window) {
  addEventListener('message', (e) => {
    if (e.source === parent && Array.isArray(e.data?.machKeys)) host = { origin: e.origin, keys: new Set(e.data.machKeys) };
  });
}
export const passKey = (e) => {
  const combo = [e.metaKey && 'meta', e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', e.code].filter(Boolean).join('+');
  if (e.repeat || !host?.keys.has(combo)) return;
  e.preventDefault();
  parent.postMessage({ machKey: combo }, host.origin);
};
