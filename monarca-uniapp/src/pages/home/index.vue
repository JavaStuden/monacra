<template>
  <AppShell :key="state.language" home edge :back="false" active="home">
    <view v-if="state.department === 'women'" class="hero"><image src="/static/hero.png" class="hero-image" mode="aspectFill" /><view class="hero-copy"><text class="hero-title">{{ t('timeless') }}</text><text class="hero-note">{{ t('timelessNote') }}</text><button class="hero-cta" @click="scrollToFeed">{{ t('shopNow') }}<LineIcon name="arrow" :size="17" :mirror="state.language === 'en'" /></button></view></view>
    <view v-else class="hero hero-men"><image v-if="menCover" class="hero-men-photo" :src="menCover" mode="aspectFit" /><view class="hero-copy"><text class="hero-title">{{ t('menHero') }}</text><text class="hero-note">{{ t('menHeroNote') }}</text><button class="hero-cta" @click="scrollToFeed">{{ t('shopNow') }}<LineIcon name="arrow" :size="17" :mirror="state.language === 'en'" /></button></view></view>
    <RoundCategories />
    <view id="home-feed" class="home-products">
      <view class="section-head">
        <text class="section-title">{{ t(state.department === 'men' ? 'menCollection' : 'womenCollection') }}</text>
        <button class="text-button" @click="go('catalog', homeSource !== 'all' ? { source: homeSource } : {})">{{ t('filterSearch') }}<LineIcon name="arrow" :size="15" :mirror="state.language === 'en'" /></button>
      </view>
      <text v-if="state.loading && !state.products.length" class="muted inset">{{ t('loading') }}</text>
      <view v-if="state.catalogError" class="error network-error"><text>{{ t('network') }}</text><text class="network-detail">{{ networkNote }}</text><view class="network-actions"><button class="secondary" @click="refresh">{{ t('retry') }}</button><text class="network-type">{{ networkName }}</text></view></view>
      <view v-else-if="!state.loading && !allDepartmentProducts.length" class="department-empty"><text class="section-title">{{ t('departmentEmpty') }}</text><text>{{ t('departmentEmptyNote') }}</text></view>
      <template v-else-if="allDepartmentProducts.length">
        <view class="home-source-bar">
          <view class="home-source-tabs">
            <button class="source-tab-all" :class="{ active: homeSource === 'all' }" @click="selectSource('all')">
              <text class="home-source-label">{{ t('all') }}</text>
              <text class="home-source-count ltr">{{ formatCount(allDepartmentProducts.length) }}</text>
            </button>
            <button class="source-tab-iraq" :class="{ active: homeSource === 'iraq' }" @click="selectSource('iraq')">
              <LineIcon name="box" :size="15" />
              <text class="home-source-label">{{ t('readySource') }}</text>
              <text class="home-source-count ltr">{{ formatCount(iraqCount) }}</text>
            </button>
            <button class="source-tab-china" :class="{ active: homeSource === 'china' }" @click="selectSource('china')">
              <LineIcon name="globe" :size="15" />
              <text class="home-source-label">{{ t('intlSource') }}</text>
              <text class="home-source-count ltr">{{ formatCount(chinaCount) }}</text>
            </button>
          </view>
        </view>
        <view class="home-source-context" :class="'is-' + homeSource">
          <view class="home-source-hint">
            <LineIcon :name="homeSource === 'china' ? 'globe' : 'truck'" :size="15" />
            <text>{{ t(homeSource === 'iraq' ? 'readySourceHint' : homeSource === 'china' ? 'intlSourceHint' : 'allSourceHint') }}</text>
          </view>
          <button class="home-city-pill" @click="go('address')">
            <LineIcon name="pin" :size="13" />
            <text>{{ selectedCity }}</text>
          </button>
        </view>
        <view v-if="!filteredProducts.length" class="department-empty home-filter-empty">
          <text class="section-title">{{ t('sourceEmpty') }}</text>
          <text>{{ t('sourceEmptyNote') }}</text>
          <button class="secondary home-reset-source" @click="selectSource('all')">{{ t('showAllPieces') }}</button>
        </view>
        <template v-else>
          <view class="product-grid"><ProductCard v-for="p in visibleProducts" :key="p.id" :product="p" /></view>
          <view v-if="remainingCount > 0" class="home-feed-more home-feed-sentinel">
            <button class="secondary home-load-more-btn" @click="loadMore">{{ t('loadMore') }} (<text class="ltr">{{ formatCount(remainingCount) }}</text>)</button>
          </view>
          <view v-else class="home-feed-end">
            <LineIcon name="check" :size="15" />
            <text>{{ t('allLoaded') }} · <text class="ltr">{{ formatCount(filteredProducts.length) }}</text> {{ t('pieces') }}</text>
          </view>
        </template>
      </template>
    </view>
    <view class="benefits"><view><LineIcon name="truck" :size="21" /><text>{{ text('توصيل داخل العراق', 'Iraq delivery') }}</text></view><view><LineIcon name="card" :size="21" /><text>Visa · Mastercard</text></view><view><LineIcon name="shield" :size="21" /><text>{{ text('تسوّق بثقة', 'Shop with confidence') }}</text></view></view>
    <text class="footer-note">MONARCA · TIMELESS ELEGANCE</text>
  </AppShell>
