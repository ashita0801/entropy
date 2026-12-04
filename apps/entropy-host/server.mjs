// Integrated ENTROPY host. Serves the realm selection page at "/" and the two built apps at
// "/clockspire/" and "/gilded-abyss/" from one origin, so both read the same IndexedDB world.
// Node built-ins only. Binds to 127.0.0.1 (local use only). Every asset is local; the
// Content-Security-Policy refuses any other origin, so nothing can be fetched from the network.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const REALMS = {
  clockspire: path.join(here, 'dist', 'clockspire'),
  'gilded-abyss': path.join(here, 'dist', 'gilded-abyss'),
};
const PUBLIC_DIR = path.join(here, 'public');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.txt': 'text/plain; charset=utf-8',
};

export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/** Resolves `relative` inside `root`, or undefined if it escapes `root`. */
export function safeJoin(root, relative) {
  const resolved = path.resolve(root, '.' + path.posix.normalize('/' + relative));
  return resolved === root || resolved.startsWith(root + path.sep) ? resolved : undefined;
}

function isFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Maps a URL path to a file to serve, a redirect, or nothing. */
export function route(urlPath) {
  // Serve the built site's copy when present, so local testing matches the deployed dist/ exactly.
  if (urlPath === '/' || urlPath === '/index.html') {
    const built = path.join(here, 'dist', 'index.html');
    return { file: isFile(built) ? built : path.join(PUBLIC_DIR, 'index.html') };
  }
  const [, realm, ...rest] = urlPath.split('/');
  const root = REALMS[realm];
  if (!root) {
    const file = safeJoin(PUBLIC_DIR, urlPath);
    return file && isFile(file) ? { file } : undefined;
  }
  if (rest.length === 0) return { redirect: `/${realm}/` };
  const relative = rest.join('/');
  const file = safeJoin(root, relative);
  if (file && isFile(file)) return { file };
  // Client-side routes fall back to the app shell; missing assets (with an extension) are 404s.
  if (path.extname(relative) === '') return { file: path.join(root, 'index.html') };
  return undefined;
}

export function createHost() {
  return createServer((request, response) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.setHeader(name, value);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end('Bad request');
      return;
    }
    const target = route(urlPath);
    if (!target) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    if (target.redirect) {
      response.writeHead(308, { Location: target.redirect }).end();
      return;
    }
    if (!isFile(target.file)) {
      response
        .writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end('This realm has not been built yet. Run "pnpm --filter @entropy/host build" first.');
      return;
    }
    const extension = path.extname(target.file).toLowerCase();
    const hashedAsset = /[\\/]assets[\\/]/.test(target.file) && extension !== '.html';
    response.writeHead(200, {
      'Content-Type': TYPES[extension] ?? 'application/octet-stream',
      'Cache-Control': hashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(target.file).pipe(response);
  });
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const port = Number(process.env.PORT ?? 4173);
  createHost().listen(port, '127.0.0.1', () => {
    // Use this exact address: "localhost" and "127.0.0.1" are different origins with separate storage.
    console.log(`ENTROPY integrated host: http://127.0.0.1:${port}/`);
  });
}
