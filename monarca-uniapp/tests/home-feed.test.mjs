import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_BATCH_SIZE, filterHomeProducts, normalizeProduct } from '../src/core/commerce.js';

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