</template>
<script setup>
import { computed, ref, watch, nextTick, getCurrentInstance, onBeforeUnmount } from 'vue';
import { onShow, onReachBottom } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import ProductCard from '../../components/ProductCard.vue';
import LineIcon from '../../components/LineIcon.vue';
import RoundCategories from '../../components/RoundCategories.vue';
import { state, go, refreshProducts, refreshNetworkStatus } from '../../store.js';
import { networkState, networkLabel } from '../../network.js';
import { t, text, formatCount } from '../../i18n.js';
import { HOME_BATCH_SIZE, filterHomeProducts, productSource } from '../../core/commerce.js';

const instance = getCurrentInstance();
const homeSource = ref('all');
const visibleLimit = ref(HOME_BATCH_SIZE);

const allDepartmentProducts = computed(() => filterHomeProducts(state.products, state.department, 'all'));
const iraqCount = computed(() => allDepartmentProducts.value.filter(p => productSource(p) === 'iraq').length);
const chinaCount = computed(() => allDepartmentProducts.value.filter(p => productSource(p) === 'china').length);
const filteredProducts = computed(() => filterHomeProducts(state.products, state.department, homeSource.value));
const visibleProducts = computed(() => filteredProducts.value.slice(0, visibleLimit.value));
const remainingCount = computed(() => Math.max(0, filteredProducts.value.length - visibleProducts.value.length));
const menCover = computed(() => allDepartmentProducts.value.find(p => p.gender === 'men')?.images[0] || allDepartmentProducts.value[0]?.images[0] || '');
const selectedCity = computed(() => state.addresses.find(a => a.id === state.selectedAddressId)?.city || text('العراق', 'Iraq'));
const networkName = computed(() => networkLabel(state.language));
const networkNote = computed(() => networkState.type === 'wifi' ? t('networkWifiNote') : t('networkMobileNote'));

watch(() => state.department, () => {
  homeSource.value = 'all';
  visibleLimit.value = HOME_BATCH_SIZE;
});

function selectSource(source) {
  homeSource.value = source;
  visibleLimit.value = HOME_BATCH_SIZE;
}

function loadMore() {
  if (remainingCount.value > 0) visibleLimit.value += HOME_BATCH_SIZE;
}

function scrollToFeed() {
  uni.pageScrollTo({ selector: '#home-feed', duration: 240, fail: () => go('catalog') });
}

let feedObserver = null;
function bindSentinelObserver() {
  if (feedObserver) { feedObserver.disconnect(); feedObserver = null; }
  if (remainingCount.value <= 0 || typeof uni === 'undefined' || typeof uni.createIntersectionObserver !== 'function') return;
  nextTick(() => {
    if (remainingCount.value <= 0) return;
    try {
      feedObserver = uni.createIntersectionObserver(instance?.proxy || undefined);
      feedObserver.relativeToViewport({ bottom: 420 }).observe('.home-feed-sentinel', res => {
        if (res && res.intersectionRatio > 0) loadMore();
      });
    } catch {}
  });
}

watch([filteredProducts, visibleLimit], bindSentinelObserver, { immediate: true });
onReachBottom(loadMore);
onBeforeUnmount(() => { if (feedObserver) { feedObserver.disconnect(); feedObserver = null; } });

function refresh() { refreshNetworkStatus(); refreshProducts().catch(() => {}); }
onShow(refresh);
</script>
