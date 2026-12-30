import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

test('Feed ranking combines a visit seed with freshness, paid sales, and aggregate views', () => {
  const commerce = read('../src/core/commerce.js');
  const home = read('../src/pages/home/index.vue');
  const categories = read('../src/pages/categories/index.vue');
  const catalog = read('../src/pages/catalog/index.vue');

  assert.match(commerce, /createdAt \|\| product\?\.updatedAt/);
  assert.match(commerce, /salesCount/);
  assert.match(commerce, /viewCount/);
  assert.match(home, /onPullDownRefresh/);
  assert.match(categories, /onPullDownRefresh/);
  assert.match(catalog, /onPullDownRefresh/);
  assert.match(home, /useHomeFeed\(\)/);
  assert.match(read('../src/home-feed.js'), /filterHomeProducts\(nextIndex\.rows, department, 'all', seed\)/);
  assert.match(categories, /rankProducts\(rows\.value, feedSeed\.value\)/);
  assert.match(catalog, /feedSeed: feedSeed\.value/);
});

test('Product view reporting is anonymously aggregated and locally throttled', () => {
  const store = read('../src/store.js');
  const api = read('../src/api.js');
  const controller = read('../../monarca-server/src/main/java/com/monarca/controller/api/ApiController.java');
  const service = read('../../monarca-server/src/main/java/com/monarca/service/ProductService.java');
  const entity = read('../../monarca-server/src/main/java/com/monarca/entity/Product.java');
  const repository = read('../../monarca-server/src/main/java/com/monarca/repository/OrderItemRepository.java');

  assert.match(store, /now - lastView < 86400000/);
  assert.match(api, /productView: id => request\(`\/products\/\$\{encodeURIComponent\(id\)\}\/view`, 'POST'\)/);
  assert.match(controller, /@PostMapping\("\/products\/\{id\}\/view"\)/);
  assert.match(controller, /recordProductView\(@PathVariable Long id\)/);
  assert.match(service, /productRepository\.incrementViewCount\(id\)/);
  assert.match(entity, /@JsonIgnore\s+@Column\s+private Long viewCount/);
  assert.match(repository, /purchaseOrder\.paymentStatus = 'paid'/);
  assert.doesNotMatch(controller.slice(controller.indexOf('recordProductView'), controller.indexOf('@PostMapping("/checkout/quote")')), /customer|phone|address/i);
});

test('Store privacy notices explain ranking inputs and optional Meta sharing', () => {
  const policy = JSON.parse(read('../src/data/policies.json'));
  const english = policy.en.privacy.sections.join(' ');
  const website = read('../../monarca-mobile-app/www/privacy.html');

  assert.match(english, /aggregate product detail views and paid order quantities/);
  assert.match(english, /automatically send basic events to Meta/);
  assert.match(english, /does not require tracking permission/);
  assert.match(website, /aggregate product detail views and paid order quantities/);
  assert.match(website, /automatically send basic events to Meta/);
});
