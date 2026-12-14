import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeProduct } from '../src/core/commerce.js';
import {
  availableSubcategories,
  availableSizes,
  availableColors,
  productHasStock,
  matchesSearch,
  parsePriceInput,
  isPriceRangeValid,
  filterCatalogProducts,
  countSheetFilters,
  formatSubcategoryFallback
} from '../src/core/catalog-filter.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');

function sampleCatalog() {
  return [
    normalizeProduct({
      id: 1,
      gender: 'women',
      category: 'clothes',
      subCategory: 't-shirts',
      name: 'تيشيرت قطني أسود',
      enName: 'Black Cotton T-shirt',
      keywords: 'daily basic',
      material: 'قطن ناعم 100%',
      colors: 'black,cream',
      sizes: 'S,M,L',
      price: 35,
      oldPrice: 45,
      stock: 5,
      fulfillmentSource: 'iraq',
      variantStock: { 'black|S': 0, 'black|M': 3, 'black|L': 0, 'cream|S': 2, 'cream|M': 0, 'cream|L': 1 }
    }),
    normalizeProduct({
      id: 2,
      gender: 'women',
      category: 'clothes',
      subCategory: 'jackets',
      name: 'جاكيت صوف فاخر',
      enName: 'Wool Belted Jacket',
      keywords: 'winter evening',
      material: 'صوف مخلوط',
      colors: 'brown,black',
      sizes: 'M,L',
      price: 950,
      stock: 4,
      fulfillmentSource: 'china'
    }),
    normalizeProduct({
      id: 3,
      gender: 'women',
      category: 'clothes',
      subCategory: 'abayas-custom',
      name: 'عباية كتان صيفية',
      enName: 'Summer Linen Abaya',
      keywords: 'ramadan modest',
      material: 'كتان طبيعي',
      colors: 'olive',
      sizes: 'M,L',
      unavailableSize: 'L',
      price: 120,
      stock: 2,
      fulfillmentSource: 'china'
    }),
    normalizeProduct({
      id: 4,
      gender: 'women',
      category: 'clothes',
      subCategory: 'shirts',
      name: 'قميص حرير أبيض',
      enName: 'White Silk Shirt',
      material: 'حرير طبيعي',
      colors: 'white,black',
      sizes: 'S,M',
      price: 68,
      stock: 0,
      fulfillmentSource: 'iraq',
      variantStock: { 'white|S': 0, 'white|M': 0, 'black|S': 0, 'black|M': 0 }
    }),
    normalizeProduct({
      id: 5,
      gender: 'men',
      category: 'clothes',
      subCategory: 'trousers',
      name: 'بنطال رجالي رسمي',
      enName: 'Tailored Men Trousers',
      material: 'قطن وبوليستر',
      colors: 'black,navy',
      sizes: 'M,L,XL',
      price: 55,
      stock: 6,
      fulfillmentSource: 'iraq'
    }),
    normalizeProduct({
      id: 6,
      gender: 'women',
      category: 'shoes',
      subCategory: 'heels',
      name: 'حذاء بكعب عالٍ كلاسيكي',
      enName: 'Classic Evening Heel',
      material: 'جلد ناعم',
      colors: 'black,gold',
      sizes: '37,38,39',
      unavailableSize: '39',
      price: 85,
      stock: 3,
      fulfillmentSource: 'china'
    })
  ];
}

test('Empty subcategories are hidden and only populated subcategories appear in active department', () => {
  const products = sampleCatalog();
  const womenClothesSubs = availableSubcategories(products, 'clothes', { department: 'women' });
  const ids = womenClothesSubs.map(item => item.id);

  assert.deepEqual(ids, ['t-shirts', 'shirts', 'jackets', 'abayas-custom']);
  assert.equal(ids.includes('blouses'), false);
  assert.equal(ids.includes('shorts'), false);
  assert.equal(ids.includes('trousers'), false, 'Men-only subcategory must not appear in women department');

  const menClothesSubs = availableSubcategories(products, 'clothes', { department: 'men' });
  assert.deepEqual(menClothesSubs.map(item => item.id), ['trousers']);
});

