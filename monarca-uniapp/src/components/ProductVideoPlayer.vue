<template>
  <view
    class="clip-viewer"
    :class="{ rtl: state.language === 'ar' }"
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
        :show-mute-btn="true"
        :enable-progress-gesture="true"
        :playsinline="true"
        object-fit="contain"
        @play="onPlay"
        @pause="onPause"
        @loadedmetadata="ready"
        @waiting="waiting"
        @timeupdate="ready"
        @error="fail"
      />
      <view v-if="loading && !failed" class="clip-status" aria-live="polite">
        <text>{{ t('loading') }}</text>
      </view>
    </view>

    <view class="clip-footer">
      <button class="clip-footer-btn" @click.stop="togglePlay">
        {{ playing ? text('إيقاف مؤقت', 'Pause') : text('تشغيل', 'Play') }}
      </button>
      <button class="clip-footer-btn" @click.stop="toggleMute">
        {{ muted ? text('تشغيل الصوت', 'Unmute') : text('كتم الصوت', 'Mute') }}
      </button>
      <button class="clip-footer-btn" @click.stop="requestFullscreen">
        {{ text('ملء الشاشة', 'Fullscreen') }}
      </button>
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
const playing = ref(false);
const retryCount = ref(0);
let timer;
let playTimer;

function videoContext() {
  return uni.createVideoContext(playerId, instance?.proxy);
}

function ready() {
  clearTimeout(timer);
  loading.value = false;
}

function onPlay() {
  ready();
  playing.value = true;
}

function onPause() {
  playing.value = false;
}

function fail() {
  ready();
  playing.value = false;
  failed.value = true;
}

function waiting() {
  loading.value = true;
  clearTimeout(timer);
  timer = setTimeout(fail, 25000);
}

function togglePlay() {
  if (failed.value) {
    retry();
    return;
  }
  const ctx = videoContext();
  if (playing.value) ctx?.pause();
  else ctx?.play();
}

function toggleMute() {
  muted.value = !muted.value;
}

function requestFullscreen() {
  if (failed.value) return;
  videoContext()?.requestFullScreen?.({ direction: 0 });
}

function retry() {
  failed.value = false;
  playing.value = false;
  retryCount.value += 1;
  waiting();
  nextTick(() => videoContext()?.play());
}

function closeViewer() {
  clearTimeout(timer);
  clearTimeout(playTimer);
  if (!failed.value) videoContext()?.pause();
  emit('close');
}

function escape(event) {
  if (event.key === 'Escape') closeViewer();
}

watch(() => props.src, () => {
  failed.value = false;
  playing.value = false;
  retryCount.value += 1;
  waiting();
});

// #ifdef H5
const previousOverflow = document.body.style.overflow;
const previousFocus = document.activeElement;
// #endif

onMounted(() => {
  waiting();
  playTimer = setTimeout(() => videoContext()?.play(), 80);
  // #ifdef H5
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', escape);
  document.querySelector('.clip-close')?.focus?.();
  // #endif
});

onBeforeUnmount(() => {
  clearTimeout(timer);
  clearTimeout(playTimer);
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

/* Header sits in flex flow above the video surface so native <video> can never cover the Close button. */
.clip-header {
  flex-shrink: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  padding: 12px 16px 10px;
  padding-top: calc(12px + constant(safe-area-inset-top));
  padding-top: calc(12px + max(var(--status-bar-height, 0px), env(safe-area-inset-top)));
  background: #120f0d;
  border-bottom: 1px solid rgba(255, 250, 244, 0.08);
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
  padding: 0 12px;
  margin: 0;
  border-radius: 999px;
  background: rgba(255, 250, 244, 0.14);
  color: #fffaf4;
  font-size: 12px;
  font-weight: 700;
  line-height: 36px;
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
  line-height: 44px;
  font-size: 28px;
  border-radius: 50%;
  background: rgba(255, 250, 244, 0.16);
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
  background: #0a0807;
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
  bottom: 20px;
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

.clip-footer {
  flex-shrink: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px 16px 14px;
  padding-bottom: calc(14px + constant(safe-area-inset-bottom));
  padding-bottom: calc(14px + env(safe-area-inset-bottom));
  background: #120f0d;
  border-top: 1px solid rgba(255, 250, 244, 0.08);
}

.clip-viewer button.clip-footer-btn {
  flex: 1;
  max-width: 130px;
  min-height: 40px;
  padding: 0 10px;
  margin: 0;
  border-radius: 999px;
  background: rgba(255, 250, 244, 0.12);
  color: #fffaf4;
  font-size: 12.5px;
  font-weight: 700;
  line-height: 40px;
  text-align: center;
}
</style>
