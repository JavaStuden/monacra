import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Photo search page chooses one photo, uploads it to the server, and renders matched products', () => {
  const page = fs.readFileSync(path.join(root, 'src', 'pages', 'photo-search', 'index.vue'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'src', 'api.js'), 'utf8');
  const policies = fs.readFileSync(path.join(root, 'src', 'data', 'policies.json'), 'utf8');
  const website = fs.readFileSync(path.join(root, '..', 'monarca-mobile-app', 'www', 'privacy.html'), 'utf8');

  assert.match(page, /uni\.chooseImage/);
  assert.match(page, /api\.photoSearch/);
  assert.match(page, /ProductCard/);
  assert.match(page, /sourceType:\s*\[source\]/);
  assert.match(api, /uni\.uploadFile/);
  assert.match(api, /\/photo-search\?/);
  assert.match(policies, /uploaded temporarily|مؤقتاً/);
  assert.match(website, /uploaded temporarily|مؤقتاً/);
});
