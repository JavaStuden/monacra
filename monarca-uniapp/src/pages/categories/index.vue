<template>
  <AppShell :key="state.language" :title="t('discoverCategories')" active="categories" edge departments search-entry>
    <view class="category-tiles">
      <button v-for="category in categories" :key="category.id" :class="{ selected: active === category.id }" @click="active = category.id">
        <LineIcon :name="category.icon" :size="34" />
        <text class="category-name">{{ t(category.id) }}</text>
        <text class="muted">{{ complete ? `${counts.get(category.id) || 0} ${t('pieces')}` : '…' }}</text>
      </button>
      <button @click="go('catalog')">
        <LineIcon name="star" :size="34" />
        <text class="category-name">{{ t('browseEdit') }}</text>
        <text class="muted">{{ t('selectedProducts') }}</text>
      </button>
      <button @click="go('catalog', { offers: 1 })">
        <LineIcon name="tag" :size="34" />
        <text class="category-name">{{ t('offers') }}</text>
        <text class="muted">{{ text('أسعار مختارة', 'Selected prices') }}</text>
      </button>
    </view>
    <view class="category-panel">
      <view class="section-head">
        <view><text class="section-title">{{ t('shopCategory') }} {{ t(active) }}</text><text class="muted">{{ t('chooseType') }}</text></view>
        <button class="text-button" @click="go('catalog', { category: active })">{{ t('viewAll') }}<LineIcon name="arrow" :size="15" :mirror="state.language === 'en'" /></button>
      </view>
      <view v-if="subcategories.length" class="subcategories">
        <button v-for="item in subcategories" :key="item.id" @click="go('catalog', { category: active, sub: item.id })">
          <image :src="cover(item.sample)" mode="aspectFill" lazy-load />
          <text>{{ subName(item.id) }}</text>
          <text v-if="complete" class="subcategory-count">{{ item.count }} {{ t('pieces') }}</text>
        </button>
      </view>
      <view v-else-if="activeCategoryProducts.length" class="subcategories">
        <button v-for="item in activeCategoryProducts.slice(0, 6)" :key="item.id" @click="go('product', { id: item.id })">
          <image :src="cover(item)" mode="aspectFill" lazy-load />
          <text>{{ productName(samples.get(item.id) || item) }}</text>
        </button>
      </view>
      <EmptyState v-else-if="complete && !failed" :title="t('departmentEmpty')" :note="t('departmentEmptyNote')" />
      <text v-if="loading" class="muted">{{ t('loading') }}</text>
      <button v-if="failed" class="secondary" @click="refresh(true)">{{ t('retry') }}</button>
    </view>
    <view v-if="state.department === 'women'" class="category-curation"><view><text class="section-title">{{ t('curation') }}</text><text class="muted">{{ t('curationNote') }}</text><button class="text-button" @click="go('catalog')">{{ t('shop') }}</button></view><image src="/static/products/0.jpg" mode="aspectFill" /></view>
  </AppShell>
</template>
<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { onLoad, onPullDownRefresh } from '@dcloudio/uni-app';
import { useCatalogRefresh } from '../../use-catalog-refresh.js';
import AppShell from '../../components/AppShell.vue';
import LineIcon from '../../components/LineIcon.vue';
import EmptyState from '../../components/EmptyState.vue';
import { state, go, refreshProducts, refreshCategories, browseProducts, setDepartment, rotateFeedSeed } from '../../store.js';
import { getFeedIndex, getProductRows } from '../../core/catalog-data.js';
import { t, text, productName } from '../../i18n.js';
import { availableSubcategories, formatSubcategoryFallback } from '../../core/catalog-filter.js';
import { rankProducts, thumbnailUrl, normalizeProduct, matchesDepartment } from '../../core/commerce.js';

const active = ref('clothes');
const feedSeed = computed(() => state.feedSeed);
const categories = computed(() =>
  state.categories.map(category => ({
    id: category.id,
    icon: ({ clothes: 'clothes', bags: 'bag', shoes: 'shoes', accessories: 'accessories' })[category.id] || 'tag'
  }))
);
const overview = shallowRef(null);
const samples = shallowRef(new Map());
const loading = ref(false);
const failed = ref(false);
const complete = computed(() => overview.value?.department === state.department);
const rows = computed(() => complete.value ? overview.value.index.rows : browseProducts());
const cover = item => thumbnailUrl(samples.value.get(item.id)?.images[0] || item.images?.[0] || '/static/product-placeholder.png');
const counts = computed(() => {
  const totals = new Map();
  for (const product of rows.value) {
    totals.set(product.category, (totals.get(product.category) || 0) + 1);
  }
  return totals;
});
const rankedProducts = computed(() => rankProducts(rows.value, feedSeed.value));
const activeCategoryProducts = computed(() => rankedProducts.value.filter(p => p.category === active.value));
const subcategories = computed(() => availableSubcategories(activeCategoryProducts.value, active.value));
const subName = id => {
  if (!id) return '';
  const translated = t(id);
  return translated === id ? formatSubcategoryFallback(id) : translated;
};

onLoad(options => {
  if (['women', 'men', 'kids'].includes(options.gender) && options.gender !== state.department) setDepartment(options.gender);
});

let generation = 0;
async function refresh(force = false) {
  const token = ++generation;
  const department = state.department;
  loading.value = true;
  failed.value = false;
  refreshCategories();
  try {
    let index = await getFeedIndex(department, force);
    if (token !== generation || department !== state.department) return;
    if (index.rows.length && !('category' in index.rows[0])) {
      await refreshProducts();
      if (token !== generation || department !== state.department) return;
      index = { rows: browseProducts(), legacy: true };
    }
    overview.value = { department, index };
    if (!state.categories.some(category => category.id === active.value)) {
      active.value = state.categories[0]?.id || 'clothes';
    }
    const examples = subcategories.value.length
      ? subcategories.value.map(item => item.sample)
      : activeCategoryProducts.value.slice(0, 6);
    const details = await getProductRows(examples.map(item => item.id), index, true);
    if (token !== generation || department !== state.department) return;
    samples.value = new Map(details.filter(item => matchesDepartment(item, department))
      .map(item => [item.id, item.images ? item : normalizeProduct(item)]));
  } catch {
    if (token === generation) failed.value = true;
  } finally {
    if (token === generation) loading.value = false;
  }
}
watch(active, () => { if (complete.value) refresh(); });
useCatalogRefresh(refresh, () => failed.value);
onPullDownRefresh(() => {
  rotateFeedSeed();
  refresh(true).finally(() => uni.stopPullDownRefresh());
});
</script>
