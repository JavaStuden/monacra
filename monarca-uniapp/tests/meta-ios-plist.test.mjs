import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepareMetaPlist } from '../scripts/meta-ios-plist.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monarca-plist-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'src');
  const output = path.join(dir, 'out');
  const plugin = 'uni_modules/monarca-facebook-events/utssdk/app-ios/info.plist';
  const source = path.join(input, plugin);
  const target = path.join(output, plugin);
  const local = path.join(input, 'Info.plist');
  fs.mkdirSync(path.dirname(source), { recursive: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const xml = '<plist><dict><key>FacebookAppID</key><string>123456</string><key>SKAdNetworkItems</key><array><dict></dict></array></dict></plist>';
  fs.writeFileSync(source, xml);
  fs.copyFileSync(source, target);
  const set = value => fs.writeFileSync(local, `<plist><dict><key>FacebookClientToken</key><string>${value}</string></dict></plist>`);
  set('exampleValue1');
  return { input, output, source, target, set, xml };
}

test('Meta iOS token is updated once in the generated plist only', t => {
  const { input, output, source, target, set, xml } = fixture(t);
  prepareMetaPlist(input, output);
  prepareMetaPlist(input, output);
  set('exampleValue2');
  prepareMetaPlist(input, output);
  const result = fs.readFileSync(target, 'utf8');
  assert.equal(result.match(/FacebookClientToken/g)?.length, 1);
  assert.match(result, /<string>exampleValue2<\/string>/);
  assert.doesNotMatch(result, /exampleValue1/);
  assert.match(result, /<array><dict><\/dict><\/array>/);
  assert.equal(fs.readFileSync(source, 'utf8'), xml);
});

test('Meta iOS build rejects invalid local values and source writes, skips web-only packages', t => {
  const { input, output, source, target, set, xml } = fixture(t);
  assert.throws(() => prepareMetaPlist(input, input), /Refusing/);
  prepareMetaPlist(input, path.join(output, 'hot-update'));
  set('bad');
  assert.throws(() => prepareMetaPlist(input, output), /Expected exactly one/);
  assert.equal(fs.readFileSync(source, 'utf8'), xml);
  assert.equal(fs.readFileSync(target, 'utf8'), xml);
});
