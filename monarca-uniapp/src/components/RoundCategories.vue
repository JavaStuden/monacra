<template>
  <view class="round-categories">
    <button v-for="category in categories" :key="category" @click="go('catalog', { category })">
      <view class="category-circle" :class="{ 'category-circle-icon': !categoryImage(category) }">
        <CategoryImageRotator v-if="categoryImagesFor(category).length" :key="category" :images="categoryImagesFor(category)" :stagger="categories.indexOf(category) * 650" />
        <LineIcon v-if="!categoryImage(category)" :name="icons[category] || 'tag'" :size="28" />
      </view>
      <text>{{ t(category) }}</text>
    </button>
  </view>
</template>
<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, watch } from 'vue'; import { state, go, browseProducts } from '../store.js';
import { t } from '../i18n.js';
import LineIcon from './LineIcon.vue';
import CategoryImageRotator from './CategoryImageRotator.vue';
const categories = computed(() => state.categories.map(category => category.id));
const icons = { clothes: 'clothes', bags: 'bag', shoes: 'shoes', accessories: 'accessories' };
const categoryImages = computed(() => {
  const images = Object.fromEntries(categories.value.map(category => [category, []]));
  browseProducts().forEach(product => {
    if (product.stock != null && Number(product.stock) <= 0) return;
    const category = product.category;
    if (!images[category]) return;
    (product.images || []).forEach(image => {
      if (image && image !== '/static/product-placeholder.png' && !images[category].includes(image)) images[category].push(image);
    });
  });

  for (const urls of Object.values(images)) {
    for (let index = urls.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [urls[index], urls[swapIndex]] = [urls[swapIndex], urls[index]];
    }
  }

  for (const category of Object.keys(images)) images[category] = images[category].slice(0, 8);
  return images;
});
const imageIndexes = reactive({});
const categoryImage = category => {
  const images = categoryImages.value[category] || [];
  if (images.length) return images[(imageIndexes[category] || 0) % images.length];
  return state.department === 'women' && icons[category] ? `/static/categories/${category}.jpg` : '';
};
const categoryImagesFor = category => categoryImages.value[category] || [];

const ROTATION_INTERVAL = 3500;
const CATEGORY_STAGGER = 700;
let mounted = false;
let rotationTimers = [];

function clearRotationTimers() {
  rotationTimers.forEach(timer => {
    clearTimeout(timer);
    clearInterval(timer);
  });
  rotationTimers = [];
}

function startRotations() {
  clearRotationTimers();
  categories.value.forEach((category, position) => {
    imageIndexes[category] = 0;
    if ((categoryImages.value[category] || []).length < 2) return;

    const timeout = setTimeout(() => {
      const interval = setInterval(() => {
        const count = (categoryImages.value[category] || []).length;
        if (count > 1) imageIndexes[category] = ((imageIndexes[category] || 0) + 1) % count;
      }, ROTATION_INTERVAL);
      rotationTimers.push(interval);
    }, position * CATEGORY_STAGGER);
    rotationTimers.push(timeout);
  });
}

watch([categories, () => state.department, () => state.products], () => {
  for (const category of categories.value) imageIndexes[category] = 0;
  if (mounted) startRotations();
}, { immediate: true });

onMounted(() => {
  mounted = true;
  startRotations();
});
onBeforeUnmount(() => {
  mounted = false;
  clearRotationTimers();
});
</script>
