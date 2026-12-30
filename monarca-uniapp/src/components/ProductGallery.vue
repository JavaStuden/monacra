<template>
  <view
    v-if="open && photos.length"
    ref="root"
    class="pg-overlay"
    :class="{ rtl: state.language === 'ar' }"
    :dir="state.language === 'ar' ? 'rtl' : 'ltr'"
    role="dialog"
    aria-modal="true"
    :aria-label="text('معرض صور المنتج', 'Product photo gallery')"
    @touchmove="onOverlayTouchMove"
  >
    <view class="pg-topbar">
      <text class="pg-counter ltr">{{ activeIndex + 1 }} / {{ photos.length }}</text>
      <view class="pg-counter-wrap">
        <view v-if="currentColorKey" class="pg-color-badge">
          <view class="pg-color-dot" :style="{ backgroundColor: currentColorHex }" />
          <text class="pg-color-label">{{ currentColorLabel }}</text>
        </view>
      </view>
      <button v-if="!failed[currentUrl]" class="pg-zoom" tabindex="0"
        :aria-label="isZoomed ? text('إعادة الحجم الأصلي', 'Reset zoom') : text('تكبير الصورة', 'Zoom in')"
        @click.stop="toggleCenterZoom">
        <text>{{ isZoomed ? '−' : '+' }}</text>
      </button>
      <button
        class="pg-close"
        tabindex="0"
        :aria-label="text('إغلاق المعرض', 'Close gallery')"
        @click="close"
      >
        <LineIcon name="close" :size="20" />
      </button>
    </view>

    <swiper
      class="pg-swiper"
      dir="ltr"
      :current="activeIndex"
      :disable-touch="swiperLocked"
      :duration="240"
      @change="onSwiperChange"
    >
      <swiper-item v-for="(url, index) in photos" :key="url" class="pg-slide">
        <view
          class="pg-stage"
          :class="{ 'is-zoomed': index === activeIndex && isZoomed }"
          @touchstart="onTouchStart(index, $event)"
          @touchmove="onTouchMove(index, $event)"
          @touchend="onTouchEnd(index, $event)"
          @touchcancel="onTouchCancel(index)"
          @dblclick="onDoubleClick(index, $event)"
          @mousedown="onMouseDown(index, $event)"
        >
          <view
            v-if="!failed[url]"
            class="pg-transform"
            :class="{ 'is-animating': index === activeIndex && animating }"
            :style="slideTransformStyle(index)"
          >
            <image
              v-if="Math.abs(index - activeIndex) <= 1"
              class="pg-image"
              :class="{ 'is-loaded': !!loaded[url] }"
              :key="`${url}-${retryKeys[url] || 0}`"
              :src="url"
              mode="aspectFit"
              :fade-show="true"
              :draggable="false"
              :alt="`${name} · ${index + 1} / ${photos.length}`"
              @load="onImageLoad(url, $event)"
              @error="onImageError(url)"
            />
          </view>
          <view v-if="index === activeIndex && !loaded[url] && !failed[url]" class="pg-loading" aria-live="polite">
            <text>{{ text('جارٍ التحميل…', 'Loading…') }}</text>
          </view>
          <view v-if="failed[url]" class="pg-error">
            <text class="pg-error-text">{{ text('تعذّر تحميل الصورة. تحققي من الاتصال وحاولي مجدداً.', 'Could not load this photo. Check your connection and try again.') }}</text>
            <button class="pg-retry" tabindex="0" @click.stop="retryPhoto(url)">{{ text('إعادة المحاولة', 'Try again') }}</button>
          </view>
        </view>
      </swiper-item>
    </swiper>

    <view class="pg-bottombar">
      <text v-if="!isZoomed" class="pg-hint">{{ text('اضغطي مرتين أو اسحبي بإصبعين للتكبير', 'Double-tap or pinch to zoom') }}</text>
      <text v-else class="pg-hint">{{ text('اسحبي للتحريك · اضغطي مرتين للاستعادة', 'Drag to inspect · Double-tap to reset') }}</text>
      <scroll-view
        v-if="photos.length > 1"
        class="pg-thumbs-scroll"
        dir="ltr"
        scroll-x
        :show-scrollbar="false"
        :scroll-into-view="`pg-thumb-${activeIndex}`"
        scroll-with-animation
      >
        <view class="pg-thumbs">
          <button
            v-for="(url, index) in photos"
            :id="`pg-thumb-${index}`"
            :key="url"
            class="pg-thumb"
            :class="{ active: activeIndex === index }"
            tabindex="0"
            :aria-label="`${text('الصورة', 'Photo')} ${index + 1}`"
            @click="selectSlide(index)"
          >
            <image class="pg-thumb-image" :src="thumbnailUrl(url)" mode="aspectFill" :lazy-load="index > 5" />
          </button>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import LineIcon from './LineIcon.vue';
