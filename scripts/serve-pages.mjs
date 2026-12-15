// Sirve dist/ bajo /luztoria/, igual que GitHub Pages (usuario.github.io/repo/).
// Uso: npm run build && node scripts/serve-pages.mjs  →  http://localhost:4173/luztoria/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'dist');
const BASE = '/luztoria/';
const PORT = Number(process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/' || url.pathname === '/luztoria') {
    res.writeHead(302, { Location: BASE }).end();
    return;
  }
  if (!url.pathname.startsWith(BASE)) return void res.writeHead(404).end('404');
  let rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
  rel = normalize(rel).replace(/^(\.\.[\\/])+/, '');
  try {
    const body = await readFile(join(ROOT, rel));
    res.writeHead(200, { 'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
  } catch {
    res.writeHead(404).end('404');
  }
}).listen(PORT, () => console.log(`Luztoria en http://localhost:${PORT}${BASE}`));
