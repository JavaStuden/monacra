import { markRaw, reactive } from 'vue';
import { api } from './api.js';
import { normalizeProduct, lineKey, consumePurchasedLines, matchesDepartment, DEPARTMENTS } from './core/commerce.js';
import { refreshNetworkStatus } from './network.js';
import { CATALOG_TTL, CATALOG_WINDOW, getFeedIndex, getProductRows, readPreview } from './core/catalog-data.js';
const STORAGE_KEY = 'monarca-uniapp-v1';
const PRODUCT_VIEWS_KEY = 'monarca-product-views-v1';
function restore() { try { const s = uni.getStorageSync(STORAGE_KEY); return s && typeof s === 'object' ? s : {}; } catch { return {}; } }
const saved = restore();
const defaultCategories = [
  { id: 'clothes', nameAr: 'ملابس', nameEn: 'Clothing', active: true },
  { id: 'shoes', nameAr: 'أحذية', nameEn: 'Shoes', active: true },
  { id: 'bags', nameAr: 'حقائب', nameEn: 'Bags', active: true },
  { id: 'accessories', nameAr: 'إكسسوارات', nameEn: 'Accessories', active: true }
];
export const state = reactive({
  language: saved.language === 'en' ? 'en' : 'ar',
  department: ['men', 'kids'].includes(saved.department) ? saved.department : 'women',
  cart: Array.isArray(saved.cart) ? saved.cart : [], wish: Array.isArray(saved.wish) ? saved.wish : [],
  addresses: Array.isArray(saved.addresses) ? saved.addresses : [], selectedAddressId: saved.selectedAddressId || '',
  orders: Array.isArray(saved.orders) ? saved.orders : [], pending: saved.pending || {},
  returns: Array.isArray(saved.returns) ? saved.returns : [], searchHistory: Array.isArray(saved.searchHistory) ? saved.searchHistory.filter(item => typeof item === 'string' && item.trim()).slice(0, 8) : [], products: [], categories: defaultCategories.map(category => ({ ...category })), loading: false, catalogError: '',
  feedSeed: `${Date.now()}-${Math.random()}`, storageError: '', listings: {}, listingPreviews: {}
});
state.products = readPreview(state.department);
export function persist() {
  try {
    const { language, department, cart, wish, addresses, selectedAddressId, orders, pending, returns, searchHistory } = state;
    uni.setStorageSync(STORAGE_KEY, JSON.parse(JSON.stringify({ language, department, cart, wish, addresses, selectedAddressId, orders, pending, returns, searchHistory })));
    state.storageError = '';
  } catch { state.storageError = 'STORAGE_UNAVAILABLE'; throw new Error('STORAGE_UNAVAILABLE'); }
}
let categoryRequest, categoriesAt = 0;
export function refreshCategories() {
  if (categoryRequest || Date.now() - categoriesAt < CATALOG_TTL) return;
  categoryRequest = api.categories().then(rows => {
    const active = Array.isArray(rows) && rows.filter(row => row && row.active !== false && typeof row.id === 'string');
    if (active?.length) state.categories = active;
    categoriesAt = Date.now();
  }).catch(() => {}).finally(() => { categoryRequest = null; });
}

let revision = 0;
const productRevisions = new Map();
const departmentRequests = new Map();
const departmentUpdated = new Map();

// A delayed browse response must never overwrite a newer detail or checkout read.
export async function loadProductsById(ids, index) {
  const version = ++revision;
  const rows = await getProductRows(ids, index);
  const requested = new Set(ids.map(Number));
  const products = new Map(state.products.map(p => [p.id, p]));
  for (const id of requested) {
    if (productRevisions.get(id) > version) continue;
    products.delete(id);
    productRevisions.set(id, version);
  }
  const fresh = rows.map(row => markRaw(normalizeProduct(row)));
  for (const product of fresh) {
    if (productRevisions.get(product.id) === version) products.set(product.id, product);
  }
  state.products = Array.from(products.values());
  return { rows, fresh };
}

export function listingKey(category = 'all') {
  return category === 'all' ? state.department : `${state.department}:${category}`;
}

let activeListingKey = '';
// Allow the current pair of reads to populate the brief cache, then stop paging.
export function stopListing() {
  activeListingKey = '';
  state.loading = false;
  state.catalogError = '';
}

