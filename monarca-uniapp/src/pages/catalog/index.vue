<template>
  <AppShell :key="state.language" :title="query.trim() ? t('matchingPieces') : t('catalog')" action="" active="categories" departments>
    <template #beforeDepartments>
      <ProductSearchBar v-model="query" @submit="commitSearchHistory" />
    </template>
    <view class="catalog-intro">
      <text class="section-title">{{ source === 'iraq' ? t('readySource') : source === 'china' ? t('intlSource') : offers ? t('offers') : category === 'all' ? t('catalog') : t(category) }}</text>
      <text v-if="loading" class="muted">{{ t('loading') }}</text>
      <text v-else-if="!catalogError" class="muted">{{ products.length }} {{ t('pieces') }} · {{ t('selectedProducts') }}</text>
    </view>

    <view class="home-source-bar catalog-source-bar">
      <view class="home-source-tabs">
        <button :class="{ active: !source }" @click="source = ''"><text class="home-source-label">{{ t('all') }}</text></button>
        <button :class="{ active: source === 'iraq' }" @click="source = 'iraq'"><LineIcon name="box" :size="15" /><text class="home-source-label">{{ t('readySource') }}</text></button>
        <button :class="{ active: source === 'china' }" @click="source = 'china'"><LineIcon name="globe" :size="15" /><text class="home-source-label">{{ t('intlSource') }}</text></button>
      </view>
    </view>

    <view class="chips">
      <button
        v-for="c in categories"
        :key="c"
        class="chip"
        :class="{ selected: category === c }"
        @click="selectCategory(c)"
      >
        {{ t(c) }}
      </button>
    </view>

    <scroll-view
      v-if="category !== 'all' && subcategoryOptions.length"
      class="catalog-subcategories"
      scroll-x
      :show-scrollbar="false"
    >
      <view class="chips catalog-subcategory-chips">
        <button class="chip" :class="{ selected: !sub }" @click="sub = ''">{{ t('all') }}</button>
        <button
          v-for="item in subcategoryOptions"
          :key="item.id"
          class="chip"
          :class="{ selected: sub === item.id }"
          @click="sub = item.id"
        >
          <text>{{ subcategoryName(item.id) }}</text>
          <text v-if="complete" class="chip-count ltr">{{ item.count }}</text>
        </button>
      </view>
    </scroll-view>

    <view class="catalog-toolbar">
      <scroll-view class="catalog-toolbar-scroll" scroll-x :show-scrollbar="false">
        <view class="catalog-toolbar-pills">
          <button class="toolbar-pill" :class="{ active: sort === 0 }" @click="sort = 0">{{ t('newest') }}</button>
          <button class="toolbar-pill" :class="{ active: sort === 1 || sort === 2 }" @click="togglePriceSort">
            {{ sort === 2 ? t('priceHigh') : t('priceLow') }}
          </button>
          <button class="toolbar-pill" :class="{ active: inStockOnly }" @click="inStockOnly = !inStockOnly">
            {{ t('inStockOnly') }}
          </button>
        </view>
      </scroll-view>
      <button class="filter-trigger" :class="{ active: sheetFilterCount > 0 }" @click="filterOpen = true">
        <LineIcon name="filter" :size="15" />
        <text>{{ t('filters') }}</text>
        <text v-if="sheetFilterCount > 0" class="filter-badge ltr">{{ sheetFilterCount }}</text>
      </button>
    </view>

    <text v-if="!priceRangeValid" class="catalog-filter-error">{{ t('priceRangeInvalid') }}</text>

    <view v-if="activeFilterTags.length" class="catalog-active-filters">
      <button
        v-for="tag in activeFilterTags"
        :key="tag.key"
        class="active-filter-tag"
        @click="removeFilter(tag.key)"
      >
        <text v-if="tag.prefix">{{ tag.prefix }}</text>
        <text :class="{ ltr: tag.ltr }">{{ tag.value }}</text>
        <LineIcon name="close" :size="12" />
      </button>
      <button class="active-filter-clear" @click="clearAllFilters">{{ t('resetAll') }}</button>
    </view>

    <view v-if="catalogError" :class="visibleProducts.length ? 'muted' : 'error'">
      <text v-if="!visibleProducts.length">{{ t('network') }}</text>
      <button class="text-button" @click="refresh(true)">{{ t('retry') }}</button>
    </view>
    <view v-if="!visibleProducts.length && (loading || !complete) && !catalogError" class="product-grid" aria-hidden="true">
      <view v-for="n in 4" :key="n" class="catalog-placeholder" />
    </view>
    <view v-else-if="!products.length && !loading && !catalogError" class="home-filter-empty">
      <EmptyState
        :title="hasAnyFilter ? t('noFilterResults') : t('empty')"
        :note="hasAnyFilter ? t('noFilterResultsNote') : ''"
      />
      <button v-if="hasAnyFilter" class="secondary home-reset-source" @click="clearAllFilters">{{ t('clearFilters') }}</button>
    </view>
    <view v-else class="product-grid"><ProductCard v-for="p in visibleProducts" :key="p.id" :product="p" /></view>
    <button v-if="visibleLimit < products.length" :disabled="fetching" class="secondary" @click="loadMore">{{ t('loadMore') }}</button>

    <view v-if="filterOpen" class="filter-sheet-mask" @click="filterOpen = false" @touchmove.stop.prevent>
      <view class="filter-sheet" @click.stop>
        <view class="filter-sheet-head">
          <text class="filter-sheet-title">{{ t('filters') }}</text>
          <button class="filter-sheet-close" :aria-label="t('cancel')" @click="filterOpen = false">
            <LineIcon name="close" :size="18" />
          </button>
        </view>

        <scroll-view class="filter-sheet-body" scroll-y @touchmove.stop>
          <view class="filter-sheet-content">
            <view v-if="category !== 'all' && subcategoryOptions.length">
              <text class="filter-group-title">{{ t('subcategory') }}</text>
              <view class="filter-chip-group">
                <button class="filter-chip" :class="{ selected: !sub }" @click="sub = ''">{{ t('all') }}</button>
                <button
                  v-for="item in subcategoryOptions"
                  :key="item.id"
                  class="filter-chip"
                  :class="{ selected: sub === item.id }"
                  @click="sub = sub === item.id ? '' : item.id"
                >
                  {{ subcategoryName(item.id) }}
                </button>
              </view>
            </view>

            <view>
              <text class="filter-group-title">{{ t('sourceLabel') }}</text>
              <view class="filter-chip-group">
                <button class="filter-chip" :class="{ selected: !source }" @click="source = ''">{{ t('all') }}</button>
                <button class="filter-chip" :class="{ selected: source === 'iraq' }" @click="source = 'iraq'">{{ t('readySource') }}</button>
                <button class="filter-chip" :class="{ selected: source === 'china' }" @click="source = 'china'">{{ t('intlSource') }}</button>
              </view>
            </view>

            <button class="filter-toggle-row" @click="inStockOnly = !inStockOnly">
              <text>{{ t('inStockOnly') }}</text>
              <view class="filter-toggle-pill" :class="{ on: inStockOnly }">
                <view class="filter-toggle-knob" />
              </view>
            </button>

            <view v-if="sizeOptions.length">
              <text class="filter-group-title">{{ t('size') }}</text>
              <view class="filter-chip-group">
                <button class="filter-chip" :class="{ selected: !selectedSize }" @click="selectedSize = ''">{{ t('anySize') }}</button>
                <button
                  v-for="size in sizeOptions"
                  :key="size"
                  class="filter-chip ltr"
                  :class="{ selected: selectedSize === size }"
                  @click="selectedSize = selectedSize === size ? '' : size"
                >
                  {{ sizeName(size, state.language === 'en') }}
                </button>
              </view>
            </view>

            <view v-if="colorOptions.length">
              <text class="filter-group-title">{{ t('color') }}</text>
              <view class="filter-chip-group">
                <button class="filter-chip" :class="{ selected: !selectedColor }" @click="selectedColor = ''">{{ t('anyColor') }}</button>
                <button
                  v-for="color in colorOptions"
                  :key="color"
                  class="filter-chip"
                  :class="{ selected: selectedColor === color }"
                  @click="selectedColor = selectedColor === color ? '' : color"
                >
                  <view class="filter-color-dot" :style="{ backgroundColor: colorSwatch(color) }" />
                  <text>{{ colorName(color) }}</text>
                </button>
              </view>
            </view>

            <view>
              <text class="filter-group-title">{{ t('priceRange') }}</text>
              <view class="filter-price-row">
                <input v-model="minPrice" type="digit" :placeholder="t('minPrice')" />
                <text class="filter-price-sep">–</text>
                <input v-model="maxPrice" type="digit" :placeholder="t('maxPrice')" />
              </view>
              <view class="filter-quick-prices">
                <button class="filter-chip" :class="{ selected: minPrice === '' && maxPrice === '50' }" @click="setPricePreset('', '50')">
                  <text>{{ t('priceToPrefix') }}</text>
                  <text class="ltr">50 USD</text>
                </button>
                <button class="filter-chip ltr" :class="{ selected: minPrice === '50' && maxPrice === '100' }" @click="setPricePreset('50', '100')">50 – 100 USD</button>
                <button class="filter-chip ltr" :class="{ selected: minPrice === '100' && maxPrice === '' }" @click="setPricePreset('100', '')">100+ USD</button>
              </view>
              <text v-if="!priceRangeValid" class="catalog-filter-error">{{ t('priceRangeInvalid') }}</text>
            </view>
          </view>
        </scroll-view>

        <view class="filter-sheet-footer">
          <button class="secondary" @click="clearSheetFilters">{{ t('clearFilters') }}</button>
          <button class="primary" :disabled="!priceRangeValid" @click="filterOpen = false">
            {{ t('applyFilters') }} ({{ products.length }})
          </button>
        </view>
      </view>
    </view>
  </AppShell>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { onLoad, onBackPress, onHide, onShow, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app';
import { useCatalogRefresh } from '../../use-catalog-refresh.js';
import AppShell from '../../components/AppShell.vue';
import ProductSearchBar from '../../components/ProductSearchBar.vue';
import ProductCard from '../../components/ProductCard.vue';
import EmptyState from '../../components/EmptyState.vue';
import LineIcon from '../../components/LineIcon.vue';
import { state, refreshProducts, stopListing, browseProducts, listingKey, setDepartment, addSearchHistory, rotateFeedSeed } from '../../store.js';
import { t, colorName, colorSwatch, money } from '../../i18n.js';
import { getFeedIndex, getProductRows } from '../../core/catalog-data.js';
import { HOME_BATCH_SIZE, sizeName, normalizeProduct, matchesDepartment } from '../../core/commerce.js';
import {
  normalizeSubcategoryId,
  formatSubcategoryFallback,
  parsePriceInput,
  isPriceRangeValid,
  availableSubcategories,
  availableSizes,
  availableColors,
  filterCatalogProducts,
  countSheetFilters
} from '../../core/catalog-filter.js';

const query = ref('');
const category = ref('all');
const sort = ref(0);
const source = ref('');
const sub = ref('');
const offers = ref(false);
const selectedSize = ref('');
const selectedColor = ref('');
const minPrice = ref('');
const maxPrice = ref('');
const inStockOnly = ref(false);
const filterOpen = ref(false);
const feedSeed = computed(() => state.feedSeed);

const categories = computed(() => ['all', ...state.categories.map(item => item.id)]);

watch(() => state.department, () => {
  cards.value = [];
  index.value = null;
  sub.value = '';
  selectedSize.value = '';
  selectedColor.value = '';
});

// Category browsing only needs a page of cards. Rich filters need the entire selected scope.
const index = shallowRef(null);
const cards = shallowRef([]);
const normalizedCards = new WeakMap();
function cardForRow(row) {
  if (!normalizedCards.has(row)) normalizedCards.set(row, normalizeProduct(row));
  return normalizedCards.get(row);
}
const fetching = ref(false);
const problem = ref('');
const detailed = computed(() => Boolean(query.value.trim() || offers.value || sort.value || inStockOnly.value ||
  filterOpen.value || selectedSize.value || selectedColor.value || minPrice.value || maxPrice.value));
const indexed = computed(() => !detailed.value && index.value?.department === state.department && index.value.supported);
const departmentProducts = computed(() => indexed.value ? index.value.feed.rows : browseProducts(category.value));
const complete = computed(() => indexed.value || Boolean(state.listings[listingKey(category.value)]));
const loading = computed(() => fetching.value || (!indexed.value && state.loading));
const catalogError = computed(() => problem.value || (!indexed.value && state.catalogError));

const subcategoryOptions = computed(() =>
  availableSubcategories(departmentProducts.value, category.value, {
    source: source.value,
    offers: offers.value
  })
);

watch([subcategoryOptions, loading], ([options, busy]) => {
  if (!busy && !catalogError.value && complete.value && sub.value && !options.some(item => item.id === sub.value)) {
    sub.value = '';
  }
});

const subcategoryName = value => {
  const id = normalizeSubcategoryId(value);
  if (!id) return '';
  const translated = t(id);
  return translated === id ? formatSubcategoryFallback(id) : translated;
};

const optionScopeProducts = computed(() =>
  filterCatalogProducts(departmentProducts.value, {
    category: category.value,
    sub: sub.value,
    source: source.value,
    offers: offers.value,
    query: query.value,
    categories: state.categories
  })
);

const sizeOptions = computed(() => {
  const list = availableSizes(optionScopeProducts.value);
  return selectedSize.value && !list.includes(selectedSize.value) ? [selectedSize.value, ...list] : list;
});
const colorOptions = computed(() => {
  const list = availableColors(optionScopeProducts.value);
  return selectedColor.value && !list.includes(selectedColor.value) ? [selectedColor.value, ...list] : list;
});

const priceRangeValid = computed(() => isPriceRangeValid(minPrice.value, maxPrice.value));

const products = computed(() =>
  filterCatalogProducts(departmentProducts.value, {
    category: category.value,
    sub: sub.value,
    source: source.value,
    offers: offers.value,
    query: query.value,
    size: selectedSize.value,
    color: selectedColor.value,
    minPrice: minPrice.value,
    maxPrice: maxPrice.value,
    inStockOnly: inStockOnly.value,
    sort: sort.value,
    feedSeed: feedSeed.value,
    categories: state.categories
  })
);

const sheetFilterCount = computed(() =>
  countSheetFilters({
    sub: sub.value,
    size: selectedSize.value,
    color: selectedColor.value,
    minPrice: minPrice.value,
    maxPrice: maxPrice.value,
    inStockOnly: inStockOnly.value,
    source: source.value
  })
);

const activeFilterTags = computed(() => {
  const tags = [];
  if (query.value.trim()) tags.push({ key: 'query', value: `“${query.value.trim()}”` });
  if (offers.value) tags.push({ key: 'offers', value: t('offers') });
  if (source.value === 'iraq') tags.push({ key: 'source', value: t('readySource') });
  if (source.value === 'china') tags.push({ key: 'source', value: t('intlSource') });
  if (sub.value) tags.push({ key: 'sub', value: subcategoryName(sub.value) });
  if (selectedSize.value) tags.push({ key: 'size', prefix: `${t('size')}:`, value: sizeName(selectedSize.value, state.language === 'en'), ltr: true });
  if (selectedColor.value) tags.push({ key: 'color', value: colorName(selectedColor.value) });
  const min = parsePriceInput(minPrice.value);
  const max = parsePriceInput(maxPrice.value);
  if (min !== null && !Number.isNaN(min)) tags.push({ key: 'minPrice', prefix: t('priceFromPrefix'), value: money(min), ltr: true });
  if (max !== null && !Number.isNaN(max)) tags.push({ key: 'maxPrice', prefix: t('priceToPrefix'), value: money(max), ltr: true });
  if (inStockOnly.value) tags.push({ key: 'inStockOnly', value: t('inStockOnly') });
  return tags;
});

const hasAnyFilter = computed(() => activeFilterTags.value.length > 0 || category.value !== 'all');

function selectCategory(value) {
  category.value = value;
  sub.value = '';
  selectedSize.value = '';
  selectedColor.value = '';
}

function togglePriceSort() {
  sort.value = sort.value === 1 ? 2 : 1;
}

function setPricePreset(min, max) {
  if (minPrice.value === min && maxPrice.value === max) {
    minPrice.value = '';
    maxPrice.value = '';
    return;
  }
  minPrice.value = min;
  maxPrice.value = max;
}

function removeFilter(key) {
  if (key === 'query') query.value = '';
  else if (key === 'offers') offers.value = false;
  else if (key === 'source') source.value = '';
  else if (key === 'sub') sub.value = '';
  else if (key === 'size') selectedSize.value = '';
  else if (key === 'color') selectedColor.value = '';
  else if (key === 'minPrice') minPrice.value = '';
  else if (key === 'maxPrice') maxPrice.value = '';
  else if (key === 'inStockOnly') inStockOnly.value = false;
}

function clearSheetFilters() {
  sub.value = '';
  source.value = '';
  selectedSize.value = '';
  selectedColor.value = '';
  minPrice.value = '';
  maxPrice.value = '';
  inStockOnly.value = false;
}

function clearAllFilters() {
  clearSheetFilters();
  offers.value = false;
  query.value = '';
}

function commitSearchHistory() {
  if (query.value.trim()) addSearchHistory(query.value.trim());
}

onBackPress(() => {
  if (filterOpen.value) {
    filterOpen.value = false;
    return true;
  }
});

let active = false;
onShow(() => { active = true; });
onHide(() => {
  active = false;
  filterOpen.value = false;
});

onLoad(options => {
  if (['women', 'men', 'kids'].includes(options.gender) && options.gender !== state.department) setDepartment(options.gender);
  if (typeof options.category === 'string' && options.category) category.value = options.category;
  if (['iraq', 'china'].includes(options.source)) source.value = options.source;
  sub.value = normalizeSubcategoryId(options.sub || '');
  offers.value = options.offers === '1';
  query.value = options.q || '';
  if (options.stock === '1') inStockOnly.value = true;
});

const visibleLimit = ref(HOME_BATCH_SIZE);
const visibleProducts = computed(() => indexed.value ? cards.value : products.value.slice(0, visibleLimit.value));
watch([query, category, source, sub, selectedSize, selectedColor, minPrice, maxPrice, inStockOnly, sort, feedSeed, () => state.department],
  () => { visibleLimit.value = HOME_BATCH_SIZE; });
function loadMore() {
  if (fetching.value || visibleLimit.value >= products.value.length) return;
  visibleLimit.value += HOME_BATCH_SIZE;
  if (indexed.value) refresh();
}
onReachBottom(loadMore);
let generation = 0;
async function refresh(force = false) {
  const token = ++generation;
  const department = state.department;
  fetching.value = true;
  problem.value = '';
  try {
    if (!detailed.value) {
      stopListing();
      const feed = await getFeedIndex(department, force);
      if (token !== generation || department !== state.department) return;
      const supported = !feed.rows.length || 'category' in feed.rows[0];
      if (index.value?.feed !== feed) index.value = { feed, department, supported };
      if (supported) {
        const ids = products.value.slice(0, visibleLimit.value).map(row => row.id);
        const rows = await getProductRows(ids, feed, true);
        if (token !== generation || department !== state.department) return;
        cards.value = rows.filter(row => matchesDepartment(row, department) &&
          (category.value === 'all' || row.category === category.value)).map(cardForRow);
        return;
      }
    }
    await refreshProducts(force, category.value);
  } catch (error) {
    if (token === generation) problem.value = error.message;
  } finally {
    if (token === generation) fetching.value = false;
  }
}
watch([category, sub, source, detailed], () => {
  cards.value = [];
  if (active) refresh();
});
useCatalogRefresh(refresh, () => catalogError.value);
onPullDownRefresh(() => {
  rotateFeedSeed();
  refresh(true).finally(() => uni.stopPullDownRefresh());
});
</script>
