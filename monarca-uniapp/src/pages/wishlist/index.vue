<template>
  <AppShell :key="state.language" :title="t('wishlist')" active="wishlist">
    <text v-if="failed" class="error">{{ t('network') }}</text>
    <view class="product-grid"><ProductCard v-for="p in products" :key="p.id" :product="p" /></view>
    <text v-if="loading && !products.length" class="muted">{{ t('loading') }}</text>
    <EmptyState v-else-if="!failed && !products.length" />
  </AppShell>
</template>
<script setup>
import { computed, ref } from 'vue'; import { onShow } from '@dcloudio/uni-app'; import AppShell from '../../components/AppShell.vue'; import ProductCard from '../../components/ProductCard.vue'; import EmptyState from '../../components/EmptyState.vue';
import { state, loadProductsById } from '../../store.js'; import { t } from '../../i18n.js';
const products = computed(() => state.products.filter(p => state.wish.includes(p.id)));
const failed = ref(false);
const loading = ref(false);
onShow(async () => {
  loading.value = true;
  failed.value = false;
  try { await loadProductsById(state.wish); }
  catch { failed.value = true; }
  finally { loading.value = false; }
});
</script>
