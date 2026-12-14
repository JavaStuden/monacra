<template>
  <AppShell :key="state.language" :title="t('search')" departments>
    <text class="eyebrow">THE SEARCH EDIT</text>
    <text class="section-title">{{ t('categoryIntro') }}</text>

    <view class="search-box">
      <LineIcon name="search" :size="21" />
      <input
        v-model="query"
        :placeholder="t('search')"
        :aria-label="t('search')"
        confirm-type="search"
        @confirm="search()"
      />
      <button v-if="query" :aria-label="t('clearHistory')" @click="query = ''"><LineIcon name="close" :size="16" /></button>
      <button :aria-label="t('search')" @click="search()"><LineIcon name="arrow" :mirror="state.language === 'en'" /></button>
    </view>

    <view v-if="trimmedQuery" class="search-suggestions">
      <text class="search-suggest-head">
        {{ suggestions.length ? `${t('matchingPieces')} (${suggestions.length})` : t('noFilterResults') }}
      </text>
      <button
        v-for="item in suggestions"
        :key="item.id"
        class="search-suggest-item"
        @click="openProduct(item.id)"
      >
        <image :src="item.images[0]" mode="aspectFill" />
        <view class="search-suggest-body">
          <text class="search-suggest-name">{{ productName(item) }}</text>
          <text class="search-suggest-price ltr">{{ money(item.price) }}</text>
        </view>
        <LineIcon name="arrow" :size="15" :mirror="state.language === 'en'" />
      </button>
      <button class="search-suggest-item" @click="search()">
        <LineIcon name="search" :size="18" />
        <view class="search-suggest-body">
          <text class="search-suggest-name">{{ t('viewAll') }}: “{{ trimmedQuery }}”</text>
        </view>
        <LineIcon name="arrow" :size="15" :mirror="state.language === 'en'" />
      </button>
    </view>

    <template v-if="state.searchHistory.length">
      <view class="search-section-head">
        <text class="section-title">{{ t('recentSearches') }}</text>
        <button class="text-button" @click="clearSearchHistory">{{ t('clearHistory') }}</button>
      </view>
      <view class="chips">
        <button v-for="term in state.searchHistory" :key="term" class="chip" @click="search(term)">
          {{ term }}
        </button>
      </view>
    </template>

    <RoundCategories class="search-categories" />

    <view class="search-section-head">
      <text class="section-title">{{ t('popularSearches') }}</text>
    </view>
    <button
      v-for="item in quickTerms"
      :key="item.key"
      class="menu-row"
      @click="openQuickTerm(item)"
    >
      <LineIcon name="clock" :size="19" />
      <text>{{ item.label }}</text>
      <LineIcon name="arrow" :size="16" :mirror="state.language === 'en'" />
    </button>
  </AppShell>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onLoad, onShow } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import LineIcon from '../../components/LineIcon.vue';
import RoundCategories from '../../components/RoundCategories.vue';
import { state, go, setDepartment, refreshProducts, browseProducts, addSearchHistory, clearSearchHistory } from '../../store.js';
import { t, productName, money } from '../../i18n.js';
import { availableSubcategories, filterCatalogProducts, formatSubcategoryFallback } from '../../core/catalog-filter.js';

const query = ref('');
const trimmedQuery = computed(() => query.value.trim());

const suggestions = computed(() => {
  if (!trimmedQuery.value) return [];
  return filterCatalogProducts(browseProducts(), {
    query: trimmedQuery.value,
    categories: state.categories
  }).slice(0, 5);
});

const quickTerms = computed(() => {
  const deptProducts = browseProducts();
  const terms = [];
  for (const cat of state.categories) {
    const subs = availableSubcategories(deptProducts, cat.id);
    for (const subItem of subs.slice(0, 3)) {
      const translated = t(subItem.id);
      const label = translated === subItem.id ? formatSubcategoryFallback(subItem.id) : translated;
      terms.push({ key: `${cat.id}:${subItem.id}`, category: cat.id, sub: subItem.id, label });
    }
  }
  if (terms.length) return terms.slice(0, 8);
  return state.categories
    .filter(cat => deptProducts.some(p => p.category === cat.id))
    .map(cat => ({ key: cat.id, category: cat.id, sub: '', label: t(cat.id) }));
});

function search(customTerm) {
  const term = String(customTerm ?? query.value).trim();
  if (term) addSearchHistory(term);
  go('catalog', term ? { q: term } : {});
}

function openProduct(id) {
  if (trimmedQuery.value) addSearchHistory(trimmedQuery.value);
  go('product', { id });
}

function openQuickTerm(item) {
  if (item.sub) go('catalog', { category: item.category, sub: item.sub });
  else go('catalog', { category: item.category });
}

onLoad(options => {
  if (['women', 'men'].includes(options.gender) && options.gender !== state.department) setDepartment(options.gender);
});

onShow(() => {
  refreshProducts().catch(() => {});
});
</script>
