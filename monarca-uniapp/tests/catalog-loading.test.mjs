import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { api } from '../src/api.js';
import { readPreview, savePreview, getProductRows } from '../src/core/catalog-data.js';
import { thumbnailUrl, ORIGIN } from '../src/core/commerce.js';
import { state, loadProductsById, refreshProducts, stopListing, browseProducts, root, setDepartment } from '../src/store.js';
import { useHomeFeed } from '../src/home-feed.js';

const disk = new Map();
globalThis.uni = {
  getStorageSync: key => disk.get(key),
  setStorageSync: (key, value) => disk.set(key, structuredClone(value))
};
const rows = Array.from({ length: 3305 }, (_, index) => ({
  id: index + 1, name: `Item ${index}`, gender: index % 5 === 0 ? 'men' : 'women',
  price: 20, stock: 3, colors: 'black', sizes: 'M', fulfillmentSource: index % 2 ? 'iraq' : 'china'
}));
const requests = [];
const indexFor = department => rows.filter(p => p.gender === department)
  .map(({ id, gender, fulfillmentSource }) => ({ id, gender, fulfillmentSource }));
api.categories = async () => [];
api.feedIndex = async department => indexFor(department);
api.catalogItems = async (ids, brief) => {
  requests.push({ ids, brief });
  return ids.map(id => rows[id - 1]).reverse();
};

test('A 3305-item shop reads 24 details at a time and retains the page on a failed refresh', async () => {
  const home = useHomeFeed();
  await home.refresh();
  assert.equal(home.failed.value, false);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].ids.length, 24);
  assert.deepEqual(home.visibleProducts.value.map(p => p.id), requests[0].ids);
  assert.equal(home.iraqCount.value + home.chinaCount.value, indexFor('women').length);
  assert.equal(readPreview('women').length, 24);
  assert.equal(readPreview('men').length, 0);
  await Promise.all([home.loadMore(), home.loadMore()]);
  assert.equal(requests.length, 2);
  assert.equal(new Set(home.visibleProducts.value.map(p => p.id)).size, 48);
  const before = home.visibleProducts.value;
  const original = api.feedIndex;
  api.feedIndex = async () => { throw new Error('server unavailable'); };
  try {
    await home.refresh(true);
    assert.equal(home.failed.value, true);
    assert.deepEqual(home.visibleProducts.value, before);
    assert.equal(readPreview('women').length, 24);
  } finally { api.feedIndex = original; }
  await home.retry();
  assert.equal(home.failed.value, false);
  home.homeSource.value = 'china';
  await home.refresh();
  assert.equal(home.visibleProducts.value.length, 24);
  assert.ok(home.visibleProducts.value.every(p => p.fulfillmentSource === 'china'));
});

test('A slow response cannot replace another department or a newer stock check', async () => {
  const original = api.catalogItems;
  let resolveLate;
  const home = useHomeFeed();
  api.catalogItems = ids => new Promise(resolve => { resolveLate = () => resolve(ids.map(id => rows[id - 1])); });
  const old = home.refresh();
  await new Promise(resolve => setImmediate(resolve));
  api.catalogItems = original;
  state.department = 'men';
  await home.refresh();
  resolveLate();
  await old;
  assert.ok(home.visibleProducts.value.length && home.visibleProducts.value.every(p => p.gender === 'men'));
  state.department = 'women';
  api.catalogItems = () => new Promise(resolve => { resolveLate = () => resolve([rows[0]]); });
  const slow = loadProductsById([1]);
  api.catalogItems = async () => [];
  await loadProductsById([1]);
  resolveLate();
  await slow;
  assert.equal(state.products.some(p => p.id === 1), false);
  api.catalogItems = original;
});

test('Transient catalogue reads retry once and complete searches include items beyond the first page', async () => {
  const original = api.feedIndex;
  let attempts = 0;
  api.feedIndex = async department => {
    if (!attempts++) throw new Error('NETWORK_UNAVAILABLE');
    return indexFor(department);
  };
  try {
    requests.length = 0;
    await Promise.all([refreshProducts(true), refreshProducts(true)]);
    assert.equal(attempts, 2);
    assert.ok(requests.every(r => r.brief && r.ids.length <= 200));
    assert.equal(browseProducts().length, indexFor('women').length);
    assert.ok(browseProducts().some(p => p.id === 3305));
    const previous = browseProducts();
    api.feedIndex = async () => null;
    await assert.rejects(refreshProducts(true), /Invalid catalogue/);
    assert.equal(browseProducts(), previous);
    assert.equal(state.loading, false);
  } finally { api.feedIndex = original; }
});

test('Expired or damaged previews are ignored, and server removal clears old product and cache', async () => {
  disk.clear();
  savePreview('women', [rows[1]]);
  const saved = [...disk.values()][0];
  saved.time -= 86400001;
  assert.deepEqual(readPreview('women'), []);
  saved.time = Date.now();
  saved.rows = [null];
  assert.deepEqual(readPreview('women'), []);
  savePreview('women', [rows[1]]);
  const original = api.feedIndex;
  api.feedIndex = async () => [];
  try {
    const home = useHomeFeed();
    await home.refresh(true);
    assert.equal(home.visibleProducts.value.length, 0);
    assert.equal(readPreview('women').length, 0);
  } finally { api.feedIndex = original; }
});

