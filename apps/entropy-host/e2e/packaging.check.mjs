// Packaging acceptance checks (Final Overriding Directive, section 3). Changes no source file.
//   node apps/entropy-host/e2e/packaging.check.mjs [reportPath]
// Requires the integrated site to be built first (`pnpm build:site`), so apps/entropy-host/dist exists.
//
// 1. Each app builds on its own with plain `vite build` in its folder (output: the app's git-ignored dist/).
// 2. Each app's standalone dev server starts and serves its page and entry module.
// 3. The integrated host (dist/, one origin) serves /, /clockspire, /clockspire/, /gilded-abyss and
//    /gilded-abyss/ with no 404, survives a refresh (a repeated request), and every asset referenced by
//    each page, its CSS and its JavaScript resolves. The locally packaged MediaPipe files resolve too.
//    Unknown files under a realm are 404s, not silently served the app shell.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHost } from '../server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const reportPath = process.argv[2] ?? path.join(repo, 'logs', 'packaging-report.json');
const APPS = [
  { name: 'clockspire', dir: path.join(repo, 'apps', 'clockspire'), devPort: 5183 },
  { name: 'gilded-abyss', dir: path.join(repo, 'apps', 'gilded-abyss'), devPort: 5184 },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
setTimeout(() => {
  check('global timeout', false, 'the checks did not finish within 5 minutes');
  finish();
}, 300_000).unref();

function run(command, args, cwd) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('exit', (code) => resolve({ code, output }));
  });
}

/** Every local URL a built page depends on: its scripts, styles, and the assets those reference. */
function referencedAssets(html, base, readFile) {
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) if (!/^(https?:|data:|#)/.test(m[1])) urls.add(m[1]);
  // Inline styles, such as the entry page's background image.
  for (const m of html.matchAll(/url\(["']?(\/[^"')]+)["']?\)/g)) urls.add(m[1]);
  // Only URLs that start a string literal (after a quote or backtick), so source-path keys such as
  // "../../assets/characters/…" from import.meta.glob are not mistaken for requested files.
  const assetPattern = new RegExp(`(?<=["'\`])${base.replace(/\//g, '\\/')}assets\\/[\\w.\\-]+\\.[a-z0-9]+`, 'g');
  for (const url of [...urls]) {
    if (!/\.(js|css)$/.test(url)) continue;
    const text = readFile(url);
    if (text === undefined) continue;
    for (const m of text.matchAll(assetPattern)) urls.add(m[0]);
    if (url.endsWith('.css')) for (const m of text.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (!/^(data:|https?:|#)/.test(m[1])) urls.add(m[1].startsWith('/') ? m[1] : new URL(m[1], `http://x${url}`).pathname);
    }
  }
  return [...urls];
}

function listFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? listFiles(p) : [p];
  });
}

