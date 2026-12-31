<template>
  <AppShell :key="state.language" home edge :back="false" active="home">
    <view class="hero hero-men">
      <swiper v-if="heroItems.length" class="hero-men-photo" :autoplay="heroItems.length > 1" circular :interval="4000" :duration="600">
        <swiper-item v-for="slide in heroItems" :key="slide.id" @click="go('product', { id: slide.id })"><image class="hero-slide-image" :src="slide.image" mode="aspectFit" /></swiper-item>
      </swiper>
      <image v-else-if="state.department === 'women'" class="hero-men-photo" src="/static/hero.png" mode="aspectFill" />
      <view class="hero-copy"><text class="hero-title">{{ state.department === 'women' ? t('timeless') : state.department === 'kids' ? t('kidsHero') : t('menHero') }}</text><text class="hero-note">{{ state.department === 'women' ? t('timelessNote') : state.department === 'kids' ? t('kidsHeroNote') : t('menHeroNote') }}</text><button class="hero-cta" @click="scrollToFeed">{{ t('shopNow') }}<LineIcon name="arrow" :size="17" :mirror="state.language === 'en'" /></button></view>
    </view>
    <RoundCategories />
    <view id="home-feed" class="home-products">
      <view class="section-head">
        <text class="section-title">{{ t(state.department === 'men' ? 'menCollection' : state.department === 'kids' ? 'kidsCollection' : 'womenCollection') }}</text>
        <button class="text-button" @click="go('catalog', homeSource !== 'all' ? { source: homeSource } : {})">{{ t('viewAll') }}<LineIcon name="arrow" :size="15" :mirror="state.language === 'en'" /></button>
      </view>
      <text v-if="loading && !visibleProducts.length" class="muted inset">{{ t('loading') }}</text>
      <view v-else-if="failed && !visibleProducts.length" class="error network-error"><text>{{ t('network') }}</text><text class="network-detail">{{ networkNote }}</text><view class="network-actions"><button class="secondary" @click="refresh(true)">{{ t('retry') }}</button><text class="network-type">{{ networkName }}</text></view><button v-if="homeSource !== 'all'" class="text-button" @click="selectSource('all')">{{ t('showAllPieces') }}</button></view>
      <view v-else-if="!allDepartmentProducts.length" class="department-empty"><text class="section-title">{{ t('departmentEmpty') }}</text><text>{{ t('departmentEmptyNote') }}</text></view>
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
          <view v-if="state.department === 'kids'" class="kids-groups" role="group">
            <button v-for="group in ['all', 'girls', 'boys', 'baby']" :key="group" :class="{ active: kidsGroup === group }" :aria-pressed="kidsGroup === group" @click="kidsGroup = group">{{ t(group === 'all' ? 'kidsAll' : group) }}</button>
          </view>
          <view class="product-grid"><ProductCard v-for="(p, index) in shownProducts" :key="p.id" :product="p" :priority="index < 4" /></view>
          <view v-if="failed" class="home-feed-more">
            <button class="secondary" @click="retry">{{ t('retry') }}</button>
          </view>
          <view v-else-if="loading || remainingCount > 0" class="home-feed-more home-feed-sentinel">
            <button class="secondary home-load-more-btn" :disabled="loading" @click="loadMore">{{ loading ? t('loading') : t('loadMore') }} <text v-if="!loading" class="ltr">({{ formatCount(remainingCount) }})</text></button>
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
import { onShow, onHide, onReachBottom, onPullDownRefresh } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import ProductCard from '../../components/ProductCard.vue';
import LineIcon from '../../components/LineIcon.vue';
import RoundCategories from '../../components/RoundCategories.vue';
import { state, go, refreshNetworkStatus, rotateFeedSeed, loadProductsById } from '../../store.js';
import { networkState, networkLabel } from '../../network.js';
import { t, text, formatCount } from '../../i18n.js';
import { useHomeFeed } from '../../home-feed.js';
import { api } from '../../api.js';
import { heroSlides } from '../../core/hero-slides.js';

const instance = getCurrentInstance();
const { homeSource, loading, failed, visibleProducts, allDepartmentProducts, filteredProducts,
  iraqCount, chinaCount, remainingCount, refresh, loadMore, retry } = useHomeFeed();
// Banner photos rotate through the department's products (picked in the admin config, or the newest).
const heroConfig = ref(null);
// Kids department: optional girls / boys / baby filter on the loaded feed.
const kidsGroup = ref('all');
const shownProducts = computed(() => state.department !== 'kids' || kidsGroup.value === 'all'
  ? visibleProducts.value
  : visibleProducts.value.filter(p => p.gender === kidsGroup.value));
const heroItems = computed(() => heroSlides(state.products, heroConfig.value, state.department));
function loadHeroConfig() {
  api.config().then(config => {
    heroConfig.value = config;
    const ids = String(config?.[`home.hero.${state.department}.productIds`] || '').split(',').map(Number).filter(id => id > 0);
    const known = new Set(state.products.map(p => p.id));
    const missing = ids.filter(id => !known.has(id));
    if (missing.length) loadProductsById(missing).catch(() => {});
  }).catch(() => {});
}
const selectedCity = computed(() => state.addresses.find(a => a.id === state.selectedAddressId)?.city || text('العراق', 'Iraq'));
const networkName = computed(() => networkLabel(state.language));
const networkNote = computed(() => networkState.type === 'wifi' ? t('networkWifiNote') : t('networkMobileNote'));

let active = false;
watch(() => state.department, () => {
  homeSource.value = 'all';
  loadHeroConfig();
  if (active) refresh();
});

function selectSource(source) {
  homeSource.value = source;
  refresh();
}

function scrollToFeed() {
  uni.pageScrollTo({ selector: '#home-feed', duration: 240, fail: () => go('catalog') });
}

let feedObserver = null;
function bindSentinelObserver() {
  if (feedObserver) { feedObserver.disconnect(); feedObserver = null; }
  if (!active || loading.value || failed.value || remainingCount.value <= 0 || typeof uni.createIntersectionObserver !== 'function') return;
  nextTick(() => {
    if (!active || loading.value || failed.value || remainingCount.value <= 0 || feedObserver) return;
    try {
      feedObserver = uni.createIntersectionObserver(instance?.proxy || undefined);
      feedObserver.relativeToViewport({ bottom: 760 }).observe('.home-feed-sentinel', res => {
        if (active && res && res.intersectionRatio > 0) loadMore();
      });
    } catch {}
  });
}

watch([remainingCount, loading, failed], bindSentinelObserver);
onReachBottom(loadMore);
function reconnect() {
  if (active && failed.value) retry();
}
uni.$on('monarca-network-restored', reconnect);
onBeforeUnmount(() => {
  active = false;
  uni.$off('monarca-network-restored', reconnect);
  bindSentinelObserver();
});
onHide(() => { active = false; bindSentinelObserver(); });
onShow(() => {
  active = true;
  refreshNetworkStatus();
  refresh();
  loadHeroConfig();
  bindSentinelObserver();
});
onPullDownRefresh(() => {
  rotateFeedSeed();
  refresh(true).finally(() => uni.stopPullDownRefresh());
});
</script>
