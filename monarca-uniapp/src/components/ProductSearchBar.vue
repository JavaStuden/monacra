<template>
  <view class="search-strip">
    <button v-if="entry" class="store-search" :aria-label="t('searchProducts')" @click="go('search')">
      <LineIcon name="search" :size="19" />
      <text class="store-search-hint">{{ t('searchProducts') }}</text>
      <text class="store-search-submit">{{ t('searchAction') }}</text>
    </button>
    <view v-else class="store-search">
      <LineIcon name="search" :size="19" />
      <input
        v-model="query"
        :focus="focused"
        :placeholder="t('searchProducts')"
        :aria-label="t('searchProducts')"
        confirm-type="search"
        @focus="focused = true"
        @blur="focused = false"
        @confirm="submit"
      />
      <button v-if="query" class="store-search-clear" :aria-label="t('clearHistory')" @click="clearQuery">
        <LineIcon name="close" :size="16" />
      </button>
      <button class="store-search-submit" @click="submit">{{ t('searchAction') }}</button>
    </view>
  </view>
</template>

<script setup>
import { ref, watch } from 'vue';
import { go } from '../store.js';
import { t } from '../i18n.js';
import LineIcon from './LineIcon.vue';

const props = defineProps({ entry: Boolean, autofocus: Boolean });
const query = defineModel({ type: String, default: '' });
const emit = defineEmits(['submit']);
const focused = ref(props.autofocus);
watch(() => props.autofocus, value => { focused.value = value; });

function clearQuery() {
  query.value = '';
  focused.value = true;
}

function submit() {
  if (!query.value.trim()) {
    focused.value = true;
    return;
  }
  uni.hideKeyboard();
  emit('submit');
}
</script>
