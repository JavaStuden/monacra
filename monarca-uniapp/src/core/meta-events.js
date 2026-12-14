import * as nativePlugin from '@/uni_modules/monarca-facebook-events';

// A pre-ATT preference must never opt an existing customer into the new flow.
const consentKey = 'monarca_meta_events_consent_att_v1';
const purchaseKey = 'monarca_meta_purchase_events';
let pending = null;
let generation = 0;
let blocked = false;

export function trackingStatus() {
  try { return nativePlugin.trackingStatus?.() || 'unavailable'; }
  catch { return 'unavailable'; }
}

function disable() {
  blocked = true;
  try { nativePlugin.setConsent(false); } catch { /* Native access can be unavailable. */ }
  try { uni.removeStorageSync(consentKey); return true; } catch { return false; }
}

export function metaEventsEnabled() {
  try {
    if (blocked || typeof uni === 'undefined' || uni.getStorageSync(consentKey) !== true) return false;
    if (trackingStatus() === 'authorized' && metaEventsConfigured()) return true;
    disable();
    return false;
  } catch {
    return false;
  }
}

export function metaEventsConfigured() {
  try {
    return nativePlugin.isConfigured?.() === true;
  } catch {
    return false;
  }
}

function start() {
  try {
    if (metaEventsEnabled() && nativePlugin.setConsent(true) === true && nativePlugin.activateApp() === true) return true;
  } catch { /* Fail closed if the bridge is unavailable. */ }
  disable();
  return false;
}

export function setMetaEventsEnabled(enabled) {
  if (enabled !== true) {
    generation++;
    return Promise.resolve(disable() ? 'off' : 'error');
  }
  if (pending) return pending;
  const request = ++generation;
  pending = (async () => {
    try {
      if (!metaEventsConfigured()) return 'unavailable';
      let status = trackingStatus();
      if (status === 'notDetermined') {
        status = await new Promise(resolve => nativePlugin.requestTracking(resolve));
      }
      if (request !== generation) return 'off';
      if (status !== 'authorized' || trackingStatus() !== 'authorized') {
        disable();
        return status === 'authorized' ? 'error' : status;
      }
      uni.setStorageSync(consentKey, true);
      blocked = false;
      return start() ? 'on' : 'error';
    } catch {
      disable();
      return 'error';
    }
  })().finally(() => { pending = null; });
  return pending;
}

export function activateApp() {
  if (!metaEventsEnabled()) return false;
  return start();
}

export function logPurchase(orderId, amount, currency = 'USD') {
  const value = Number(amount);
  const order = String(orderId || '').trim();
  if (!metaEventsEnabled() || !order || !Number.isFinite(value) || value <= 0 || !['USD', 'AED'].includes(currency)) return;

  try {
    const stored = uni.getStorageSync(purchaseKey);
    const loggedOrders = Array.isArray(stored) ? stored.filter(item => typeof item === 'string') : [];
    if (loggedOrders.includes(order)) return;
    uni.setStorageSync(purchaseKey, [...loggedOrders.slice(-499), order]);

    let accepted = false;
    try { accepted = nativePlugin.logPurchase?.({ amount: value, currency }) === true; }
    finally { if (!accepted) uni.setStorageSync(purchaseKey, loggedOrders); }
  } catch {
    // Analytics must never interrupt order confirmation or payment recovery.
  }
}
