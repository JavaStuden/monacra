import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_BATCH_SIZE, filterHomeProducts, normalizeProduct, relatedProducts } from '../src/core/commerce.js';

const buildSampleCatalog = () => Array.from({ length: 28 }, (_, i) => normalizeProduct({
  id: i + 1,
  name: `Piece ${i + 1}`,
  price: 45 + i,
  gender: i % 7 === 0 ? 'unisex' : i % 3 === 0 ? 'men' : 'women',
  fulfillmentSource: i % 2 === 0 ? 'iraq' : 'china',
  colors: 'black,brown',
  sizes: 'S,M,L'
}));

test('Home default feed returns all department pieces (both ready & international) without 4-item cap', () => {
  const catalog = buildSampleCatalog();
  const womenAll = filterHomeProducts(catalog, 'women', 'all');
  const womenIraq = filterHomeProducts(catalog, 'women', 'iraq');
  const womenChina = filterHomeProducts(catalog, 'women', 'china');

  assert.ok(womenAll.length > 15, 'should return all matching pieces beyond the legacy 4-item limit');
  assert.ok(womenAll[0].id > womenAll.at(-1).id, 'newest product IDs should appear first');
  assert.equal(womenAll.length, womenIraq.length + womenChina.length);
  assert.ok(womenIraq.length > 0 && womenChina.length > 0);
  assert.ok(womenIraq.every(p => p.fulfillmentSource === 'iraq'));
  assert.ok(womenChina.every(p => p.fulfillmentSource === 'china'));
});

test('Home feed respects department switching and progressive batching geometry', () => {
  const catalog = buildSampleCatalog();
  const menAll = filterHomeProducts(catalog, 'men', 'all');
  const menReady = filterHomeProducts(catalog, 'men', 'iraq');
  const menIntl = filterHomeProducts(catalog, 'men', 'china');

  assert.equal(HOME_BATCH_SIZE % 2, 0);
  assert.equal(HOME_BATCH_SIZE % 3, 0);
  assert.equal(HOME_BATCH_SIZE % 4, 0);
  assert.equal(menAll.length, menReady.length + menIntl.length);
  assert.ok(menAll.every(p => p.gender === 'men' || p.gender === 'unisex'));
});

test('Recently updated items move ahead of newer IDs in the home feed', () => {
  const catalog = buildSampleCatalog();
  catalog[0].updatedAt = '2026-11-29T12:00:00';
  catalog.at(-1).updatedAt = '2026-11-29T11:00:00';

  const women = filterHomeProducts(catalog, 'women', 'all');

  assert.equal(women[0].id, catalog[0].id);
  assert.ok(women.findIndex(product => product.id === catalog.at(-1).id) < women.findIndex(product => product.id === catalog[1].id));
});

test('Related products prioritize the same category, source and nearby price', () => {
  const current = normalizeProduct({ id: 100, name: 'Current', price: 100, gender: 'women', category: 'clothes', subCategory: 'shirts', fulfillmentSource: 'iraq', stock: 3 });
  const catalog = [
    normalizeProduct({ id: 101, name: 'Other category', price: 100, gender: 'women', category: 'bags', fulfillmentSource: 'iraq', stock: 3 }),
    normalizeProduct({ id: 102, name: 'Same category, international', price: 101, gender: 'women', category: 'clothes', subCategory: 'shirts', fulfillmentSource: 'china', stock: 3 }),
    normalizeProduct({ id: 103, name: 'Same category and source', price: 105, gender: 'women', category: 'clothes', subCategory: 'shirts', fulfillmentSource: 'iraq', stock: 3 }),
    normalizeProduct({ id: 104, name: 'Unavailable', price: 101, gender: 'women', category: 'clothes', fulfillmentSource: 'iraq', stock: 0 }),
    normalizeProduct({ id: 105, name: 'Men only', price: 100, gender: 'men', category: 'clothes', fulfillmentSource: 'iraq', stock: 3 })
  ];

  const related = relatedProducts(catalog, current, 'women', 4);

  assert.equal(related[0].id, 103);
  assert.ok(related.some(product => product.id === 102));
  assert.ok(related.some(product => product.id === 101), 'fill remaining recommendations from the same department');
  assert.ok(related.every(product => product.id !== current.id && product.id !== 104 && product.id !== 105));
});
