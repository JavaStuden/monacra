import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeProduct } from '../src/core/commerce.js';
import {
  cartLineStockLimit,
  canIncreaseCartLine,
  updateCartLineQty,
  toggleCartLineSelected,
  removeCartLine,
  cartLineThumbnail,
  cartLineSubtotal,
  cartLineInvalid,
  replaceCartLineVariant
} from '../src/core/cart.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');
const img = n => `/api/v1/product-images/12345678-1234-1234-1234-123456789ab${n}.png`;

function variantProduct() {
  return normalizeProduct({
    id: 42,
    name: 'فستان طويل من الحرير الفاخر للمناسبات المسائية الراقية',
    enName: 'Luxury Silk Evening Dress Extended Edition',
    price: 48.5,
    oldPrice: 65,
    colors: 'black,cream',
    sizes: 'M,L',
    stock: 10,
    fulfillmentSource: 'iraq',
    imageUrls: [img(1), img(2), img(3)],
    imageColors: { [img(1)]: 'black', [img(2)]: 'cream' },
    variantStock: {
      'black|M': 2,
      'black|L': 0,
      'cream|M': 1,
      'cream|L': 4
    }
  });
}

test('Cart quantity limits follow selected colour x size variantStock independently', () => {
  const product = variantProduct();
  const blackM = { productId: 42, color: 'black', size: 'M', qty: 1, selected: true };
  const creamL = { productId: 42, color: 'cream', size: 'L', qty: 1, selected: true };
  const blackL = { productId: 42, color: 'black', size: 'L', qty: 1, selected: true };

  assert.equal(cartLineStockLimit(product, blackM), 2);
  assert.equal(cartLineStockLimit(product, creamL), 4);
  assert.equal(cartLineStockLimit(product, blackL), 0);
  assert.equal(canIncreaseCartLine(product, blackM), true);
  assert.equal(canIncreaseCartLine(product, { ...blackM, qty: 2 }), false);
  assert.equal(canIncreaseCartLine(product, { ...creamL, qty: 3 }), true);
  assert.equal(cartLineInvalid(product, blackL), true);
  assert.equal(cartLineInvalid(product, { ...blackM, qty: 3 }), true);
  assert.equal(cartLineInvalid(product, blackM), false);
});

test('Two variants of the same product adjust quantity, toggle selection, and remove independently', () => {
  const product = variantProduct();
  let cart = [
    { productId: 42, color: 'black', size: 'M', qty: 1, selected: true },
    { productId: 42, color: 'cream', size: 'L', qty: 2, selected: true }
  ];

  // Increase black|M from 1 -> 2 (at stock limit), cream|L stays 2
  let step = updateCartLineQty(cart, cart[0], 1, product);
  assert.equal(step.changed, true);
  cart = step.cart;
  assert.equal(cart[0].qty, 2);
  assert.equal(cart[1].qty, 2);

  // Trying to increase black|M past its limit (2) is rejected; cream|L unaffected
  step = updateCartLineQty(cart, cart[0], 1, product);
  assert.equal(step.changed, false);
  assert.equal(cart[0].qty, 2);
  assert.equal(cart[1].qty, 2);

  // Increase cream|L from 2 -> 3 while black|M stays 2
  step = updateCartLineQty(cart, cart[1], 1, product);
  assert.equal(step.changed, true);
  cart = step.cart;
  assert.equal(cart[0].qty, 2);
  assert.equal(cart[1].qty, 3);

  // Uncheck black|M; cream|L remains selected
  cart = toggleCartLineSelected(cart, cart[0], false);
  assert.equal(cart[0].selected, false);
  assert.equal(cart[1].selected, true);

  // Remove black|M; cream|L remains intact with qty 3 and selected true
  cart = removeCartLine(cart, cart[0]);
  assert.equal(cart.length, 1);
  assert.deepEqual(cart[0], { productId: 42, color: 'cream', size: 'L', qty: 3, selected: true });
});

test('Cart thumbnails match variant colour and subtotals round cleanly in USD', () => {
  const product = variantProduct();
  const blackM = { productId: 42, color: 'black', size: 'M', qty: 2 };
  const creamL = { productId: 42, color: 'cream', size: 'L', qty: 3 };

  assert.equal(cartLineThumbnail(product, blackM), product.images[0]);
  assert.equal(cartLineThumbnail(product, creamL), product.images[1]);
  assert.equal(cartLineThumbnail(undefined, blackM), '/static/product-placeholder.png');

  assert.equal(cartLineSubtotal(product, blackM), 97);
  assert.equal(cartLineSubtotal(product, creamL), 145.5);
});

