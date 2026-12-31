<template>
  <AppShell :key="state.language" :title="t('searchAction')" action="" departments>
    <template #beforeDepartments>
      <ProductSearchBar v-model="query" :autofocus="ready" @submit="search()" />
    </template>

    <button v-if="state.catalogError" class="text-button" @click="refresh(true)">{{ t('retry') }}</button>
    <view v-if="trimmedQuery" class="search-suggestions">
      <text class="search-suggest-head">
        {{ suggestions.length ? `${t('matchingPieces')} (${suggestions.length})` : state.loading ? t('loading') : state.catalogError ? t('network') : t('noFilterResults') }}
      </text>
      <button
        v-for="item in suggestions"
        :key="item.id"
        class="search-suggest-item"
        @click="openProduct(item.id)"
      >
        <image :src="thumbnailUrl(item.images[0])" mode="aspectFill" />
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

    <template v-if="!trimmedQuery">
      <view v-if="state.searchHistory.length">
        <view class="search-section-head">
          <text class="section-title">{{ t('recentSearches') }}</text>
          <button class="text-button" @click="clearSearchHistory">{{ t('clearHistory') }}</button>
        </view>
        <view class="chips">
          <button v-for="term in state.searchHistory" :key="term" class="chip" @click="search(term)">
            {{ term }}
          </button>
        </view>
      </view>

      <RoundCategories class="search-categories" />

      <view v-if="quickTerms.length" class="search-section-head">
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
      <text v-if="state.loading" class="muted">{{ t('loading') }}</text>
    </template>
  </AppShell>
</template>

<script setup>
import { computed, ref, shallowRef, watch } from 'vue';
import { onLoad, onReady } from '@dcloudio/uni-app';
import { useCatalogRefresh } from '../../use-catalog-refresh.js';
import AppShell from '../../components/AppShell.vue';
import ProductSearchBar from '../../components/ProductSearchBar.vue';
import LineIcon from '../../components/LineIcon.vue';
import RoundCategories from '../../components/RoundCategories.vue';
import { state, go, setDepartment, refreshProducts, stopListing, browseProducts, addSearchHistory, clearSearchHistory } from '../../store.js';
import { t, productName, money } from '../../i18n.js';
import { thumbnailUrl } from '../../core/commerce.js';
import { getFeedIndex } from '../../core/catalog-data.js';
import { availableSubcategories, searchSuggestions, formatSubcategoryFallback } from '../../core/catalog-filter.js';

const query = ref('');
const ready = ref(false);
onReady(() => { ready.value = true; });
const trimmedQuery = computed(() => query.value.trim());

const suggestions = computed(() => {
  if (!trimmedQuery.value) return [];
  return searchSuggestions(browseProducts(), trimmedQuery.value, state.categories);
});

const overview = shallowRef(null);
const quickTerms = computed(() => {
  const deptProducts = overview.value?.department === state.department ? overview.value.rows : browseProducts();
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
  if (!term) return;
  addSearchHistory(term);
  go('catalog', { q: term });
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
  if (['women', 'men', 'kids'].includes(options.gender) && options.gender !== state.department) setDepartment(options.gender);
});

async function refresh(force = false) {
  const department = state.department;
  if (trimmedQuery.value) return refreshProducts(force).catch(() => {});
  stopListing();
  try {
    const index = await getFeedIndex(department, force);
    if (state.department !== department || trimmedQuery.value) return;
    if (index.rows.length && !('category' in index.rows[0])) return refreshProducts().catch(() => {});
    overview.value = { department, rows: index.rows };
    state.catalogError = '';
  } catch (error) {
    if (state.department === department && !trimmedQuery.value) state.catalogError = error.message;
  }
}
watch(() => Boolean(trimmedQuery.value), () => refresh());
useCatalogRefresh(refresh);
</script>
