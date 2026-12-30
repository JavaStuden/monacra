import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { updateDecision } from '../src/core/app-update.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ios = 'https://apps.apple.com/app/id000';

test('Store update prompt: force below the minimum, suggest below the latest, otherwise nothing', () => {
  const config = { 'app.ios.minVersionCode': '47010', 'app.ios.latestVersionCode': '47020', 'app.ios.storeUrl': ios };
  assert.deepEqual(updateDecision(config, 'ios', 47000), { action: 'force', url: ios });
  assert.deepEqual(updateDecision(config, 'ios', 47010), { action: 'suggest', url: ios });
  assert.deepEqual(updateDecision(config, 'ios', 47020), { action: 'none' });
  assert.deepEqual(updateDecision(config, 'android', 1), { action: 'none' });
});

test('Store update prompt never blocks on missing or bad config', () => {
  assert.equal(updateDecision(null, 'ios', 1).action, 'none');
  assert.equal(updateDecision({ 'app.ios.minVersionCode': '99999' }, 'ios', 1).action, 'none');
  assert.equal(updateDecision({ 'app.ios.minVersionCode': 'abc', 'app.ios.storeUrl': ios }, 'ios', 1).action, 'none');
  assert.equal(updateDecision({ 'app.ios.minVersionCode': '99999', 'app.ios.storeUrl': 'javascript:alert(1)' }, 'ios', 1).action, 'none');
  assert.equal(updateDecision({ 'app.ios.minVersionCode': '99999', 'app.ios.storeUrl': ios }, 'ios', 0).action, 'none');
});

test('App checks for a store update whenever it comes to the foreground', () => {
  const app = fs.readFileSync(path.join(root, 'src', 'App.vue'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'src', 'api.js'), 'utf8');
  assert.match(app, /onShow\(.*checkForAppUpdate\(api\.config, state\.language\)/);
  assert.match(api, /config: \(\) => request\('\/config'\)/);
});
