import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
const source = read('core/meta-events.js');
const swift = read('uni_modules/monarca-facebook-events/utssdk/app-ios/MonarcaMetaEventsNative.swift');

function scenario(initial = 'notDetermined') {
  const store = new Map();
  const calls = [];
  const state = { status: initial, configured: true, consent: false };
  const uni = {
    getStorageSync: key => store.get(key),
    setStorageSync: (key, value) => store.set(key, value),
    removeStorageSync: key => store.delete(key)
  };
  const nativePlugin = {
    isConfigured: () => state.configured,
    trackingStatus: () => state.status,
    requestTracking(callback) {
      calls.push('request');
      state.answer = status => { state.status = status; callback(status); };
    },
    setConsent(value) { state.consent = value; return true; },
    activateApp() { calls.push('activate'); return state.consent; },
    logPurchase(event) { calls.push(JSON.stringify(event)); return true; }
  };
  const code = source.replace(/^import .*$/m, '').replace(/^export /gm, '');
  const api = vm.runInNewContext(code + '\n({ startAutomatically, activateApp, setMetaEventsEnabled, logPurchase, metaEventsEnabled })', { uni, nativePlugin });
  return { ...api, state, store, calls, nativePlugin, uni };
}

test('Basic events start automatically without waiting for ATT or a settings opt-in', () => {
  const a = scenario();
  assert.equal(a.startAutomatically(), true);
  assert.deepEqual(a.calls, ['activate', 'request']);
  assert.equal(a.state.consent, true);
});

test('Settings can stop and resume automatic event sharing', async () => {
  const a = scenario();
  assert.equal(a.startAutomatically(), true);
  assert.equal(await a.setMetaEventsEnabled(false), 'off');
  a.activateApp();
  a.logPurchase('another', 10);
  assert.equal(a.state.consent, false);
  assert.equal(await a.setMetaEventsEnabled(true), 'on');
});

test('ATT denial or restriction keeps IDFA off while basic events remain enabled', () => {
  for (const status of ['authorized', 'denied', 'restricted', 'notDetermined']) {
    const a = scenario(status);
    assert.equal(a.startAutomatically(), true);
    assert.equal(a.metaEventsEnabled(), true);
    assert.equal(a.state.consent, true);
  }
});

test('Purchase events are deduplicated and never interrupt checkout', () => {
  const a = scenario('authorized');
  a.startAutomatically();
  a.logPurchase('test', 36.7, 'AED');
  a.logPurchase('test', 36.7, 'AED');
  assert.deepEqual(a.calls, ['activate', '{"amount":36.7,"currency":"AED"}']);
});

test('Missing configuration prevents automatic initialization', () => {
  const a = scenario();
  a.state.configured = false;
  assert.equal(a.startAutomatically(), false);
  assert.deepEqual(a.calls, []);
});

test('iOS native gate and settings entry survive the uni-app shared App build', () => {
  const metaConfig = JSON.parse(read('uni_modules/monarca-facebook-events/utssdk/app-ios/config.json'));
  assert.deepEqual(metaConfig['dependencies-pods'], [{ name: 'FBSDKCoreKit', version: '18.0.3' }]);
  assert.match(swift, /ATTrackingManager\.requestTrackingAuthorization/);
  assert.match(swift, /guard hasConsent, isConfigured\(\)/);
  assert.match(swift, /hasConsent = enabled && isConfigured\(\)/);
  assert.match(swift, /Settings\.shared\.isAutoLogAppEventsEnabled = allowed[\s\S]*Settings\.shared\.isAdvertiserIDCollectionEnabled = trackingAllowed/);
  assert.match(swift, /initializeSDK\(\)[\s\S]*applyTrackingConsent\(\)/);
  assert.match(swift, /guard initialized, maySend\(\)[\s\S]*logPurchase\(amount:/);
  const page = read('pages/settings/index.vue');
  assert.match(page, /#ifdef APP-PLUS/);
  assert.match(page, /platform === 'ios'/);
  assert.match(read('App.vue'), /startAutomatically\(\)/);
});