export function refreshProducts(force = false, category = 'all') {
  const department = state.department;
  const key = listingKey(category);
  activeListingKey = key;
  refreshCategories();
  state.catalogError = '';
  state.loading = departmentRequests.has(key);
  if (state.loading) return departmentRequests.get(key);
  if (!force && Date.now() - (departmentUpdated.get(key) || 0) < CATALOG_TTL) return Promise.resolve();
  state.loading = true;
  const request = getFeedIndex(department, force).then(async index => {
    if (activeListingKey !== key) return;
    const scoped = category !== 'all' && index.rows.length && 'category' in index.rows[0];
    const metadata = new Map(index.rows.filter(row => !scoped || row.category === category).map(row => [row.id, row]));
    const ids = [...metadata.keys()];
    const products = [];
    // Normalize between network reads. Publish once early, then once on completion
    // so each pair of responses doesn't re-sort the entire grid.
    for (let start = 0; start < ids.length; start += CATALOG_WINDOW) {
      const batch = ids.slice(start, start + CATALOG_WINDOW);
      const rows = await getProductRows(batch, index, true);
      if (activeListingKey !== key) return;
      for (const row of rows) {
        if (matchesDepartment(row, department) && (category === 'all' || row.category === category)) {
          products.push(normalizeProduct({ ...metadata.get(row.id), ...row }));
        }
      }
      if (start === 0 && ids.length > CATALOG_WINDOW && !state.listings[key] && products.length) {
        const requested = new Set(batch);
        const known = state.products.filter(product => metadata.has(product.id) && !requested.has(product.id) &&
          matchesDepartment(product, department) && (category === 'all' || product.category === category));
        state.listingPreviews[key] = markRaw([...products, ...known]);
      }
    }
    state.listings[key] = markRaw(products);
    delete state.listingPreviews[key];
    departmentUpdated.set(key, Date.now());
  }).catch(error => {
    if (activeListingKey === key) state.catalogError = error.message;
    throw error;
  }).finally(() => {
    departmentRequests.delete(key);
    state.loading = departmentRequests.has(activeListingKey);
  });
  departmentRequests.set(key, request);
  return request;
}
export function rotateFeedSeed() {
  state.feedSeed = `${Date.now()}-${Math.random()}`;
}
export function recordProductView(productId) {
  const id = Number(productId);
  if (!Number.isSafeInteger(id) || id < 1) return;
  const now = Date.now();
  try {
    const stored = uni.getStorageSync(PRODUCT_VIEWS_KEY);
    const recent = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    const lastView = Number(recent[id]) || 0;
    if (now - lastView < 86400000) return;
    const next = Object.fromEntries(
      Object.entries(recent)
        .filter(([, timestamp]) => now - Number(timestamp) < 30 * 86400000)
        .slice(-499)
    );
    next[id] = now;
    uni.setStorageSync(PRODUCT_VIEWS_KEY, next);
    api.productView(id).catch(() => {});
  } catch {}
}
export { refreshNetworkStatus };
export function addCart(line) {
  const existing = state.cart.find(item => lineKey(item) === lineKey(line));
  if (existing) { existing.qty += line.qty; existing.selected = true; } else state.cart.push({ ...line, selected: true });
  persist();
}
export function toggleWish(id) { state.wish = state.wish.includes(id) ? state.wish.filter(x => x !== id) : [...state.wish, id]; persist(); }
export function addSearchHistory(term) {
  const cleaned = String(term || '').trim().slice(0, 80);
  if (!cleaned) return;
  state.searchHistory = [cleaned, ...state.searchHistory.filter(item => item.toLowerCase() !== cleaned.toLowerCase())].slice(0, 8);
  try { persist(); } catch {}
}
export function clearSearchHistory() {
  state.searchHistory = [];
  try { persist(); } catch {}
}
export function saveOrder(order) {
  const existing = state.orders.find(x => x.id === order.id);
  if (existing) Object.assign(existing, order); else state.orders.unshift(order);
  persist(); return existing || order;
}
export async function syncOrder(id) {
  const [order, status] = await Promise.all([api.order(id), api.status(id)]);
  const pending = state.pending[id];
  if (status.paymentStatus === 'paid' && pending && !pending.consumed) {
    state.cart = consumePurchasedLines(state.cart, pending.cartLines || []); pending.consumed = true;
  }
  return saveOrder({ ...order, ...status, id, status: status.orderStatus || order.status });
}
export function toast(value) { uni.showToast({ title: String(value), icon: 'none', duration: 2600 }); }
export function go(page, query = {}) {
  if (['catalog', 'categories', 'search'].includes(page)) query = { gender: state.department, ...query };
  const suffix = Object.entries(query).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const url = `/pages/${page}/index${suffix ? '?' + suffix : ''}`;
  uni.navigateTo({ url, ...(page === 'search' ? { animationType: 'none' } : {}), fail: () => uni.redirectTo({ url }) });
}
export function root(page) {
  const route = `pages/${page}/index`;
  const url = `/${route}`;
  const stack = getCurrentPages();
  const current = stack[stack.length - 1]?.route;
  if (current === route) {
    uni.pageScrollTo({ scrollTop: 0, duration: 180 });
    return;
  }
  const reset = () => uni.reLaunch({ url });
  if (page === 'home' || page === 'categories') {
    const previous = stack.findIndex(item => item.route === route);
    if (previous >= 0) {
      uni.navigateBack({ delta: stack.length - 1 - previous, animationType: 'none', fail: reset });
      return;
    }
    if (page === 'categories' && current === 'pages/home/index') {
      uni.navigateTo({ url, animationType: 'none', fail: reset });
      return;
    }
  }
  reset();
}
export function setLanguage(language) { state.language = language; persist(); }
export const browseProducts = (category = 'all') => state.listings[listingKey(category)] ??
  state.listingPreviews[listingKey(category)] ?? state.listings[state.department] ??
  state.products.filter(product => matchesDepartment(product, state.department));
export function setDepartment(department) {
  if (!DEPARTMENTS.includes(department) || state.department === department) return;
  state.department = department;
  stopListing();
  // #ifdef H5
  if (typeof window !== 'undefined') {
    const [path, query = ''] = window.location.hash.slice(1).split('?');
    if (['/pages/catalog/index', '/pages/categories/index', '/pages/search/index'].includes(path)) {
      const parameters = new URLSearchParams(query);
      parameters.set('gender', department);
      parameters.delete('sub');
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${path}?${parameters}`);
    }
  }
  // #endif
  persist();
}
export function openExternal(url) {
  // #ifdef APP-PLUS
  plus.runtime.openURL(url, () => toast('Could not open the link'));
  // #endif
  // #ifdef H5
  window.open(url, '_blank', 'noopener,noreferrer');
  // #endif
}