async function standaloneBuilds() {
  for (const app of APPS) {
    const vite = path.join(app.dir, 'node_modules', 'vite', 'bin', 'vite.js');
    const { code, output } = await run(process.execPath, [vite, 'build', '--emptyOutDir'], app.dir);
    const dist = path.join(app.dir, 'dist');
    const indexFile = path.join(dist, 'index.html');
    check(`${app.name}: standalone "vite build" in apps/${app.name}`, code === 0 && existsSync(indexFile), code === 0 ? 'exit 0' : `exit ${code}: ${output.split('\n').filter((l) => /error/i.test(l)).slice(0, 3).join(' | ')}`);
    if (!existsSync(indexFile)) continue;
    const html = readFileSync(indexFile, 'utf8');
    const read = (url) => {
      const file = path.join(dist, url.replace(/^\//, ''));
      return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    };
    const assets = referencedAssets(html, '/', read);
    const missing = assets.filter((url) => !existsSync(path.join(dist, url.replace(/^\//, ''))));
    check(`${app.name}: standalone build's assets all present`, missing.length === 0, missing.length ? `missing ${missing.join(', ')}` : `${assets.length} referenced files`);
    // The standalone build must not reference the other app as a dependency, but may contain
    // the navigation link that lets the visitor cross to the other realm. Only warn on import-style
    // references, i.e. those inside import() or require() calls, not plain href/src strings.
    const other = APPS.find((a) => a !== app).name;
    const js = assets.filter((u) => u.endsWith('.js')).map(read).join('');
    const importRef = new RegExp(`(?:import|require)\\s*\\([^)]*["'\`]/${other}/`);
    check(`${app.name}: standalone build does not reference /${other}/`, !importRef.test(js) && !html.includes(`/${other}/`));
  }
}

async function devServers() {
  for (const app of APPS) {
    const vite = path.join(app.dir, 'node_modules', 'vite', 'bin', 'vite.js');
    const child = spawn(process.execPath, [vite, '--port', String(app.devPort), '--strictPort', '--host', '127.0.0.1'], { cwd: app.dir, stdio: 'ignore' });
    const base = `http://127.0.0.1:${app.devPort}`;
    try {
      let html;
      for (let i = 0; i < 100 && html === undefined; i += 1) {
        try {
          const response = await fetch(`${base}/`);
          if (response.ok) html = await response.text();
        } catch {
          await sleep(200);
        }
      }
      check(`${app.name}: standalone dev server starts (vite, port ${app.devPort})`, html !== undefined);
      if (html === undefined) continue;
      const entry = /src="(\/src\/main\.tsx)"/.exec(html)?.[1];
      check(`${app.name}: dev page has the app root and its own entry`, html.includes('id="root"') && entry !== undefined, entry ?? 'no /src/main.tsx');
      if (entry) {
        const module = await fetch(`${base}${entry}`);
        const type = module.headers.get('content-type') ?? '';
        check(`${app.name}: dev server compiles the entry module`, module.ok && type.includes('javascript'), `${module.status} ${type}`);
      }
    } finally {
      child.kill();
    }
  }
}

async function integratedHost() {
  const dist = path.join(repo, 'apps', 'entropy-host', 'dist');
  const built = APPS.every((a) => existsSync(path.join(dist, a.name, 'index.html'))) && existsSync(path.join(dist, 'index.html'));
  check('integrated site is built (apps/entropy-host/dist)', built);
  if (!built) return;
  const server = createHost();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const home = await fetch(`${origin}/`);
    const homeHtml = await home.text();
    check('/ loads the entry page', home.status === 200 && homeHtml.includes('/clockspire/') && homeHtml.includes('/gilded-abyss/'), `${home.status}`);
    const homeAssets = referencedAssets(homeHtml, '/', () => undefined).filter((u) => u.startsWith('/') && !/\/(clockspire|gilded-abyss)\/$/.test(u));
    const homeMissing = [];
    for (const url of homeAssets) if ((await fetch(`${origin}${url}`)).status !== 200) homeMissing.push(url);
    check('/ entry page assets resolve', homeMissing.length === 0, homeMissing.join(', ') || `${homeAssets.length} files`);

    for (const app of APPS) {
      const bare = await fetch(`${origin}/${app.name}`, { redirect: 'manual' });
      check(`/${app.name} (no slash) redirects to /${app.name}/`, [301, 308].includes(bare.status) && bare.headers.get('location') === `/${app.name}/`, `${bare.status} -> ${bare.headers.get('location')}`);
      const followed = await fetch(`${origin}/${app.name}`);
      check(`/${app.name} loads directly`, followed.status === 200 && new URL(followed.url).pathname === `/${app.name}/`, `${followed.status} at ${new URL(followed.url).pathname}`);
      const first = await fetch(`${origin}/${app.name}/`);
      const html = await first.text();
      const refresh = await fetch(`${origin}/${app.name}/`, { headers: { 'Cache-Control': 'no-cache' } });
      const refreshed = await refresh.text();
      check(`/${app.name}/ loads and a refresh returns the same page`, first.status === 200 && refresh.status === 200 && html === refreshed && html.includes('id="root"'), `${first.status}, refresh ${refresh.status}`);
      const deep = await fetch(`${origin}/${app.name}/?view=now#chronicle`);
      check(`/${app.name}/ with a query string still loads`, deep.status === 200);
      const fileCache = new Map();
      for (const url of referencedAssets(html, `/${app.name}/`, () => undefined)) {
        const response = await fetch(`${origin}${url}`);
        fileCache.set(url, response.status === 200 && /\.(js|css)$/.test(url) ? await response.text() : response.status);
      }
      const assets = referencedAssets(html, `/${app.name}/`, (url) => (typeof fileCache.get(url) === 'string' ? fileCache.get(url) : undefined));
      const missing = [];
      for (const url of assets) {
        if (!url.startsWith(`/${app.name}/`)) missing.push(`${url} (outside /${app.name}/)`);
        else if ((await fetch(`${origin}${url}`, { method: 'HEAD' })).status !== 200) missing.push(url);
      }
      check(`/${app.name}/ every referenced asset resolves under /${app.name}/`, missing.length === 0, missing.join(', ') || `${assets.length} files`);
      const unknown = await fetch(`${origin}/${app.name}/assets/does-not-exist.js`);
      check(`/${app.name}/ an unknown asset is a 404, not the app shell`, unknown.status === 404, `${unknown.status}`);
    }

    const mediapipe = path.join(dist, 'clockspire', 'mediapipe');
    if (existsSync(mediapipe)) {
      const files = listFiles(mediapipe).map((f) => `/clockspire/mediapipe/${path.relative(mediapipe, f).split(path.sep).join('/')}`);
      const missing = [];
      for (const url of files) if ((await fetch(`${origin}${url}`, { method: 'HEAD' })).status !== 200) missing.push(url);
      check('locally packaged MediaPipe model and runtime resolve', missing.length === 0 && files.some((f) => f.endsWith('hand_landmarker.task')), missing.join(', ') || `${files.length} files`);
    } else {
      check('locally packaged MediaPipe model and runtime resolve', false, 'dist/clockspire/mediapipe missing: run "pnpm prepare:camera" before building');
    }
  } finally {
    server.close();
  }
}

function finish() {
  const failed = results.filter((r) => !r.pass).length;
  writeFileSync(reportPath, JSON.stringify({ at: new Date().toISOString(), passed: results.length - failed, failed, results }, null, 2));
  console.log(`\n${results.length - failed} passed, ${failed} failed. Report: ${path.relative(repo, reportPath)}`);
  process.exit(failed === 0 ? 0 : 1);
}

await standaloneBuilds();
await devServers();
await integratedHost();
finish();
