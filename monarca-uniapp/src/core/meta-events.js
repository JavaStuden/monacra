import * as nativePlugin from '@/uni_modules/monarca-facebook-events';

// Sharing is enabled by default. The Settings switch records an explicit opt-out.
const disabledKey = 'monarca_meta_events_disabled_v1';
const attPromptKey = 'monarca_meta_att_prompt_requested_v1';
const purchaseKey = 'monarca_meta_purchase_events';
let promptPending = null;
let blocked = false;

export function trackingStatus() {
  try { return nativePlugin.trackingStatus?.() || 'unavailable'; }
  catch { return 'unavailable'; }
}

function isDisabled() {
  try { return uni.getStorageSync(disabledKey) === true; } catch { return false; }
}

function disable() {
  blocked = true;
  try { nativePlugin.setConsent(false); } catch { /* Native access can be unavailable. */ }
  try { uni.setStorageSync(disabledKey, true); return true; } catch { return false; }
}

export function metaEventsEnabled() {
  try {
    return !blocked && typeof uni !== 'undefined' && !isDisabled() && metaEventsConfigured();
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
  return false;
}

export function setMetaEventsEnabled(enabled) {
  if (enabled !== true) {
    return Promise.resolve(disable() ? 'off' : 'error');
  }
  try {
    uni.removeStorageSync(disabledKey);
    blocked = false;
    return Promise.resolve(start() ? 'on' : 'error');
  } catch { return Promise.resolve('error'); }
}

export function activateApp() {
  return start();
}

export function startAutomatically() {
  if (!metaEventsEnabled()) return false;
  const started = start();
  if (trackingStatus() === 'notDetermined' && !promptPending) {
    let alreadyRequested = false;
    try { alreadyRequested = uni.getStorageSync(attPromptKey) === true; } catch { /* Continue without local persistence. */ }
    if (!alreadyRequested) {
      try { uni.setStorageSync(attPromptKey, true); } catch { /* The OS still limits this prompt to once. */ }
      promptPending = new Promise(resolve => nativePlugin.requestTracking(resolve))
        .finally(() => { promptPending = null; });
    }
  }
  return started;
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
