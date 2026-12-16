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