test('Custom admin subCategory appears automatically and formats cleanly when untranslated', () => {
  const products = sampleCatalog();
  const womenClothesSubs = availableSubcategories(products, 'clothes', { department: 'women' });
  assert.ok(womenClothesSubs.some(item => item.id === 'abayas-custom' && item.count === 1));
  assert.equal(formatSubcategoryFallback('abayas-custom'), 'Abayas Custom');
});

test('In-stock filter includes both Iraq and China products with available stock', () => {
  const products = sampleCatalog();
  const inStockWomen = filterCatalogProducts(products, {
    department: 'women',
    inStockOnly: true
  });
  const ids = inStockWomen.map(item => item.id);
  assert.ok(ids.includes(1), 'Stocked Iraq product must pass');
  assert.ok(ids.includes(2), 'Stocked China product must pass');
  assert.ok(ids.includes(3), 'Stocked China custom subcategory product must pass');
  assert.ok(ids.includes(6), 'Stocked China heel must pass');
  assert.equal(ids.includes(4), false, 'Sold-out variantStock product must be excluded');
});

test('variantStock checks stock per colour and size combination accurately', () => {
  const products = sampleCatalog();
  const tee = products.find(p => p.id === 1);
  const soldOutShirt = products.find(p => p.id === 4);

  assert.equal(productHasStock(tee), true);
  assert.equal(productHasStock(tee, { color: 'black', size: 'M' }), true);
  assert.equal(productHasStock(tee, { color: 'black', size: 'S' }), false);
  assert.equal(productHasStock(tee, { color: 'cream', size: 'S' }), true);
  assert.equal(productHasStock(tee, { color: 'cream', size: 'M' }), false);
  assert.equal(productHasStock(soldOutShirt), false);

  const blackS = filterCatalogProducts(products, {
    department: 'women',
    color: 'black',
    size: 'S',
    inStockOnly: true
  });
  assert.deepEqual(blackS.map(p => p.id), []);

  const blackM = filterCatalogProducts(products, {
    department: 'women',
    category: 'clothes',
    sub: 't-shirts',
    color: 'black',
    size: 'M',
    inStockOnly: true
  });
  assert.deepEqual(blackM.map(p => p.id), [1]);
});

test('Legacy products without variantStock continue using stock and unavailableSize', () => {
  const products = sampleCatalog();
  const heel = products.find(p => p.id === 6);
  const outOfStockLegacy = normalizeProduct({
    id: 99,
    gender: 'women',
    category: 'bags',
    subCategory: 'handbags',
    name: 'حقيبة',
    colors: 'brown',
    sizes: 'One size',
    price: 70,
    stock: 0
  });

  assert.equal(productHasStock(heel), true);
  assert.equal(productHasStock(heel, { size: '38' }), true);
  assert.equal(productHasStock(heel, { size: '39' }), false, 'Unavailable legacy size must not count as in stock');
  assert.equal(productHasStock(outOfStockLegacy), false);
});

test('Arabic search normalization matches Arabic name, English name, keywords, category, subcategory, material, and colour', () => {
  const products = sampleCatalog();
  const tee = products.find(p => p.id === 1);
  const abaya = products.find(p => p.id === 3);
  const heel = products.find(p => p.id === 6);

  assert.equal(matchesSearch(tee, 'تيشيرت اسود'), true, 'Alef without hamza matches أسود');
  assert.equal(matchesSearch(abaya, 'عبايه كتان'), true, 'Taa marbuta normalization matches عباية and material كتان');
  assert.equal(matchesSearch(heel, 'حذاء عال كلاسيكى ذهبي'), true, 'Diacritics stripping, alef maqsura normalization, and colour name match');
  assert.equal(matchesSearch(tee, 'cotton basic'), true, 'English name + keywords match');
  assert.equal(matchesSearch(abaya, 'abayas custom'), true, 'Custom subcategory ID matches');
  assert.equal(matchesSearch(heel, 'shoes'), true, 'Category matches');
});

test('Empty max price allows products above 800 USD while invalid ranges are rejected', () => {
  const products = sampleCatalog();
  assert.equal(parsePriceInput(''), null);
  assert.equal(parsePriceInput('١٠٠'), 100);
  assert.equal(isPriceRangeValid('100', ''), true);
  assert.equal(isPriceRangeValid('', '50'), true);
  assert.equal(isPriceRangeValid('100', '50'), false);

  const highPriced = filterCatalogProducts(products, {
    department: 'women',
    minPrice: '500',
    maxPrice: ''
  });
  assert.deepEqual(highPriced.map(p => p.id), [2], 'Product priced at 950 USD must not be capped at 800 USD');

  const invalid = filterCatalogProducts(products, {
    department: 'women',
    minPrice: '200',
    maxPrice: '100'
  });
  assert.deepEqual(invalid, []);
});

