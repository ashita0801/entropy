import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { route, safeJoin, SECURITY_HEADERS } from './server.mjs';

test('safeJoin refuses paths that escape the root', () => {
  const root = path.resolve('/srv/realm');
  assert.equal(safeJoin(root, '../secret'), path.join(root, 'secret'));
  if (process.platform === 'win32') assert.equal(safeJoin(root, '..\\..\\secret'), undefined);
  assert.equal(safeJoin(root, 'assets/app.js'), path.join(root, 'assets', 'app.js'));
});

test('routes the threshold, redirects bare realm paths and 404s unknown files', () => {
  assert.match(route('/').file, /(public|dist)[\\/]index\.html$/);
  assert.deepEqual(route('/clockspire'), { redirect: '/clockspire/' });
  assert.deepEqual(route('/gilded-abyss'), { redirect: '/gilded-abyss/' });
  assert.equal(route('/nowhere.js'), undefined);
  assert.equal(route('/clockspire/assets/missing.js'), undefined);
  assert.match(route('/clockspire/some/view').file, /clockspire[\\/]index\.html$/);
});

test('the content security policy allows only this origin', () => {
  const csp = SECURITY_HEADERS['Content-Security-Policy'];
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /connect-src 'self'/);
  assert.doesNotMatch(csp, /https?:/);
});
