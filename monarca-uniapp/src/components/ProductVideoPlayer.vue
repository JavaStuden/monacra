<template>
  <view
    class="clip-viewer"
    :class="{ rtl: state.language === 'ar', 'is-closing': closing }"
    :dir="state.language === 'ar' ? 'rtl' : 'ltr'"
    role="dialog"
    aria-modal="true"
    :aria-label="title"
  >
    <view class="clip-header">
      <text class="clip-title">{{ title }}</text>
      <view class="clip-actions">
        <button
          class="clip-mute"
          :aria-label="muted ? text('تشغيل الصوت', 'Unmute video') : text('كتم الصوت', 'Mute video')"
          @click.stop="toggleMute"
        >
          {{ muted ? text('صامت', 'Muted') : text('الصوت', 'Sound') }}
        </button>
        <button
          class="clip-close"
          :aria-label="text('إغلاق الفيديو', 'Close video')"
          @click.stop="closeViewer"
        >
          ×
        </button>
      </view>
    </view>

    <view class="clip-body">
      <view v-if="failed" class="clip-error">
        <text class="clip-error-text">{{ text('تعذّر تشغيل الفيديو. تحققي من اتصالك وحاولي مجددًا.', 'Could not play this video. Check your connection and try again.') }}</text>
        <button class="clip-retry" @click.stop="retry">{{ t('retry') }}</button>
      </view>
      <video
        v-else
        :id="playerId"
        :key="`${src}-${retryCount}`"
        class="clip-player"
        :src="src"
        :poster="poster"
        :autoplay="true"
        :muted="muted"
        :controls="true"
        :show-center-play-btn="true"
        :show-play-btn="true"
        :show-fullscreen-btn="true"
        :show-mute-btn="showNativeMute"
        :enable-progress-gesture="true"
        :playsinline="true"
        object-fit="contain"
        @play="ready"
        @pause="ready"
        @loadedmetadata="ready"
        @waiting="waiting"
        @timeupdate="ready"
        @error="fail"
      />
      <view v-if="loading && !failed" class="clip-status" aria-live="polite">
        <text>{{ t('loading') }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch, onBeforeUnmount, onMounted, getCurrentInstance, nextTick } from 'vue';
import { state } from '../store.js';
import { t, text } from '../i18n.js';

const props = defineProps({ src: String, poster: String });
const emit = defineEmits(['close']);
const playerId = 'product-clip-player';
const title = computed(() => text('فيديو المنتج', 'Product video'));
const instance = getCurrentInstance();
const loading = ref(true);
const failed = ref(false);
const muted = ref(true);
const closing = ref(false);
const retryCount = ref(0);
let showNativeMute = false;
// #ifdef APP-PLUS
showNativeMute = true;
// #endif
let timer;
let playTimer;
let closeTimer;

function videoContext() {
  return uni.createVideoContext(playerId, instance?.proxy);
}

function ready() {
  clearTimeout(timer);
  loading.value = false;
}

function fail() {
  ready();
  failed.value = true;
}

function waiting() {
  loading.value = true;
  clearTimeout(timer);
  timer = setTimeout(fail, 25000);
}

function toggleMute() {
  muted.value = !muted.value;
}

function retry() {
  failed.value = false;
  retryCount.value += 1;
  waiting();
  // #ifndef H5
  nextTick(() => videoContext()?.play());
  // #endif
}

function closeViewer() {
  if (closing.value) return;
  closing.value = true;
  clearTimeout(timer);
  clearTimeout(playTimer);
  if (!failed.value) videoContext()?.pause();
  closeTimer = setTimeout(() => emit('close'), 140);
}

function escape(event) {
  if (event.key === 'Escape') closeViewer();
}

watch(() => props.src, () => {
  failed.value = false;
  retryCount.value += 1;
  waiting();
});

// #ifdef H5
const previousOverflow = document.body.style.overflow;
const previousFocus = document.activeElement;
// #endif

onMounted(() => {
  waiting();
  // #ifndef H5
  playTimer = setTimeout(() => videoContext()?.play(), 80);
  // #endif
  // #ifdef H5
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', escape);
  document.querySelector('.clip-close')?.focus?.();
  // #endif
});