test('Cart variant edits replace the line in place and merge duplicate variants safely', () => {
  const product = variantProduct();
  const current = { productId: 42, color: 'black', size: 'M', qty: 1, selected: true };
  const other = { productId: 42, color: 'cream', size: 'L', qty: 2, selected: false };
  const replaced = replaceCartLineVariant([current], current, { color: 'cream', size: 'L' }, product);
  assert.deepEqual(replaced, [{ productId: 42, color: 'cream', size: 'L', qty: 1, selected: true }]);

  const merged = replaceCartLineVariant([current, other], current, { color: 'cream', size: 'L' }, product);
  assert.deepEqual(merged, [{ productId: 42, color: 'cream', size: 'L', qty: 3, selected: true }]);

  assert.equal(replaceCartLineVariant([current], current, { color: 'black', size: 'L' }, product), null);
});

test('Legacy products without variantStock respect stock and unavailableSize in cart', () => {
  const legacy = normalizeProduct({
    id: 43,
    colors: 'brown',
    sizes: '38,39',
    unavailableSize: '39',
    price: 75,
    stock: 3
  });
  assert.equal(cartLineStockLimit(legacy, { productId: 43, color: 'brown', size: '38', qty: 1 }), 3);
  assert.equal(cartLineStockLimit(legacy, { productId: 43, color: 'brown', size: '39', qty: 1 }), 0);
  assert.equal(cartLineStockLimit(legacy, { productId: 43, color: 'red', size: '38', qty: 1 }), 0);
});

test('Cart can reduce a quantity that exceeds newly reduced stock', () => {
  const product = variantProduct();
  const other = { productId: 42, color: 'cream', size: 'L', qty: 2, selected: true };
  let line = { productId: 42, color: 'black', size: 'M', qty: 5, selected: true };
  for (const qty of [4, 3, 2]) {
    const result = updateCartLineQty([line, other], line, -1, product);
    assert.equal(result.changed, true);
    assert.equal(result.cart[0].qty, qty);
    assert.equal(result.cart[1], other);
    line = result.cart[0];
  }
  assert.equal(cartLineInvalid(product, line), false);
  assert.equal(updateCartLineQty([line], line, 1, product).changed, false);
});

test('Product page routes combined purchase through the cart when other lines already exist', () => {
  const productPage = fs.readFileSync(path.join(root, 'src', 'pages', 'product', 'index.vue'), 'utf8');
  assert.match(productPage, /if \(buy\) \{\s*if \(state\.cart\.length\)/);
  assert.match(productPage, /validateVariant\(product\.value, \{ \.\.\.line, qty: line\.qty \+ \(existing\?\.qty \|\| 0\) \}\)/);
  assert.match(productPage, /addCart\(line\);\s*go\('cart'\);\s*return;/);
  assert.match(productPage, /monarca-buy-now/);
});

test('ProductCard, Home feed, and Website cart uphold Round 3 contracts', () => {
  const cardVue = fs.readFileSync(path.join(root, 'src', 'components', 'ProductCard.vue'), 'utf8');
  assert.equal(/lazy-load/.test(cardVue), true);
  assert.equal(/@error="imageFailed = true"/.test(cardVue), true);
  assert.equal(/discountPercent/.test(cardVue), true);
  assert.equal(/productHasStock/.test(cardVue), true);
  assert.ok(cardVue.indexOf('class="product-name"') < cardVue.indexOf('class="prices"'), 'Name before price');
  assert.ok(cardVue.indexOf('class="prices"') < cardVue.indexOf('class="fulfillment-tag"'), 'Price before fulfillment tag');

  const homeVue = fs.readFileSync(path.join(root, 'src', 'pages', 'home', 'index.vue'), 'utf8');
  assert.equal(/<RoundCategories/.test(homeVue), true, 'Boss rotating category circles must stay');
  assert.equal(/onReachBottom\(loadMore\)/.test(homeVue), true, 'Continuous feed loading must stay');

  const webApp = fs.readFileSync(path.join(repoRoot, 'monarca-mobile-app', 'www', 'app.js'), 'utf8');
  assert.equal(/variantStockFor\(product\(l\.id\),l\.color,l\.size\)/.test(webApp), true, 'Website qty-plus must use variantStock');
  assert.equal(/cardDiscountPercent/.test(webApp), true);

  const webCheckout = fs.readFileSync(path.join(repoRoot, 'monarca-mobile-app', 'www', 'checkout-v4.js'), 'utf8');
  assert.equal(/'qty-plus':el=>/.test(webCheckout), true, 'Checkout plugin must enforce variantStock on qty-plus');
  assert.equal(/cartLineImageUrl/.test(webCheckout), true);
});
