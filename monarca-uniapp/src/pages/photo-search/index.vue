<template>
  <AppShell :key="state.language" :title="t('photoSearch')" :nav="false">
    <view class="photo-search-page">
      <text class="eyebrow">SEE IT. FIND IT.</text>
      <text class="section-title">{{ t('photoSearchIntro') }}</text>
      <text class="muted body-copy">{{ t('photoSearchNote') }}</text>

      <view class="photo-upload">
        <image v-if="photo" :src="photo" mode="aspectFit" />
        <template v-else>
          <LineIcon name="image" :size="52" />
          <text>{{ t('photoSearchHint') }}</text>
        </template>
      </view>

      <view class="photo-search-actions">
        <button class="primary" :disabled="busy" @click="choose('camera')">
          <LineIcon name="camera" :size="21" />{{ t('takePhoto') }}
        </button>
        <button class="secondary" :disabled="busy" @click="choose('album')">
          <LineIcon name="upload" :size="21" />{{ t('choosePhoto') }}
        </button>
      </view>

      <view v-if="busy" class="photo-search-status">
        <text class="muted">{{ t('photoSearching') }}</text>
      </view>
      <view v-else-if="error" class="photo-search-status error">
        <text>{{ error }}</text>
        <button class="secondary" @click="retry">{{ t('retry') }}</button>
      </view>

      <view v-if="searched && !busy" class="photo-search-results">
        <view class="section-head">
          <text class="section-title">{{ t('photoSearchResults') }}</text>
          <text class="muted ltr">{{ results.length }}</text>
        </view>
        <view v-if="results.length" class="product-grid">
          <ProductCard v-for="product in results" :key="product.id" :product="product" />
        </view>
        <view v-else class="empty-state">
          <LineIcon name="image" :size="40" />
          <text class="section-title">{{ t('photoSearchNoResults') }}</text>
          <text class="muted">{{ t('photoSearchNoResultsNote') }}</text>
        </view>
      </view>
    </view>
  </AppShell>
</template>

<script setup>
import { ref } from 'vue';
import { onBackPress } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import LineIcon from '../../components/LineIcon.vue';
import ProductCard from '../../components/ProductCard.vue';
import { state, toast } from '../../store.js';
import { api } from '../../api.js';
import { normalizeProduct } from '../../core/commerce.js';
import { t, errorText } from '../../i18n.js';

const photo = ref('');
const results = ref([]);
const busy = ref(false);
const searched = ref(false);
const error = ref('');

function choose(source) {
  uni.chooseImage({
    count: 1,
    sourceType: [source],
    sizeType: ['compressed'],
    success: response => {
      const selected = response?.tempFilePaths?.[0] || '';
      if (!selected) return;
      photo.value = selected;
      search();
    },
    fail: () => toast(t('photoNotSelected'))
  });
}

async function search() {
  if (!photo.value || busy.value) return;
  busy.value = true;
  searched.value = false;
  error.value = '';
  try {
    const rows = await api.photoSearch(photo.value, state.department, 8);
    results.value = Array.isArray(rows) ? rows.map(normalizeProduct) : [];
    searched.value = true;
  } catch (cause) {
    error.value = cause?.status === 400 ? (cause.message || t('photoSearchFailed')) : errorText(cause);
  } finally {
    busy.value = false;
  }
}

function retry() {
  if (photo.value) search();
}

onBackPress(() => false);
</script>
