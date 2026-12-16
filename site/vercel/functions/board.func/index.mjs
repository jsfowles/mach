// Serves a published board at /b/<slug>/. The files live in the Blob store,
// which only offers HTML as a download, so this sends them as pages.
import { Readable } from 'node:stream';
import { safeRel, types } from './shape.mjs';

// The store's address is its id, which the token carries.
const store = () => {
  const id = process.env.BLOB_READ_WRITE_TOKEN?.split('_')[3];
  return id && `https://${id.toLowerCase()}.public.blob.vercel-storage.com`;
};

const send = (res, code, text, headers = {}) => {
  res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', ...headers });
  res.end(text);
};

export default async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  const path = new URL(req.url, 'http://x').searchParams.get('path') ?? '';
  const base = store();
  if (!base) return send(res, 500, 'No board store is connected.');
  if (path !== '' && !path.includes('/')) return send(res, 308, '', { location: `/b/${path}/` });
  const rel = path.endsWith('/') ? `${path}index.html` : path;
  if (!safeRel(rel)) return send(res, 404, 'Not found');

  const file = await fetch(`${base}/b/${rel.split('/').map(encodeURIComponent).join('/')}`, { method: req.method });
  if (!file.ok) return send(res, 404, 'Not found');
  const ext = rel.slice(rel.lastIndexOf('.')).toLowerCase();
  res.writeHead(200, {
    'content-type': rel.endsWith('/api/board') ? types['.json'] : types[ext] ?? 'application/octet-stream',
    // Browsers check back each time. The CDN holds a copy briefly, so an update shows within about a minute.
    'cache-control': 'public, max-age=0, must-revalidate',
    'cdn-cache-control': 'max-age=30',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex, nofollow',
    'referrer-policy': 'same-origin',
  });
  if (req.method === 'HEAD' || !file.body) return res.end();
  Readable.fromWeb(file.body).pipe(res);
};