import { state } from '../store.js';
import { thumbnailUrl } from '../core/commerce.js';
import { text, colorName, colorSwatch } from '../i18n.js';
import {
  MIN_SCALE,
  uniquePhotos,
  clampIndex,
  resetZoomState,
  isZoomedScale,
  clampScale,
  rubberBandScale,
  touchDistance,
  touchMidpoint,
  clampOffset,
  zoomAtPoint,
  toggleDoubleTapZoom,
  isDoubleTap
} from '../core/gallery.js';

const props = defineProps({
  open: Boolean,
  images: { type: Array, default: () => [] },
  initialIndex: { type: Number, default: 0 },
  imageColors: { type: Object, default: () => ({}) },
  colorOptions: { type: Array, default: () => [] },
  name: { type: String, default: '' }
});

const emit = defineEmits(['close', 'change']);

const photos = computed(() => uniquePhotos(props.images));
const root = ref(null);
const activeIndex = ref(0);
const zoom = ref(resetZoomState());
const animating = ref(false);
const pinching = ref(false);
const draggingMouse = ref(false);
const failed = ref({});
const loaded = ref({});
const retryKeys = ref({});
const imageSizes = ref({});
const viewport = ref({ width: 390, height: 844 });

const isZoomed = computed(() => isZoomedScale(zoom.value.scale));
const swiperLocked = computed(() => isZoomed.value || pinching.value || draggingMouse.value);
const currentUrl = computed(() => photos.value[activeIndex.value] || '');
const currentImageSize = computed(() => imageSizes.value[currentUrl.value] || null);
const currentColorKey = computed(() => props.imageColors?.[currentUrl.value] || '');
const currentColorLabel = computed(() => (currentColorKey.value ? colorName(currentColorKey.value, { colorOptions: props.colorOptions }) : ''));
const currentColorHex = computed(() => (currentColorKey.value ? colorSwatch(currentColorKey.value, { colorOptions: props.colorOptions }) : 'transparent'));

let lastTap = null;
let lastTouchTime = 0;
const gesture = {
  mode: 'idle',
  startPoint: { x: 0, y: 0 },
  startX: 0,
  startY: 0,
  startScale: MIN_SCALE,
  startDistance: 0,
  startMidpoint: { x: 0, y: 0 },
  moved: false
};

function measureViewport() {
  try {
    const info = uni.getSystemInfoSync();
    if (info?.windowWidth > 0 && info?.windowHeight > 0) {
      viewport.value = { width: info.windowWidth, height: info.windowHeight };
      return;
    }
  } catch {}
  // #ifdef H5
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    viewport.value = { width: window.innerWidth, height: window.innerHeight };
  }
  // #endif
}

function resetZoom(withAnimation = false) {
  animating.value = withAnimation;
  pinching.value = false;
  draggingMouse.value = false;
  gesture.mode = 'idle';
  gesture.moved = false;
  lastTap = null;
  zoom.value = resetZoomState();
}

