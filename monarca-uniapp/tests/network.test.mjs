import test from 'node:test';
import assert from 'node:assert/strict';
import { networkLabel, networkState, refreshNetworkStatus, setNetworkState } from '../src/network.js';

test('Network status distinguishes Wi-Fi, mobile data and offline states', () => {
  setNetworkState({ type: 'wifi', connected: true });
  assert.equal(networkLabel('en'), 'Wi‑Fi');
  setNetworkState({ type: '4g', connected: true });
  assert.equal(networkLabel('en'), 'Mobile data');
  setNetworkState({ type: 'none', connected: false });
  assert.equal(networkLabel('en'), 'No network');
});

test('Network status refresh reads the operating system connection type', async () => {
  const previous = globalThis.uni;
  globalThis.uni = { getNetworkType: options => options.success({ networkType: 'wifi' }) };
  try {
    await refreshNetworkStatus();
    assert.equal(networkState.type, 'wifi');
    assert.equal(networkState.connected, true);
  } finally {
    if (previous === undefined) delete globalThis.uni;
    else globalThis.uni = previous;
  }
});
