import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesSearch, searchSuggestions, filterCatalogProducts } from '../src/core/catalog-filter.js';

const puffer = { id: 1, name: 'YD جاكيت منفوخ قصير', enName: 'YD Cropped Puffer', category: 'clothes', subCategory: 'jackets', colors: 'black,pink', gender: 'women', price: 22, stock: 5 };
const dress = { id: 2, name: 'فستان ميدي محبوك', enName: 'Knit Midi Dress', category: 'clothes', subCategory: 'dresses', colors: 'beige', gender: 'women', price: 30, stock: 5 };
const vest = { id: 3, name: 'MC صدرية ريش', enName: 'MC Down Vest', category: 'clothes', subCategory: 'jackets', colors: 'red', gender: 'men', price: 129, stock: 5 };
const mcm = { id: 4, name: 'MCM حقيبة ظهر', enName: 'MCM Backpack', category: 'bags', subCategory: 'backpacks', colors: 'brown', gender: 'women', price: 99, stock: 5 };

test('Iraqi words, other spellings and English find the same product', () => {
  for (const q of ['قمصلة', 'جكيت', 'الجاكيت', 'puffer', 'بفر', 'جاكيت سودا', 'jacket pink']) {
    assert.ok(matchesSearch(puffer, q), q);
  }
  assert.ok(matchesSearch(dress, 'نفنوف'));
  assert.ok(matchesSearch(vest, 'مونكلير'));
  assert.ok(matchesSearch(vest, 'moncler'));
});

test('Short codes match whole words only', () => {
  assert.ok(!matchesSearch(mcm, 'mc'));
  assert.ok(matchesSearch(vest, 'mc'));
  assert.ok(!matchesSearch(dress, 'men'));
});

test('One wrong letter in a longer word still finds the product', () => {
  assert.ok(matchesSearch(dress, 'فستاان'));
  assert.ok(matchesSearch(puffer, 'منفوج'));
  assert.ok(!matchesSearch(dress, 'جاكيت'));
});

test('A long query that matches nothing exactly falls back to the closest products', () => {
  const list = [puffer, dress, vest, mcm];
  // No gold puffer exists: the puffer jacket and the down vest (a jacket filled with down) are the closest.
  assert.deepEqual(searchSuggestions(list, 'جاكيت منفوخ ذهبي', []).map(p => p.id).sort(), [1, 3]);
  assert.deepEqual(filterCatalogProducts(list, { query: 'جاكيت منفوخ ذهبي' }).map(p => p.id).sort(), [1, 3]);
  assert.deepEqual(filterCatalogProducts(list, { query: 'فستان' }).map(p => p.id), [2]);
});
