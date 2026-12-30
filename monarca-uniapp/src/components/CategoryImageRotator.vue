<template>
  <view class="category-photo-rotator">
    <image
      v-for="layer in [0, 1]"
      :key="layer"
      :src="layerSource(layer)"
      mode="aspectFill"
      :class="{ active: layer === activeLayer && loaded[layer] === layerSource(layer) }"
      :alt="''"
      @load="onLoad(layer)"
      @error="onError(layer)"
    />
  </view>
</template>

<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';

const props = defineProps({ images: { type: Array, default: () => [] }, duration: { type: Number, default: 3500 }, stagger: { type: Number, default: 0 } });
const activeIndex = ref(0), activeLayer = ref(0), failed = ref(new Set());
const loaded = reactive(['', '']);
let timer = null, transitionTimer = null, mounted = false, firstCycle = true;
const reduceMotion = Boolean(uni.getSystemInfoSync?.()?.app?.reduceMotion);

function imageList() { return [...new Set((props.images || []).filter(Boolean))].slice(0, 8); }
function nextValid(index) {
  const images = imageList();
  if (images.length < 2) return index;
  for (let offset = 1; offset < images.length; offset++) {
    const candidate = (index + offset) % images.length;
    if (!failed.value.has(images[candidate])) return candidate;
  }
  return index;
}
function layerSource(layer) {
  const images = imageList();
  if (!images.length) return '';
  if (images.length === 1) return images[0];
  const index = layer === activeLayer.value ? activeIndex.value : nextValid(activeIndex.value);
  return images[index] || '';
}
function clearTimers() { clearTimeout(timer); clearTimeout(transitionTimer); timer = null; transitionTimer = null; }
function schedule() {
  clearTimeout(timer);
  if (!mounted || reduceMotion) return;
  const backLayer = 1 - activeLayer.value;
  const source = layerSource(backLayer);
  if (!source || loaded[backLayer] !== source || source === layerSource(activeLayer.value)) return;
  timer = setTimeout(rotate, Math.max(0, props.duration + (firstCycle ? props.stagger : 0)));
}
function onLoad(layer) {
  loaded[layer] = layerSource(layer);
  schedule();
}
function onError(layer) {
  const source = layerSource(layer);
  if (source) failed.value = new Set([...failed.value, source]);
  loaded[layer] = '';
  schedule();
}
function rotate() {
  const images = imageList();
  const backLayer = 1 - activeLayer.value;
  const source = layerSource(backLayer);
  if (images.length < 2 || !source || loaded[backLayer] !== source) { schedule(); return; }
  activeLayer.value = backLayer;
  activeIndex.value = images.indexOf(source);
  firstCycle = false;
  transitionTimer = setTimeout(schedule, 950);
}
watch(() => props.images.join('|'), () => {
  clearTimers(); activeIndex.value = 0; activeLayer.value = 0; failed.value = new Set(); firstCycle = true;
  for (const layer of [0, 1]) {
    if (loaded[layer] !== layerSource(layer)) loaded[layer] = '';
  }
  schedule();
});
watch(activeIndex, () => { schedule(); });
onBeforeUnmount(() => { mounted = false; clearTimers(); });
onMounted(() => { mounted = true; schedule(); });
</script>
