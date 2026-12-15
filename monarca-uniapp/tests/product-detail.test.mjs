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
  variantStockStatus,
  resolvePrimaryStageSize,
  detailStageHeight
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

test('detailStageHeight adapts to near-square, landscape, portrait, and narrow iPhone viewports without cropping', () => {
  // Near-square 1100x1034 (exact reported ratio) eliminates side margins across mobile widths
  assert.equal(detailStageHeight({ stageWidth: 320, windowHeight: 568, imageWidth: 1100, imageHeight: 1034 }), 301);
  assert.equal(detailStageHeight({ stageWidth: 375, windowHeight: 812, imageWidth: 1100, imageHeight: 1034 }), 353);
  assert.equal(detailStageHeight({ stageWidth: 390, windowHeight: 844, imageWidth: 1100, imageHeight: 1034 }), 367);
  assert.equal(detailStageHeight({ stageWidth: 430, windowHeight: 932, imageWidth: 1100, imageHeight: 1034 }), 404);

  // Landscape 1600x1000 fits naturally on 375-430px and preserves room for video overlay when present
  assert.equal(detailStageHeight({ stageWidth: 375, windowHeight: 812, imageWidth: 1600, imageHeight: 1000 }), 234);
  assert.equal(detailStageHeight({ stageWidth: 390, windowHeight: 844, imageWidth: 1600, imageHeight: 1000 }), 244);
  assert.equal(detailStageHeight({ stageWidth: 320, windowHeight: 568, imageWidth: 1600, imageHeight: 1000, hasVideo: false }), 210);
  assert.equal(detailStageHeight({ stageWidth: 320, windowHeight: 568, imageWidth: 1600, imageHeight: 1000, hasVideo: true }), 240);

  // Portrait & ultra-tall photos clamp to viewport-safe maxHeight so price/title remain reachable
  assert.equal(detailStageHeight({ stageWidth: 320, windowHeight: 568, imageWidth: 1000, imageHeight: 1250 }), 307);
  assert.equal(detailStageHeight({ stageWidth: 375, windowHeight: 812, imageWidth: 1000, imageHeight: 1250 }), 438);
  assert.equal(detailStageHeight({ stageWidth: 390, windowHeight: 844, imageWidth: 900, imageHeight: 1600 }), 456);
  assert.equal(detailStageHeight({ stageWidth: 430, windowHeight: 932, imageWidth: 900, imageHeight: 1600 }), 480);

  // Fallback before @load fires, narrower padded container, and wide desktop clamping
  assert.equal(detailStageHeight({ stageWidth: 390, windowHeight: 844 }), 367);
  assert.equal(detailStageHeight({ stageWidth: 343, windowHeight: 812, imageWidth: 1100, imageHeight: 1034 }), 322);
  assert.equal(detailStageHeight({ stageWidth: 1024, windowHeight: 900, imageWidth: 1100, imageHeight: 1034 }), 480);

  // Verify 1100x1034 renders with virtually 0% horizontal whitespace at 375/390/430px
  for (const [w, h] of [[375, 812], [390, 844], [430, 932]]) {
    const stageH = detailStageHeight({ stageWidth: w, windowHeight: h, imageWidth: 1100, imageHeight: 1034 });
    const renderedWidth = Math.min(w, stageH * (1100 / 1034));
    const sideWhitespaceRatio = (w - renderedWidth) / w;
    assert.ok(sideWhitespaceRatio < 0.01, `Expected <1% horizontal whitespace at ${w}px, got ${(sideWhitespaceRatio * 100).toFixed(2)}%`);
  }
});

test('Mixed aspect ratios in one product stay height-locked to primary photo with zero swipe jump', () => {
  const mixedGallery = [
    { url: img(1) }, // 1100x1034 near-square
    { url: img(2) }, // 1600x1000 landscape
    { url: img(3) }, // 1000x1250 portrait
    { url: img(4) }  // 900x1600 tall portrait
  ];
  const sizes = {
    [img(1)]: { width: 1100, height: 1034 },
    [img(2)]: { width: 1600, height: 1000 },
    [img(3)]: { width: 1000, height: 1250 },
    [img(4)]: { width: 900, height: 1600 }
  };

  // Regardless of which slide the user swipes to, resolved primary size and stageHeight stay constant
  const resolved = resolvePrimaryStageSize(mixedGallery, sizes, {});
  assert.deepEqual(resolved, { width: 1100, height: 1034 });
  const heights = mixedGallery.map(() =>
    detailStageHeight({ stageWidth: 390, windowHeight: 844, imageWidth: resolved.width, imageHeight: resolved.height })
  );
  assert.deepEqual(heights, [367, 367, 367, 367]);

  // If slide 2 finishes loading before slide 1, do not jump prematurely to slide 2's landscape ratio
  assert.equal(resolvePrimaryStageSize(mixedGallery, { [img(2)]: sizes[img(2)] }, {}), null);

  // If primary slide fails to load, fall back cleanly to the first available loaded slide
  assert.deepEqual(resolvePrimaryStageSize(mixedGallery, sizes, { [img(1)]: true }), { width: 1600, height: 1000 });
});

test('Product detail stage displays complete uncropped photos while outer cards and thumbnails keep full-bleed aspectFill', () => {
  const cardSource = fs.readFileSync(path.join(root, 'src', 'components', 'ProductCard.vue'), 'utf8');
  assert.match(cardSource, /class="product-image"[\s\S]*mode="aspectFill"/, 'ProductCard keeps full-bleed aspectFill without edge margins');

  const categoriesSource = fs.readFileSync(path.join(root, 'src', 'pages', 'categories', 'index.vue'), 'utf8');
  assert.match(categoriesSource, /class="subcategories"[\s\S]*mode="aspectFill"/, 'Categories preview cards keep full-bleed aspectFill without edge margins');

  const detailSource = fs.readFileSync(path.join(root, 'src', 'pages', 'product', 'index.vue'), 'utf8');
  assert.match(detailSource, /createSelectorQuery\(\)/, 'Detail stage must measure real rendered .product-stage width');
  assert.match(detailSource, /\.select\('\.product-stage'\)\.boundingClientRect/, 'Selector query must target .product-stage rect');
  assert.match(detailSource, /resolvePrimaryStageSize/, 'Detail stage must lock height to primary photo to avoid swipe jumps');
  assert.match(detailSource, /class="product-stage" :style="stageStyle"/, 'Detail stage must bind adaptive height style');
  assert.match(detailSource, /class="detail-gallery" :style="stageStyle"/, 'Detail swiper must match adaptive stage height');
  assert.match(detailSource, /@load="onStageImageLoad\(photo\.url, \$event\)"/, 'Detail stage must measure natural image dimensions on load');
  assert.match(detailSource, /class="detail-image"[\s\S]*mode="aspectFit"/, 'Detail stage image must stay aspectFit');
  assert.match(detailSource, /class="thumbnail-image"[\s\S]*mode="aspectFill"/, 'Compact thumbnails keep aspectFill');
});