test('Multi-condition filter combines department, category, subcategory, colour, size, USD price, source, and stock simultaneously', () => {
  const products = sampleCatalog();
  const matched = filterCatalogProducts(products, {
    department: 'women',
    category: 'clothes',
    sub: 't-shirts',
    color: 'black',
    size: 'M',
    minPrice: '20',
    maxPrice: '50',
    source: 'iraq',
    inStockOnly: true,
    offers: true
  });
  assert.deepEqual(matched.map(p => p.id), [1]);

  const wrongSource = filterCatalogProducts(products, {
    department: 'women',
    category: 'clothes',
    sub: 't-shirts',
    color: 'black',
    size: 'M',
    minPrice: '20',
    maxPrice: '50',
    source: 'china',
    inStockOnly: true
  });
  assert.deepEqual(wrongSource, []);

  assert.deepEqual(availableSizes([products[0], products[5]]), ['S', 'M', 'L', '37', '38']);
  assert.deepEqual(availableColors([products[0]]), ['black', 'cream']);
});

test('Catalog filter UI avoids browser-only DOM APIs in uni-app and removes hardcoded 800 USD cap in website', () => {
  const uniCatalog = fs.readFileSync(path.join(root, 'src', 'pages', 'catalog', 'index.vue'), 'utf8');
  assert.equal(/\bdocument\.|\bwindow\./.test(uniCatalog), false, 'uni-app filter sheet must use pure Vue state');
  assert.equal(/filterOpen/.test(uniCatalog), true);
  assert.equal(/onBackPress\(\(\)\s*=>\s*\{\s*if\s*\(filterOpen\.value\)/.test(uniCatalog), true, 'Android back press must close filter drawer only');
  assert.equal(/filter-sheet-mask[^>]*@touchmove\.stop\.prevent/.test(uniCatalog), true, 'Filter mask must prevent background scroll bleed');
  assert.equal(/filter-sheet-body[^>]*@touchmove\.stop/.test(uniCatalog), true, 'Filter body scroll-view must stop touch propagation');

  const webCatalog = fs.readFileSync(path.join(repoRoot, 'monarca-mobile-app', 'www', 'catalog-v4.js'), 'utf8');
  assert.equal(/max:\s*800/.test(webCatalog), false, 'Website default filter must not hardcode 800 USD max');
  assert.equal(/sourceOf\(p\)\s*===\s*'iraq'\)\)\s*&&\s*searchMatches/.test(webCatalog), false, 'Website in-stock filter must apply to China as well as Iraq');
  assert.equal(/<span data-user-text>\$\{esc\(t\)\}<\/span>/.test(webCatalog), true, 'Search history terms must be protected from auto-translation');
  assert.equal(/dir="ltr" translate="no"/.test(webCatalog), true, 'Technical size and price values must remain LTR and untranslated');
});


test('Subcategory chips adapt to Iraq/China source and offers while sheet filter count stays aligned', () => {
  const products = sampleCatalog();
  const iraqSubs = availableSubcategories(products, 'clothes', { department: 'women', source: 'iraq' });
  assert.deepEqual(iraqSubs.map(item => item.id), ['t-shirts', 'shirts']);

  const chinaSubs = availableSubcategories(products, 'clothes', { department: 'women', source: 'china' });
  assert.deepEqual(chinaSubs.map(item => item.id), ['jackets', 'abayas-custom']);

  const offerSubs = availableSubcategories(products, 'clothes', { department: 'women', offers: true });
  assert.deepEqual(offerSubs.map(item => item.id), ['t-shirts']);

  assert.equal(countSheetFilters({ offers: true }), 0, 'Sheet badge only counts controls inside the filter drawer');
  assert.equal(countSheetFilters({ sub: 't-shirts', size: 'M', color: 'black', minPrice: '20', maxPrice: '', inStockOnly: true, source: 'iraq' }), 6);
});
