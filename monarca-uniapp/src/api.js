import { ORIGIN, validOrderId } from './core/commerce.js';
import { setNetworkState } from './network.js';
let base = `${ORIGIN}/api/v1`;
// #ifdef H5
if (import.meta.env?.DEV) base = '/api/v1';
// #endif
export function request(path, method = 'GET', data) {
  return new Promise((resolve, reject) => uni.request({
    url: base + path, method, data, timeout: 20000,
    header: { 'Content-Type': 'application/json' },
    success: response => {
      const json = response.data;
      setNetworkState({ connected: true, error: '' });
      if (response.statusCode >= 200 && response.statusCode < 300 && json?.code === 200) resolve(json.data);
      else reject(Object.assign(new Error(json?.message || `HTTP ${response.statusCode}`), { status: response.statusCode }));
    },
    fail: error => { setNetworkState({ connected: false, error: String(error?.errMsg || 'NETWORK_UNAVAILABLE') }); reject(new Error('NETWORK_UNAVAILABLE')); }
  }));
}
export function upload(path, filePath, name = 'image', formData = {}) {
  return new Promise((resolve, reject) => uni.uploadFile({
    url: base + path,
    filePath,
    name,
    formData,
    timeout: 30000,
    success: response => {
      let json;
      try { json = typeof response.data === 'string' ? JSON.parse(response.data) : response.data; } catch { json = null; }
      setNetworkState({ connected: true, error: '' });
      if (response.statusCode >= 200 && response.statusCode < 300 && json?.code === 200) resolve(json.data);
      else reject(Object.assign(new Error(json?.message || `HTTP ${response.statusCode}`), { status: response.statusCode }));
    },
    fail: error => {
      setNetworkState({ connected: false, error: String(error?.errMsg || 'NETWORK_UNAVAILABLE') });
      reject(new Error('NETWORK_UNAVAILABLE'));
    }
  }));
}
const orderPath = id => { if (!validOrderId(id)) throw new Error('Invalid order number'); return encodeURIComponent(id); };
export const api = {
  products: gender => request(gender ? `/products?gender=${gender}` : '/products'),
  feedIndex: gender => request(`/catalog/index?gender=${gender}`),
  catalogItems: (ids, brief) => request(`/catalog/items?ids=${ids.join(',')}${brief ? '&brief=true' : ''}`),
  product: id => request(`/products/${id}`),
  productView: id => request(`/products/${encodeURIComponent(id)}/view`, 'POST'),
  categories: () => request('/categories'),
  config: () => request('/config'),
  registerPush: body => request('/push/register', 'POST', body),
  photoSearch: (filePath, gender, limit = 8) => upload(`/photo-search?gender=${encodeURIComponent(gender)}&limit=${limit}`, filePath),
  quote: (items, couponCode) => request('/checkout/quote', 'POST', { items, couponCode }),
  checkout: payload => request('/payments/stripe/checkout-session', 'POST', payload),
  retry: (id, currency) => request(`/payments/stripe/orders/${orderPath(id)}/checkout-session?chargeCurrency=${currency}`, 'POST'),
  order: id => request(`/orders/${orderPath(id)}`),
  status: id => request(`/payments/stripe/orders/${orderPath(id)}/status`),
  returnRequest: values => request('/returns?' + Object.entries(values).map(([k, v]) => `${k}=${encodeURIComponent(v ?? '')}`).join('&'), 'POST')
};
