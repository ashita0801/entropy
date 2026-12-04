// Last step of `pnpm --filter @entropy/host build`: completes apps/entropy-host/dist/ as ONE
// deployable static site:
//   dist/index.html          the realm selection page (from public/)
//   dist/_headers            security headers for static hosts that read this file (Netlify, Cloudflare Pages)
//   dist/clockspire/         built from apps/clockspire (source stays in that folder)
//   dist/gilded-abyss/       built from apps/gilded-abyss (source stays in that folder)
// Both realms then share one origin, so they share one IndexedDB world. Every page also carries
// its own Content-Security-Policy <meta>, for hosts that cannot send headers.
import { cpSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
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
console.log('Site ready in apps/entropy-host/dist: /, /clockspire/, /gilded-abyss/');
