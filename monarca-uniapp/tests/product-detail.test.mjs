import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeProduct } from '../src/core/commerce.js';
import {
  discountPercent,
  colorThumbnail,
  colorHasAvailableStock,
  sizeAvailableStock,
  colorTotalStock,
  pickInitialColor,
  pickValidSize,
  variantStockStatus
} from '../src/core/product-detail.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const img = n => `/api/v1/product-images/12345678-1234-1234-1234-123456789ab${n}.png`;

test('discountPercent computes rounded savings only when oldPrice exceeds price', () => {
  assert.equal(discountPercent(80, 100), 20);
  assert.equal(discountPercent(45, 60), 25);
  assert.equal(discountPercent(50, 50), 0);
  assert.equal(discountPercent(60, 50), 0);
  assert.equal(discountPercent(50, null), 0);
});

test('colorThumbnail links each colour option to its first bound photo when available', () => {
  const product = normalizeProduct({
    id: 21,
    colors: 'black,cream,brown',
    sizes: 'S,M',
    price: 45,
    imageUrls: [img(1), img(2), img(3)],
    imageColors: { [img(1)]: 'black', [img(2)]: 'cream' }
  });

  assert.equal(colorThumbnail(product, 'black'), product.images[0]);
  assert.equal(colorThumbnail(product, 'cream'), product.images[1]);
  assert.equal(colorThumbnail(product, 'brown'), '');
});

test('pickInitialColor skips sold-out first colour and pickValidSize clears unavailable size on colour switch', () => {
  const product = normalizeProduct({
    id: 22,
    colors: 'black,cream,olive',
    sizes: 'S,M,L',
    price: 60,
    stock: 6,
    variantStock: {
      'black|S': 0,
      'black|M': 0,
      'black|L': 0,
      'cream|S': 0,
      'cream|M': 2,
      'cream|L': 4,
      'olive|S': 1,
      'olive|M': 0,
      'olive|L': 0
    }
  });

  assert.equal(colorHasAvailableStock(product, 'black'), false);
  assert.equal(colorHasAvailableStock(product, 'cream'), true);
  assert.equal(pickInitialColor(product), 'cream');
  assert.equal(pickInitialColor(product, 'black'), 'black', 'Refreshing stock keeps the colour the customer is viewing');

  assert.equal(pickValidSize(product, 'cream', ''), '', 'Multiple sizes available requires explicit choice');
  assert.equal(pickValidSize(product, 'cream', 'M'), 'M', 'Keeps valid size when available');
  assert.equal(pickValidSize(product, 'olive', 'M'), 'S', 'Auto-selects sole remaining size when switching to olive');
  assert.equal(pickValidSize(product, 'black', 'M'), '', 'Clears size when target colour has no stock');
});

test('variantStockStatus accurately distinguishes sold out, choose size, low stock, and in stock', () => {
  const variantProduct = normalizeProduct({
    id: 23,
    colors: 'black,cream',
    sizes: 'S,M,L',
    unavailableSize: 'L',
    price: 75,
    stock: 10,
    variantStock: {
      'black|S': 2,
      'black|M': 6,
      'black|L': 5,
      'cream|S': 0,
      'cream|M': 0,
      'cream|L': 0
    }
  });

  assert.equal(sizeAvailableStock(variantProduct, 'black', 'L'), 0, 'unavailableSize overrides variantStock');
  assert.equal(colorTotalStock(variantProduct, 'black'), 8);
  assert.deepEqual(variantStockStatus(variantProduct, 'black', ''), { kind: 'choose_size', count: 8, lowStock: false });
  assert.deepEqual(variantStockStatus(variantProduct, 'black', 'S'), { kind: 'low_stock', count: 2, lowStock: true });
  assert.deepEqual(variantStockStatus(variantProduct, 'black', 'M'), { kind: 'in_stock', count: 6, lowStock: false });
  assert.deepEqual(variantStockStatus(variantProduct, 'black', 'L'), { kind: 'variant_sold_out', count: 0, lowStock: false });
  assert.deepEqual(variantStockStatus(variantProduct, 'cream', ''), { kind: 'color_sold_out', count: 0, lowStock: false });

  const soldOutProduct = normalizeProduct({
    id: 24,
    colors: 'black',
    sizes: 'M',
    price: 40,
    stock: 0,
    variantStock: { 'black|M': 0 }
  });
  assert.deepEqual(variantStockStatus(soldOutProduct, 'black', 'M'), { kind: 'sold_out', count: 0, lowStock: false });
});

test('Legacy products without variantStock keep stock and unavailableSize semantics', () => {
  const legacy = normalizeProduct({
    id: 25,
    colors: 'brown',
    sizes: '38,39',
    unavailableSize: '39',
    price: 90,
    stock: 3
  });

  assert.equal(pickInitialColor(legacy), 'brown');
  assert.equal(sizeAvailableStock(legacy, '', '38'), 0);
  assert.equal(pickValidSize(legacy, 'brown', ''), '38', 'Only one sellable size auto-selects cleanly');
  assert.equal(sizeAvailableStock(legacy, 'brown', '39'), 0);
  assert.deepEqual(variantStockStatus(legacy, 'brown', '38'), { kind: 'low_stock', count: 3, lowStock: true });
});

test('Product detail page prioritizes price/title above fold, supports image retry, and preserves ProductGallery contract', () => {
  const detailSource = fs.readFileSync(path.join(root, 'src', 'pages', 'product', 'index.vue'), 'utf8');
  const summaryPos = detailSource.indexOf('class="product-summary"');
  const colorsPos = detailSource.indexOf('class="product-colors"');
  const sizesPos = detailSource.indexOf('class="product-sizes"');

  assert.ok(summaryPos > 0 && colorsPos > summaryPos && sizesPos > colorsPos, 'Summary (price/discount/title) must come before colour and size selectors');
  assert.equal(/retryStageImage/.test(detailSource), true, 'Stage must support failed image retry');
  assert.equal(/lazy-load/.test(detailSource), true, 'Secondary images should use lazy-load');
  assert.equal(/<ProductGallery\b/.test(detailSource), true, 'Fullscreen ProductGallery must be preserved');
  assert.equal(/onBackPress/.test(detailSource), true, 'Android back press handler must be preserved');
  assert.equal(/uni\.previewImage|chooseImage|saveImageToPhotosAlbum/.test(detailSource), false, 'Must not use sensitive album/camera APIs');

  const gallerySource = fs.readFileSync(path.join(root, 'src', 'components', 'ProductGallery.vue'), 'utf8');
  assert.equal(/photos\.value\.join\('\|'\)/.test(gallerySource), true, 'ProductGallery must reset zoom and error state when photo list changes');
});