function slideTransformStyle(index) {
  if (index !== activeIndex.value) return { transform: 'translate3d(0px, 0px, 0px) scale(1)' };
  const { x, y, scale } = zoom.value;
  return { transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px) scale(${scale.toFixed(4)})` };
}

function setActiveIndex(nextIndex, shouldEmit = true) {
  const clamped = clampIndex(nextIndex, photos.value.length);
  if (clamped !== activeIndex.value) {
    activeIndex.value = clamped;
    resetZoom(false);
    if (shouldEmit) emit('change', clamped);
  }
}

function onSwiperChange(event) {
  if (swiperLocked.value) return;
  const next = Number(event?.detail?.current ?? 0);
  setActiveIndex(next, true);
}

function selectSlide(index) {
  setActiveIndex(index, true);
}

function toggleCenterZoom() {
  const { width, height } = viewport.value;
  lastTap = null;
  animating.value = true;
  zoom.value = toggleDoubleTapZoom(zoom.value, { x: width / 2, y: height / 2 }, viewport.value, currentImageSize.value);
}

function onImageLoad(url, event) {
  loaded.value = { ...loaded.value, [url]: true };
  const width = Number(event?.detail?.width) || 0;
  const height = Number(event?.detail?.height) || 0;
  if (width > 0 && height > 0) {
    imageSizes.value = { ...imageSizes.value, [url]: { width, height } };
  }
}

function onImageError(url) {
  failed.value = { ...failed.value, [url]: true };
}

function retryPhoto(url) {
  const next = { ...failed.value };
  delete next[url];
  failed.value = next;
  const nextLoaded = { ...loaded.value };
  delete nextLoaded[url];
  loaded.value = nextLoaded;
  retryKeys.value = { ...retryKeys.value, [url]: (retryKeys.value[url] || 0) + 1 };
}

function close() {
  const current = activeIndex.value;
  resetZoom(false);
  emit('close', current);
}

function pointFromTouch(touch) {
  return {
    x: Number(touch?.clientX ?? touch?.pageX ?? 0),
    y: Number(touch?.clientY ?? touch?.pageY ?? 0)
  };
}

function beginPinch(p0, p1) {
  lastTap = null;
  gesture.mode = 'pinch';
  gesture.startDistance = Math.max(10, touchDistance(p0, p1));
  gesture.startScale = zoom.value.scale;
  gesture.startX = zoom.value.x;
  gesture.startY = zoom.value.y;
  gesture.startMidpoint = touchMidpoint(p0, p1);
  gesture.moved = true;
  animating.value = false;
  pinching.value = true;
}

function onTouchStart(index, event) {
  if (index !== activeIndex.value) return;
  const touches = event?.touches || [];
  lastTouchTime = Date.now();
  if (touches.length >= 2) {
    beginPinch(pointFromTouch(touches[0]), pointFromTouch(touches[1]));
    return;
  }
  if (touches.length === 1) {
    const point = pointFromTouch(touches[0]);
    gesture.startPoint = point;
    gesture.startX = zoom.value.x;
    gesture.startY = zoom.value.y;
    gesture.moved = false;
    animating.value = false;
    gesture.mode = isZoomed.value ? 'pan' : 'tap';
  }
}

function onTouchMove(index, event) {
  if (index !== activeIndex.value) return;
  const touches = event?.touches || [];
  if (touches.length >= 2) {
    event.preventDefault?.();
    const p0 = pointFromTouch(touches[0]);
    const p1 = pointFromTouch(touches[1]);
    if (gesture.mode !== 'pinch') {
      beginPinch(p0, p1);
      return;
    }
    const dist = touchDistance(p0, p1);
    const mid = touchMidpoint(p0, p1);
    const rawScale = gesture.startScale * (dist / gesture.startDistance);
    const nextScale = rubberBandScale(rawScale);
    const anchored = zoomAtPoint(
      { scale: gesture.startScale, x: gesture.startX, y: gesture.startY },
      nextScale,
      gesture.startMidpoint,
      viewport.value,
      currentImageSize.value
    );
    const movedX = anchored.x + (mid.x - gesture.startMidpoint.x);
    const movedY = anchored.y + (mid.y - gesture.startMidpoint.y);
    const clamped = clampOffset(movedX, movedY, Math.max(MIN_SCALE, nextScale), viewport.value, currentImageSize.value);
    zoom.value = { scale: nextScale, x: clamped.x, y: clamped.y };
    gesture.moved = true;
    return;
  }

  if (touches.length === 1) {
    const point = pointFromTouch(touches[0]);
    if (touchDistance(gesture.startPoint, point) > 8) gesture.moved = true;
    if (gesture.mode === 'pan' && isZoomed.value) {
      event.preventDefault?.();
      const dx = point.x - gesture.startPoint.x;
      const dy = point.y - gesture.startPoint.y;
      const clamped = clampOffset(
        gesture.startX + dx,
        gesture.startY + dy,
        zoom.value.scale,
        viewport.value,
        currentImageSize.value
      );
      zoom.value = { scale: zoom.value.scale, x: clamped.x, y: clamped.y };
    }
  }
}

function settlePinch(remainingTouch = null) {
  pinching.value = false;
  const settledScale = clampScale(zoom.value.scale);
  if (!isZoomedScale(settledScale)) {
    animating.value = true;
    zoom.value = resetZoomState();
    gesture.mode = 'idle';
    return;
  }
  const clamped = clampOffset(zoom.value.x, zoom.value.y, settledScale, viewport.value, currentImageSize.value);
  animating.value = !remainingTouch;
  zoom.value = { scale: settledScale, x: clamped.x, y: clamped.y };
  if (remainingTouch) {
    gesture.mode = 'pan';
    gesture.startPoint = pointFromTouch(remainingTouch);
    gesture.startX = clamped.x;
    gesture.startY = clamped.y;
  } else {
    gesture.mode = 'idle';
  }
}

function onTouchEnd(index, event) {
  if (index !== activeIndex.value) return;
  lastTouchTime = Date.now();
  const remaining = event?.touches || [];
  if (gesture.mode === 'pinch') {
    settlePinch(remaining.length === 1 ? remaining[0] : null);
    return;
  }
  if (remaining.length === 0) {
    const wasTap = !gesture.moved && (gesture.mode === 'tap' || gesture.mode === 'pan');
    gesture.mode = 'idle';
    if (wasTap) {
      const changed = event?.changedTouches?.[0];
      const point = changed ? pointFromTouch(changed) : gesture.startPoint;
      const nextTap = { x: point.x, y: point.y, time: Date.now() };
      if (isDoubleTap(lastTap, nextTap)) {
        lastTap = null;
        animating.value = true;
        zoom.value = toggleDoubleTapZoom(zoom.value, point, viewport.value, currentImageSize.value);
      } else {
        lastTap = nextTap;
      }
    }
  }
}

function onTouchCancel(index) {
  if (index !== activeIndex.value) return;
  lastTap = null;
  if (gesture.mode === 'pinch') settlePinch(null);
  else gesture.mode = 'idle';
}

function onOverlayTouchMove(event) {
  if (pinching.value || gesture.mode === 'pan') event.preventDefault?.();
}

function onDoubleClick(index, event) {
  if (index !== activeIndex.value) return;
  if (Date.now() - lastTouchTime < 500) return;
  const point = {
    x: Number(event?.clientX ?? viewport.value.width / 2),
    y: Number(event?.clientY ?? viewport.value.height / 2)
  };
  animating.value = true;
  zoom.value = toggleDoubleTapZoom(zoom.value, point, viewport.value, currentImageSize.value);
}

function onMouseDown(index, event) {
  // #ifdef H5
  if (index !== activeIndex.value || !isZoomed.value || event?.button !== 0) return;
  event.preventDefault();
  draggingMouse.value = true;
  animating.value = false;
  gesture.mode = 'pan';
  gesture.startPoint = { x: event.clientX, y: event.clientY };
  gesture.startX = zoom.value.x;
  gesture.startY = zoom.value.y;
  // #endif
}

watch(
  () => props.open,
  open => {
    if (open) {
      measureViewport();
      failed.value = {};
      activeIndex.value = clampIndex(props.initialIndex, photos.value.length);
      resetZoom(false);
    } else {
      resetZoom(false);
    }
  },
  { immediate: true }
);

watch(
  () => photos.value.join('|'),
  () => {
    activeIndex.value = clampIndex(activeIndex.value, photos.value.length);
    failed.value = {};
    resetZoom(false);
  }
);

// #ifdef H5
let previousFocus;
let previousOverflow;
let locked = false;

function releaseBodyLock() {
  if (!locked) return;
  document.body.style.overflow = previousOverflow;
  locked = false;
  if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
}

watch(
  () => props.open,
  async open => {
    if (!open) {
      releaseBodyLock();
      return;
    }
    previousFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    locked = true;
    await nextTick();
    const element = root.value?.$el || root.value;
    element?.querySelector('.pg-close')?.focus?.();
  }
);

function onWindowMouseMove(event) {
  if (!draggingMouse.value || !props.open) return;
  const dx = event.clientX - gesture.startPoint.x;
  const dy = event.clientY - gesture.startPoint.y;
  const clamped = clampOffset(
    gesture.startX + dx,
    gesture.startY + dy,
    zoom.value.scale,
    viewport.value,
    currentImageSize.value
  );
  zoom.value = { scale: zoom.value.scale, x: clamped.x, y: clamped.y };
}

function onWindowMouseUp() {
  if (!draggingMouse.value) return;
  draggingMouse.value = false;
  gesture.mode = 'idle';
}

function onKeyboard(event) {
  if (!props.open) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    close();
    return;
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    if (activeIndex.value > 0) setActiveIndex(activeIndex.value - 1, true);
    return;
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    if (activeIndex.value < photos.value.length - 1) setActiveIndex(activeIndex.value + 1, true);
    return;
  }
  if (event.key !== 'Tab') return;
  const element = root.value?.$el || root.value;
  const controls = [...(element?.querySelectorAll('[tabindex="0"]') || [])];
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}

onMounted(() => {
  document.addEventListener('keydown', onKeyboard);
  window.addEventListener('mousemove', onWindowMouseMove);
  window.addEventListener('mouseup', onWindowMouseUp);
  window.addEventListener('resize', measureViewport);
});

onUnmounted(() => {
  document.removeEventListener('keydown', onKeyboard);
  window.removeEventListener('mousemove', onWindowMouseMove);
  window.removeEventListener('mouseup', onWindowMouseUp);
  window.removeEventListener('resize', measureViewport);
  releaseBodyLock();
});
// #endif
</script>

<style scoped>
.pg-overlay {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1200;
  background: #0d0b09;
  color: #fffaf4;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  direction: ltr;
  text-align: left;
  overscroll-behavior: contain;
  user-select: none;
  -webkit-user-select: none;
  animation: pgOverlayEnter 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes pgOverlayEnter {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes pgLoadingFade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.pg-overlay.rtl {
  direction: rtl;
  text-align: right;
}

.pg-topbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  direction: ltr;
  padding: 12px 16px 18px;
  padding-top: calc(12px + constant(safe-area-inset-top));
  padding-top: calc(12px + env(safe-area-inset-top));
  padding-top: calc(12px + max(var(--status-bar-height, 0px), env(safe-area-inset-top)));
  background: linear-gradient(180deg, rgba(18, 15, 13, 0.78) 0%, rgba(18, 15, 13, 0) 100%);
  pointer-events: none;
}

.pg-counter-wrap {
  display: flex;
  align-items: center;
  position: absolute;
  top: calc(100% - 10px);
  left: 50%;
  transform: translateX(-50%);
  max-width: 60%;
  pointer-events: auto;
}

.pg-counter {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  padding: 4px 14px;
  border-radius: 999px;
  background: rgba(24, 20, 17, 0.72);
  border: 1px solid rgba(255, 250, 244, 0.2);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  color: #fffaf4;
  font-size: 13.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.03em;
  direction: ltr;
  unicode-bidi: isolate;
}

.pg-color-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 3px 11px;
  border-radius: 999px;
  border: 1px solid rgba(255, 250, 244, 0.18);
  max-width: 100%;
  background: rgba(24, 20, 17, 0.72);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.pg-color-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid rgba(255, 250, 244, 0.75);
  flex-shrink: 0;
}

.pg-color-label {
  font-size: 12px;
  font-weight: 700;
  color: #fffaf4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pg-overlay button.pg-zoom,
.pg-overlay button.pg-close {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(24, 20, 17, 0.72);
  border: 1px solid rgba(255, 250, 244, 0.24);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  flex-shrink: 0;
  transition: transform 150ms ease, background 150ms ease;
}

.pg-overlay button.pg-zoom:active,
.pg-overlay button.pg-close:active {
  transform: scale(0.94);
  background: rgba(45, 37, 31, 0.88);
}

.pg-overlay button.pg-zoom {
  order: 1;
  font: 28px/1 Arial, sans-serif;
  color: #fffaf4;
}

.pg-overlay button.pg-close :deep(.line-icon) {
  filter: brightness(0) invert(1);
}

.pg-swiper {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  inset: 0;
  width: 100%;
  height: 100%;
}

.pg-slide {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.pg-stage {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  touch-action: none;
}

.pg-stage.is-zoomed {
  touch-action: none;
  cursor: grab;
}

.pg-transform {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  transform-origin: center center;
  will-change: transform;
}

.pg-transform.is-animating {
  transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.pg-image {
  width: 100%;
  height: 100%;
  display: block;
  opacity: 0.92;
  transition: opacity 180ms ease-out;
}

.pg-image.is-loaded {
  opacity: 1;
}

.pg-loading {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(18, 15, 13, 0.78);
  border: 1px solid rgba(255, 250, 244, 0.16);
  color: #efe7dc;
  font-size: 12.5px;
  pointer-events: none;
  animation: pgLoadingFade 180ms ease 160ms both;
}

.pg-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  max-width: 300px;
  padding: 24px 20px;
  border-radius: 16px;
  background: rgba(255, 250, 244, 0.08);
  border: 1px solid rgba(255, 250, 244, 0.14);
  text-align: center;
}

.pg-error-text {
  font-size: 14px;
  line-height: 1.75;
  color: #efe7dc;
}

.pg-overlay button.pg-retry {
  min-height: 40px;
  padding: 8px 18px;
  border-radius: 999px;
  background: #e7ddc9;
  color: #302218;
  font-size: 13px;
  font-weight: 700;
}

.pg-bottombar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px 16px 14px;
  padding-bottom: calc(14px + constant(safe-area-inset-bottom));
  padding-bottom: calc(14px + env(safe-area-inset-bottom));
  background: linear-gradient(0deg, rgba(18, 15, 13, 0.82) 0%, rgba(18, 15, 13, 0) 100%);
  pointer-events: none;
}

.pg-hint {
  font-size: 12px;
  line-height: 1.5;
  color: rgba(255, 250, 244, 0.72);
  text-align: center;
}

.pg-thumbs-scroll {
  width: 100%;
  max-width: 560px;
  white-space: nowrap;
  pointer-events: auto;
}

.pg-thumbs {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 100%;
  padding: 2px 4px;
}

.pg-overlay button.pg-thumb {
  width: 46px;
  height: 46px;
  padding: 0;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  border: 2px solid rgba(255, 250, 244, 0.2);
  background: #241e1a;
  opacity: 0.62;
  transition: opacity 180ms ease, border-color 180ms ease, transform 180ms ease, box-shadow 180ms ease;
}

.pg-overlay button.pg-thumb.active {
  opacity: 1;
  border-color: #f0e2ce;
  box-shadow: 0 0 0 2px rgba(240, 226, 206, 0.28);
  transform: scale(1.07);
}

@media (prefers-reduced-motion: reduce) {
  .pg-overlay,
  .pg-loading {
    animation: none;
  }
  .pg-image,
  .pg-overlay button.pg-thumb {
    transition: none;
  }
}

.pg-thumb-image {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