onBeforeUnmount(() => {
  clearTimeout(timer);
  clearTimeout(playTimer);
  clearTimeout(closeTimer);
  if (!failed.value) videoContext()?.pause();
  // #ifdef H5
  document.body.style.overflow = previousOverflow;
  document.removeEventListener('keydown', escape);
  previousFocus?.focus?.({ preventScroll: true });
  // #endif
});
</script>

<style scoped>
.clip-viewer {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  inset: 0;
  z-index: 1250;
  display: flex;
  flex-direction: column;
  background: #120f0d;
  color: #fffaf4;
  direction: ltr;
  text-align: left;
  overscroll-behavior: contain;
  animation: clipViewerEnter 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
  transition: opacity 140ms ease, transform 140ms ease;
}

.clip-viewer.is-closing {
  opacity: 0;
  transform: scale(0.985);
}

@keyframes clipViewerEnter {
  from {
    opacity: 0;
    transform: scale(0.98);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .clip-viewer {
    animation: none;
    transition: none;
  }
  .clip-viewer.is-closing {
    transform: none;
  }
}

.clip-viewer.rtl {
  direction: rtl;
  text-align: right;
}

.clip-viewer button {
  box-sizing: border-box;
  border: 0;
  margin: 0;
  font: inherit;
  color: inherit;
  text-align: center;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}

.clip-viewer button::after {
  border: 0;
}

/* Reserve a separate row on native builds so video cannot cover the close button. */
.clip-header {
  flex-shrink: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  padding: 6px 14px;
  padding-top: calc(6px + constant(safe-area-inset-top));
  padding-top: calc(6px + max(var(--status-bar-height, 0px), env(safe-area-inset-top)));
  background: #050505;
}

.clip-title {
  flex: 1;
  min-width: 0;
  color: #fffaf4;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
}

.clip-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.clip-viewer button.clip-mute {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 0 13px;
  margin: 0;
  border-radius: 999px;
  background: rgba(255, 250, 244, 0.14);
  border: 1px solid rgba(255, 250, 244, 0.22);
  color: #fffaf4;
  font-size: 12px;
  font-weight: 700;
  line-height: 34px;
  transition: background 150ms ease, transform 150ms ease;
}

.clip-viewer button.clip-close {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 44px;
  height: 44px;
  min-height: 44px;
  padding: 0;
  margin: 0;
  color: #fffaf4;
  text-align: center;
  line-height: 42px;
  font-size: 28px;
  border-radius: 50%;
  background: rgba(255, 250, 244, 0.16);
  border: 1px solid rgba(255, 250, 244, 0.22);
  transition: background 150ms ease, transform 150ms ease;
}

.clip-viewer button.clip-mute:active,
.clip-viewer button.clip-close:active {
  transform: scale(0.94);
  background: rgba(255, 250, 244, 0.24);
}

.clip-body {
  position: relative;
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background: #050505;
  padding-bottom: env(safe-area-inset-bottom);
}

.clip-viewer .clip-player,
.clip-error {
  width: 100%;
  height: 100%;
  flex: 1;
  min-height: 0;
  direction: ltr;
}

.clip-status,
.clip-error {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
}

.clip-status {
  position: absolute;
  left: 50%;
  bottom: 60px;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(18, 15, 13, 0.8);
  color: #f5ede2;
  font-size: 13px;
  pointer-events: none;
}

.clip-error {
  direction: inherit;
  padding: 24px;
  gap: 16px;
}

.clip-error-text {
  max-width: 300px;
  font-size: 14px;
  line-height: 1.75;
  color: #efe7dc;
}

.clip-viewer .clip-retry {
  min-height: 42px;
  border-radius: 999px;
  padding: 10px 24px;
  background: #e7ddc9;
  color: #302218;
  font-size: 13.5px;
  font-weight: 700;
}

/* #ifdef H5 */
.clip-viewer .clip-header {
  position: absolute;
  inset: 0 0 auto;
  background: linear-gradient(#000a, transparent);
  pointer-events: none;
}
.clip-actions { pointer-events: auto; }
/* #endif */
</style>
