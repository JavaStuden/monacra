import { safeColorOptions } from './product-options.js';
export const ORIGIN = 'https://itsmonarca.com';
export const USD_AED_RATE = 3.67;
export const USD_IQD_REFERENCE_RATE = 1520;
export const csv = value => Array.isArray(value) ? value : String(value || '').split(',').map(x => x.trim()).filter(Boolean);
export const sizeName = (size, english) => english && size === 'مقاس موحّد' ? 'One size' : size;
export const lineKey = line => JSON.stringify([Number(line.productId), line.color || '', line.size || '']);
export const toMinor = value => Math.round((Number(value) + Number.EPSILON) * 100);
export const aedAmount = usd => Math.round(toMinor(usd) * 367 / 100) / 100;
export const iqdReferenceAmount = usd => Math.round((Number(usd) || 0) * USD_IQD_REFERENCE_RATE);
export const validOrderId = id => /^M-ORD-[A-Z0-9-]{4,64}$/.test(String(id));
export const DEPARTMENTS = ['women', 'men', 'kids'];
export const KIDS_GROUPS = ['girls', 'boys', 'baby'];
export function matchesDepartment(product, department) {
  const gender = product?.gender ?? 'women';
  if (department === 'kids') return KIDS_GROUPS.includes(gender);
  return ['women', 'men'].includes(department) && (gender === department || gender === 'unisex');
}
export function departmentOf(product, fallback = 'women') {
  const gender = product?.gender ?? 'women';
  if (KIDS_GROUPS.includes(gender)) return 'kids';
  return gender === 'men' || gender === 'women' ? gender : fallback;
}
// Kids' sizes typed as plain heights (90, 100 …) are centimetres.
export function kidsSizeLabel(size, product, english = false) {
  if (!KIDS_GROUPS.includes(product?.gender) || !/^\d{2,3}$/.test(String(size))) return null;
  return english ? `${size} cm` : `${size} سم`;
}
export function safeImage(value) {
  if (typeof value !== 'string') return '';
  return /^\/api\/v1\/product-images\/[a-f0-9-]{36}\.(jpg|png)$/.test(value) ? ORIGIN + value : '';
}
// Keep originals in product data for colour matching, zoom and video posters.
export function thumbnailUrl(url) {
  return typeof url === 'string' && url.startsWith(ORIGIN + '/api/v1/product-images/') && !url.includes('?')
    ? `${url}?thumb=1` : url;
}
export function safeVideo(value) {
  return typeof value === 'string' && /^\/api\/v1\/product-videos\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.mp4$/.test(value) ? ORIGIN + value : '';
}
export function normalizeProduct(p) {
  const remote = csv(p.imageUrls?.length ? p.imageUrls : p.imageUrl).map(safeImage).filter(Boolean);
  const index = p.imgIndex == null ? -1 : Number(p.imgIndex);
  const fallback = Number.isInteger(index) && index >= 0 && index <= 6 ? `/static/products/${index}.jpg` : '/static/product-placeholder.png';
  const colors = csv(p.colors), imageColors = {};
  for (const [path, color] of Object.entries(p.imageColors || {})) {
    const url = safeImage(path);
    if (remote.includes(url) && colors.includes(color)) imageColors[url] = color;
  }
  const variantStock = p.variantStock && typeof p.variantStock === 'object'
    ? Object.fromEntries(Object.entries(p.variantStock)
        .filter(([key, value]) => /^\S+\|.+$/.test(key) && Number.isSafeInteger(Number(value)) && Number(value) >= 0)
        .map(([key, value]) => [key, Number(value)]))
    : null;
  return { ...p, id: Number(p.id), introduced: Number(p.id), price: Number(p.price), colors, sizes: csv(p.sizes), images: remote.length ? remote : [fallback], imageColors, videoUrl: safeVideo(p.videoUrl), colorOptions: safeColorOptions(p.colorOptions), sizeChartUrl: safeImage(p.sizeChartUrl), variantStock };
}
export function imagesForColor(product, color) {
  const images = product?.images || [], assignments = product?.imageColors || {};
  const matched = images.filter(url => assignments[url] === color);
  const general = images.filter(url => !assignments[url]);
  return matched.length ? [...matched, ...general] : general.length ? general : images;
}
export function validateVariant(product, line) {
  if (!product || !Number.isSafeInteger(line.qty) || line.qty < 1 || line.qty > 99) return false;
  if (product.variantStock && typeof product.variantStock === 'object') {
    const available = product.variantStock[variantStockKey(line.color, line.size)] ?? 0;
    return product.colors.includes(line.color) && product.sizes.includes(line.size)
      && line.size !== product.unavailableSize && Number(available) >= line.qty;
  }
  return product.colors.includes(line.color) && product.sizes.includes(line.size)
    && line.size !== product.unavailableSize && (product.stock == null || product.stock >= line.qty);
}
export const variantStockKey = (color, size) => `${color}|${size}`;
export function availableVariantStock(product, color, size) {
  if (!product) return 0;
  if (product.variantStock && typeof product.variantStock === 'object') {
    return Number(product.variantStock[variantStockKey(color, size)] ?? 0);
  }
  return product.stock == null ? 99 : Number(product.stock);
}
export function orderPayload(lines, address, quote, currency, note = '') {
  if (!['USD', 'AED'].includes(currency)) throw new Error('Unsupported currency');
  if (!lines.length || !quote || !Number.isFinite(Number(quote.total)) || Number(quote.total) <= 0) throw new Error('A live quote is required');
  return {
    items: lines.map(({ productId, color, size, qty }) => ({ productId, color, size, qty })),
    customerName: address.name, customerPhone: address.phone, city: address.city,
    locality: address.locality || address.city, area: address.area, street: address.street,
    landmark: address.landmark || '', building: address.building || '', apartment: address.apartment || '',
    deliveryNote: note, paymentMethod: 'stripe', chargeCurrency: currency,
    expectedTotal: Number(quote.total), couponCode: quote.appliedCoupon || ''
  };
}
export function validateCheckoutSession(session, currency, usdTotal) {
  const expected = currency === 'AED' ? aedAmount(usdTotal) : Number(usdTotal);
  if (!validOrderId(session?.orderId) || !/^https:\/\/checkout\.stripe\.com\//.test(session.url || '')
      || session.chargeCurrency !== currency || toMinor(session.chargeAmount) !== toMinor(expected)) {
    throw new Error('Payment session could not be verified. Contact the store before retrying.');
  }
  return session;
}
export function consumePurchasedLines(cart, purchased) {
  const result = cart.map(line => ({ ...line }));
  for (const item of purchased) {
    const line = result.find(x => lineKey(x) === lineKey(item));
    if (line) line.qty = Math.max(0, line.qty - item.qty);
  }
  return result.filter(x => x.qty > 0);
}
export function checkoutFingerprint(payload) { return JSON.stringify(payload); }
export const HOME_BATCH_SIZE = 24;
export const productSource = product => product?.fulfillmentSource === 'china' || product?.fulfillment === 'preorder' ? 'china' : 'iraq';
export function compareProductRecency(a, b) {
  const timestamp = product => {
    const updated = Date.parse(product?.updatedAt || '');
    return Number.isFinite(updated) ? updated : Number(product?.introduced ?? product?.id) || 0;
  };
  return timestamp(b) - timestamp(a) || Number(b?.id) - Number(a?.id);
}
function productFeedWeight(product, now) {
  const listedAt = Date.parse(product?.createdAt || product?.updatedAt || '');
  const ageDays = Number.isFinite(listedAt) ? Math.max(0, (now - listedAt) / 86400000) : 365;
  const freshness = Math.exp(-ageDays / 7) * 2.5;
  const sales = Math.log1p(Math.max(0, Number(product?.salesCount) || 0)) * 0.55;
  const views = Math.log1p(Math.max(0, Number(product?.viewCount) || 0)) * 0.3;
  return 1 + freshness + sales + views;
}
function seededUnit(seed, productId) {
  let hash = 2166136261;
  const value = `${seed}:${productId}`;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) + 1) / 4294967297;
}
export function rankProducts(products, seed, now = Date.now()) {
  const value = String(seed ?? '');
  return (Array.isArray(products) ? products : [])
    .map(product => ({
      product,
      score: Math.pow(seededUnit(value, product?.id), 1 / productFeedWeight(product, now))
    }))
    .sort((a, b) => b.score - a.score || compareProductRecency(a.product, b.product))
    .map(entry => entry.product);
}
export function filterHomeProducts(products, department = 'women', source = 'all', seed = null) {
  const eligible = (Array.isArray(products) ? products : []).filter(p => matchesDepartment(p, department));
  const filtered = source === 'iraq' || source === 'china' ? eligible.filter(p => productSource(p) === source) : eligible;
  return seed == null ? filtered.sort(compareProductRecency) : rankProducts(filtered, seed);
}
export function relatedProducts(products, current, department = 'women', limit = 4) {
  if (!current || !Array.isArray(products)) return [];
  const currentSource = productSource(current);
  const currentPrice = Number(current.price) || 0;
  const candidates = products.filter(p => p && p.id !== current.id && matchesDepartment(p, department) && Number(p.stock ?? 1) > 0);
  const score = product => {
    const sameCategory = product.category === current.category;
    const sameSubcategory = sameCategory && product.subCategory && product.subCategory === current.subCategory;
    const sameSource = productSource(product) === currentSource;
    const priceDistance = Math.abs((Number(product.price) || 0) - currentPrice);
    return (sameCategory ? 100 : 0) + (sameSubcategory ? 35 : 0) + (sameSource ? 20 : 0) + Math.max(0, 20 - priceDistance / 10);
  };
  return candidates.sort((a, b) => score(b) - score(a) || compareProductRecency(a, b)).slice(0, limit);
}
export function addressValid(a) {
  return !!a?.name?.trim() && /^(?:\+964|00964|0)7\d{9}$/.test((a.phone || '').replace(/[\s()-]/g, ''))
    && ['city', 'area', 'street'].every(key => !!a[key]?.trim());
}