test('A partial catalogue is usable before the final response and is retried after a failed batch', async () => {
  const original = api.catalogItems;
  const women = browseProducts();
  setDepartment('men');
  try {
    let rejectLate;
    api.catalogItems = (ids, brief) => {
      if (ids[0] === 2001) return new Promise((resolve, reject) => { rejectLate = reject; });
      return original(ids, brief);
    };
    const loading = refreshProducts(true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(state.loading, true);
    assert.ok(browseProducts().length >= 400);
    assert.ok(browseProducts().every(row => row.gender === 'men'));
    assert.equal(state.listings.men, undefined);
    const preview = browseProducts();
    rejectLate(new Error('batch failed'));
    await assert.rejects(loading, /batch failed/);
    assert.equal(browseProducts(), preview);
    assert.equal(state.loading, false);
    api.catalogItems = original;
    await refreshProducts();
    assert.equal(browseProducts().length, indexFor('men').length);
    assert.equal(state.listingPreviews.men, undefined);
    assert.equal(state.catalogError, '');
    setDepartment('women');
    assert.equal(browseProducts(), women);
  } finally {
    api.catalogItems = original;
    setDepartment('women');
  }
});

test('Home and categories reuse the page stack and repeated taps never push duplicates', () => {
  const stack = [{ route: 'pages/home/index' }];
  const calls = [];
  const previous = globalThis.uni;
  globalThis.getCurrentPages = () => stack;
  globalThis.uni = {
    navigateTo: ({ url }) => calls.push(url),
    navigateBack: ({ delta }) => calls.push(delta),
    pageScrollTo: ({ scrollTop }) => calls.push(scrollTop),
    reLaunch: () => assert.fail('The existing home page must be kept')
  };
  try {
    root('categories');
    stack.push({ route: 'pages/categories/index' });
    root('categories');
    root('home');
    stack.push({ route: 'pages/search/index' }, { route: 'pages/catalog/index' });
    root('categories');
    root('home');
    assert.deepEqual(calls, ['/pages/categories/index', 0, 1, 2, 3]);
  } finally {
    globalThis.uni = previous;
    delete globalThis.getCurrentPages;
  }
});

test('Home header opens the real photo-search page with declared native photo permissions', () => {
  const shell = fs.readFileSync(new URL('../src/components/AppShell.vue', import.meta.url), 'utf8');
  const manifest = fs.readFileSync(new URL('../src/manifest.json', import.meta.url), 'utf8');
  assert.match(shell, /class="home-photo-search"/);
  assert.match(shell, /name="camera"/);
  assert.match(shell, /go\('photo-search'\)/);
  assert.match(manifest, /"Camera"\s*:\s*\{\}/);
  assert.match(manifest, /NSCameraUsageDescription/);
  assert.match(manifest, /NSPhotoLibraryUsageDescription/);
});

test('Only remote catalogue photos use thumbnails and detail reads bypass the brief cache', async () => {
  const url = ORIGIN + '/api/v1/product-images/12345678-1234-1234-1234-123456789abc.jpg';
  assert.equal(thumbnailUrl(url), url + '?thumb=1');
  assert.equal(thumbnailUrl(thumbnailUrl(url)), url + '?thumb=1');
  assert.equal(thumbnailUrl('/static/products/1.jpg'), '/static/products/1.jpg');
  const index = { rows };
  requests.length = 0;
  await getProductRows([1, 2], index, true);
  const result = await getProductRows([2, 1, 3], index, true);
  assert.deepEqual(result.map(row => row.id), [2, 1, 3]);
  await getProductRows([2], index);
  await getProductRows([1], { rows }, true);
  assert.deepEqual(requests.map(r => r.ids), [[1, 2], [3], [2], [1]]);
});

test('A rich filter on bags only loads bag details and keeps the full department usable', async () => {
  const original = api.feedIndex;
  const items = api.catalogItems;
  const full = browseProducts();
  const scope = rows.slice(0, 60).filter(row => row.gender === 'women')
    .map(row => ({ ...row, category: row.id % 2 ? 'bags' : 'shoes' }));
  api.feedIndex = async () => scope;
  const ids = [];
  api.catalogItems = async batch => {
    ids.push(...batch);
    return scope.filter(row => batch.includes(row.id));
  };
  try {
    await refreshProducts(true, 'bags');
    assert.deepEqual(ids, scope.filter(row => row.category === 'bags').map(row => row.id));
    assert.equal(browseProducts('bags').length, ids.length);
    assert.equal(browseProducts(), full);
  } finally {
    api.feedIndex = original;
    api.catalogItems = items;
  }
});

test('Leaving a filter stops further batches and reopening resumes from cached rows', async () => {
  const originalIndex = api.feedIndex;
  const originalItems = api.catalogItems;
  const scope = rows.filter(row => row.gender === 'women').slice(0, 620)
    .map(row => ({ ...row, category: 'clothes' }));
  api.feedIndex = async () => scope;
  const requested = [];
  let resume;
  const waiting = new Promise(resolve => { resume = resolve; });
  api.catalogItems = async ids => {
    requested.push(...ids);
    await waiting;
    return scope.filter(row => ids.includes(row.id));
  };
  try {
    const first = refreshProducts(true, 'clothes');
    await new Promise(resolve => setImmediate(resolve));
    stopListing();
    resume();
    await first;
    assert.equal(state.loading, false);
    assert.equal(requested.length, 400);
    assert.equal(state.listings['women:clothes'], undefined);
    const retry = refreshProducts(false, 'clothes');
    setDepartment('women');
    await retry;
    assert.deepEqual(requested, scope.map(row => row.id));
    assert.equal(browseProducts('clothes').length, scope.length);
  } finally {
    resume();
    api.feedIndex = originalIndex;
    api.catalogItems = originalItems;
  }
});
