<template>
  <AppShell :key="state.language" :title="t('discoverCategories')" active="categories" edge departments>
    <view class="category-intro"><text class="section-title">{{ t('categoryIntro') }}</text><text class="muted">{{ t('categoryNote') }}</text></view>
    <view class="category-search"><button class="search-link" @click="go('search')"><LineIcon name="search" :size="19" /><text>{{ t('search') }}</text></button></view>
    <view class="category-tiles">
      <button v-for="category in categories" :key="category.id" :class="{ selected: active === category.id }" @click="active = category.id">
        <LineIcon :name="category.icon" :size="34" />
        <text class="category-name">{{ t(category.id) }}</text>
        <text class="muted">{{ counts(category.id) }} {{ t('pieces') }}</text>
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
          <image :src="item.sample.images[0]" mode="aspectFill" />
          <text>{{ subName(item.id) }}</text>
          <text class="subcategory-count">{{ item.count }} {{ t('pieces') }}</text>
        </button>
      </view>
      <view v-else-if="activeCategoryProducts.length" class="subcategories">
        <button v-for="item in activeCategoryProducts.slice(0, 6)" :key="item.id" @click="go('product', { id: item.id })">
          <image :src="item.images[0]" mode="aspectFill" />
          <text>{{ productName(item) }}</text>
        </button>
      </view>
      <EmptyState v-else :title="t('departmentEmpty')" :note="t('departmentEmptyNote')" />
    </view>
    <view v-if="state.department === 'women'" class="category-curation"><view><text class="section-title">{{ t('curation') }}</text><text class="muted">{{ t('curationNote') }}</text><button class="text-button" @click="go('catalog')">{{ t('shop') }}</button></view><image src="/static/products/0.jpg" mode="aspectFill" /></view>
  </AppShell>
</template>
<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import LineIcon from '../../components/LineIcon.vue';
import EmptyState from '../../components/EmptyState.vue';
import { state, go, refreshProducts, browseProducts, setDepartment } from '../../store.js';
import { t, text, productName } from '../../i18n.js';
import { availableSubcategories, formatSubcategoryFallback } from '../../core/catalog-filter.js';

const active = ref('clothes');
const categories = computed(() =>
  state.categories.map(category => ({
    id: category.id,
    icon: ({ clothes: 'clothes', bags: 'bag', shoes: 'shoes', accessories: 'accessories' })[category.id] || 'tag'
  }))
);
const counts = id => browseProducts().filter(p => p.category === id).length;
const activeCategoryProducts = computed(() => browseProducts().filter(p => p.category === active.value));
const subcategories = computed(() => availableSubcategories(browseProducts(), active.value));
const subName = id => {
  if (!id) return '';
  const translated = t(id);
  return translated === id ? formatSubcategoryFallback(id) : translated;
};

onLoad(options => {
  if (['women', 'men'].includes(options.gender) && options.gender !== state.department) setDepartment(options.gender);
});

onShow(() =>
  refreshProducts()
    .then(() => {
      if (!state.categories.some(category => category.id === active.value)) {
        active.value = state.categories[0]?.id || 'clothes';
      }
    })
    .catch(() => {})
);
</script>
