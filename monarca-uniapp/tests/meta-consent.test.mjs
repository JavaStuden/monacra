import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = name => fs.readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');
const source = read('core/meta-events.js');
const swift = read('uni_modules/monarca-facebook-events/utssdk/app-ios/MonarcaMetaEventsNative.swift');

// Run the actual event functions with an isolated uni storage and a controllable ATT bridge.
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
  const api = vm.runInNewContext(code + '\n({ activateApp, setMetaEventsEnabled, logPurchase, metaEventsEnabled })', { uni, nativePlugin });
  return { ...api, state, store, calls, nativePlugin, uni };
}

test('No prompt or event on first launch, legacy opt-in or checkout without consent', () => {
  for (const status of ['notDetermined', 'authorized', 'denied', 'restricted', 'unavailable']) {
    const a = scenario(status);
    a.store.set('monarca_meta_events_consent', true);
    assert.equal(a.activateApp(), false);
    a.logPurchase('test', 20);
    assert.deepEqual(a.calls, []);
  }
});

test('Only an explicit action requests ATT once, then sends authorized events without the order ID', async () => {
  const a = scenario();
  const result = a.setMetaEventsEnabled(true);
  assert.equal(a.setMetaEventsEnabled(true), result);
  a.logPurchase('test', 32);
  assert.deepEqual(a.calls, ['request']);
  a.state.answer('authorized');
  assert.equal(await result, 'on');
  a.logPurchase('test', 36.7, 'AED');
  a.logPurchase('test', 36.7, 'AED');
  assert.deepEqual(a.calls, ['request', 'activate', '{"amount":36.7,"currency":"AED"}']);
  assert.equal(await a.setMetaEventsEnabled(false), 'off');
  a.activateApp();
  a.logPurchase('another', 10);
  assert.equal(a.state.consent, false);
  assert.equal(a.calls.length, 3);
});

test('Denial, restriction and interrupted prompts leave sharing off', async () => {
  for (const status of ['denied', 'restricted', 'notDetermined']) {
    const a = scenario();
    const answer = a.setMetaEventsEnabled(true);
    a.state.answer(status);
    assert.equal(await answer, status);
    if (status !== 'notDetermined') await a.setMetaEventsEnabled(true);
    assert.equal(a.metaEventsEnabled(), false);
    assert.deepEqual(a.calls, ['request']);
  }
});

test('System revocation blocks purchase and foreground events until a fresh app opt-in', async () => {
  const a = scenario('authorized');
  assert.equal(await a.setMetaEventsEnabled(true), 'on');
  a.state.status = 'denied';
  a.logPurchase('test', 20);
  assert.equal(a.state.consent, false);
  a.state.status = 'authorized';
  assert.equal(a.activateApp(), false);
  assert.deepEqual(a.calls, ['activate']);
});

test('Cancellation wins over a late ATT answer and missing config never triggers a request', async () => {
  const a = scenario();
  a.state.configured = false;
  assert.equal(await a.setMetaEventsEnabled(true), 'unavailable');
  assert.deepEqual(a.calls, []);
  a.state.configured = true;
  const answer = a.setMetaEventsEnabled(true);
  await a.setMetaEventsEnabled(false);
  a.state.answer('authorized');
  assert.equal(await answer, 'off');
  assert.deepEqual(a.calls, ['request']);
});

test('Write failures keep sharing off and a failed native purchase can retry', async () => {
  const a = scenario('authorized');
  a.uni.setStorageSync = () => { throw new Error('storage'); };
  assert.equal(await a.setMetaEventsEnabled(true), 'error');
  assert.deepEqual(a.calls, []);
  const b = scenario('authorized');
  await b.setMetaEventsEnabled(true);
  const log = b.nativePlugin.logPurchase;
  b.nativePlugin.logPurchase = () => { throw new Error('bridge'); };
  b.logPurchase('retry', 10);
  b.nativePlugin.logPurchase = log;
  b.logPurchase('retry', 10);
  assert.deepEqual(b.calls, ['activate', '{"amount":10,"currency":"USD"}']);
});

test('iOS native gate and settings entry survive the uni-app shared App build', () => {
  const metaConfig = JSON.parse(read('uni_modules/monarca-facebook-events/utssdk/app-ios/config.json'));
  assert.deepEqual(metaConfig['dependencies-spms'], [{
    name: 'FacebookCore',
    url: 'https://github.com/facebook/facebook-ios-sdk.git',
    kind: 'exactVersion',
    version: '19.0.1'
  }]);
  assert.match(swift, /ATTrackingManager\.requestTrackingAuthorization/);
  assert.match(swift, /UIApplication\.shared\.applicationState == \.active/);
  assert.match(swift, /guard hasConsent, ATTrackingManager\.trackingAuthorizationStatus == \.authorized/);
  assert.match(swift, /hasConsent = enabled && isConfigured\(\) && trackingStatus\(\) == "authorized"[\s\S]*if initialized \{\s*applyTrackingConsent\(\)/);
  assert.match(swift, /Settings\.shared\.isAutoLogAppEventsEnabled = allowed[\s\S]*Settings\.shared\.isAdvertiserIDCollectionEnabled = allowed[\s\S]*Settings\.shared\.isAdvertiserTrackingEnabled = allowed/);
  assert.match(swift, /initializeSDK\(\)[\s\S]*applyTrackingConsent\(\)/);
  assert.match(swift, /guard maySend\(\)[\s\S]*initializeSDK\(/);
  assert.match(swift, /AppEvents\.shared\.activateApp\(\)\s*DispatchQueue\.main\.async\s*\{\s*guard maySend\(\) else \{ return \}\s*AppEvents\.shared\.flush\(\)/);
  assert.match(swift, /guard initialized, maySend\(\)[\s\S]*logPurchase\(amount:/);
  assert.doesNotMatch(swift, /isAutoLogAppEventsEnabled = true|isAdvertiserIDCollectionEnabled = true/);
  const page = read('pages/settings/index.vue');
  assert.match(page, /#ifdef APP-PLUS/);
  assert.match(page, /platform === 'ios'/);
  assert.doesNotMatch(page, /#ifdef APP-IOS/);
});
