// Last step of `pnpm --filter @entropy/host build`: completes apps/entropy-host/dist/ as ONE
// deployable static site:
//   dist/index.html          the realm selection page (from public/)
//   dist/_headers            security headers for static hosts that read this file (Netlify, Cloudflare Pages)
//   dist/clockspire/         built from apps/clockspire (source stays in that folder)
//   dist/gilded-abyss/       built from apps/gilded-abyss (source stays in that folder)
// Both realms then share one origin, so they share one IndexedDB world. Every page also carries
// its own Content-Security-Policy <meta>, for hosts that cannot send headers.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SECURITY_HEADERS } from './server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, 'dist');
for (const realm of ['clockspire', 'gilded-abyss']) {
  if (!existsSync(path.join(dist, realm, 'index.html'))) throw new Error(`dist/${realm}/index.html is missing; the realm build failed.`);
}
for (const entry of readdirSync(path.join(here, 'public'))) cpSync(path.join(here, 'public', entry), path.join(dist, entry), { recursive: true });
const headers = Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`).join('\n');
writeFileSync(path.join(dist, '_headers'), `/*\n${headers}\n`);
// The target is the realm folder, not ".../index.html": Cloudflare turned a rewrite to index.html into
// a 307 to the folder, which lost the place and opened the realm's first page.
// Hosts without this server's fallback (Cloudflare) return 404 for a reload on a place such as
// /clockspire/focus, because the place is a History API path, not a file. Serve the realm page for
// exactly those paths (status 200 rewrite). Listed one by one, never as a /clockspire/* splat, because
// Cloudflare applies redirects even when a real file matches, and a splat would hide the assets.
const places = {
  clockspire: ['archive', 'drifters', 'focus', 'observatory', 'final-chamber'],
  'gilded-abyss': ['ledger', 'contracts', 'observatory'],
};
const redirects = Object.entries(places)
  .flatMap(([realm, segments]) => segments.flatMap((segment) => [`/${realm}/${segment} /${realm}/ 200`, `/${realm}/${segment}/ /${realm}/ 200`]))
  .join('\n');
writeFileSync(path.join(dist, '_redirects'), `${redirects}\n`);
// Second safety net, for hosts that ignore _redirects: a real copy of the realm page at each place. The
// page's script and style links are absolute (/clockspire/assets/...), so the copy works at any depth.
for (const [realm, segments] of Object.entries(places)) {
  for (const segment of segments) {
    mkdirSync(path.join(dist, realm, segment), { recursive: true });
    cpSync(path.join(dist, realm, 'index.html'), path.join(dist, realm, segment, 'index.html'));
  }
}
console.log('Site ready in apps/entropy-host/dist: /, /clockspire/, /gilded-abyss/');
