import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../../monarca-mobile-app/www/app.js');
const catalog = read('../../monarca-mobile-app/www/catalog-v4.js');
const cart = read('../src/pages/cart/index.vue');

function section(source, from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return source.slice(start, end);
}

// Exercise the same browser functions used by the product route and the bag.
function detail() {
  const ui = {};
  const state = {};
  const stock = section(app, 'function variantStockFor(', 'function cardHasStock(');
  const selection = section(catalog, 'function hasColorStock(', 'function stockLabel(');
  const init = vm.runInNewContext(`${stock}
    const M = { variantStockFor };
    ${selection}
    initProduct`, { ui, S: () => state, persist() {} });
  return { ui, init };
}

test('Website selects a sellable colour and clamps quantity on size or colour change', () => {
  const { init, ui } = detail();
  const product = {
    id: 1, colors: ['black', 'white', 'red'], sizes: ['S', 'M', 'L'], stock: 8,
    variantStock: { 'black|M': 0, 'white|M': 4, 'red|S': 3, 'red|L': 1 }
  };
  assert.equal(init(product).limit, 4);
  assert.equal(ui.selectedColor, 'white');
  assert.equal(ui.selectedSize, 'M');
  ui.productQty = 4;
  ui.selectedColor = 'red';
  assert.equal(init(product).soldOut, false);
  assert.equal(ui.selectedSize, '');
  assert.equal(ui.productQty, 1);
  ui.selectedSize = 'L';
  ui.productQty = 5;
  assert.equal(init(product).limit, 1);
  assert.equal(ui.productQty, 1);
  ui.selectedColor = 'black';
  assert.equal(init(product).soldOut, true);
  assert.equal(ui.selectedSize, '');
});

test('Website distinguishes a missing matrix from zero inventory and honours unavailableSize', () => {
  const { init, ui } = detail();
  const product = { id: 2, colors: ['black'], sizes: ['S', 'M'], unavailable: 'S', stock: 5 };
  assert.equal(init(product).limit, 5);
  assert.equal(ui.selectedSize, 'M');
  product.variantStock = { 'black|S': 5 };
  assert.equal(init(product).soldOut, true);
  product.variantStock = null;
  product.stock = 0;
  assert.equal(init(product).soldOut, true);
});

test('Cart clears the previous total during refresh and discards a late quote', async () => {
  const requests = [];
  let release;
  const refreshingProducts = new Promise(resolve => { release = resolve; });
  const quote = { value: { total: 99 } }, loading = {}, error = {};
  const state = { cart: [{ qty: 1 }] };
  const update = vm.runInNewContext(
    'let sequence = 0;\n' + section(cart, 'async function update()', 'function change(') + '\nupdate',
    { quote, loading, error, state, refreshingProducts, api: {
      quote: () => new Promise(resolve => requests.push(resolve))
    } }
  );
  const first = update();
  assert.equal(loading.value, true);
  assert.equal(quote.value, null);
  assert.equal(requests.length, 0);
  release();
  await new Promise(resolve => setImmediate(resolve));
  state.cart = [{ qty: 2 }];
  const second = update();
  await new Promise(resolve => setImmediate(resolve));
  requests[1]({ total: 20 });
  await second;
  requests[0]({ total: 10 });
  await first;
  assert.equal(quote.value.total, 20);
  assert.equal(loading.value, false);
  state.cart = [];
  await update();
  assert.equal(quote.value, null);
  assert.equal(loading.value, false);
});
