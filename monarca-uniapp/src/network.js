import { reactive } from 'vue';

export const networkState = reactive({ type: 'unknown', connected: true, error: '', checkedAt: 0 });
export function setNetworkState(patch) { Object.assign(networkState, patch, { checkedAt: Date.now() }); }
export function networkLabel(language = 'ar') {
  const type = networkState.type;
  if (!networkState.connected || type === 'none') return language === 'en' ? 'No network' : 'لا يوجد اتصال';
  if (type === 'wifi') return language === 'en' ? 'Wi‑Fi' : 'واي فاي';
  if (['cellular', '5g', '4g', '3g', '2g'].includes(type)) return language === 'en' ? 'Mobile data' : 'بيانات الهاتف';
  return language === 'en' ? 'Network' : 'الشبكة';
}
export function refreshNetworkStatus() {
  return new Promise(resolve => {
    if (typeof uni === 'undefined' || typeof uni.getNetworkType !== 'function') return resolve(networkState);
    uni.getNetworkType({
      success: result => { setNetworkState({ type: result.networkType || 'unknown', connected: result.networkType !== 'none', error: '' }); resolve(networkState); },
      fail: () => resolve(networkState)
    });
  });
}
