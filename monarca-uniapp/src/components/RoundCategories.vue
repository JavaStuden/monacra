<template>
  <view class="round-categories">
    <button v-for="(category, index) in categories" :key="category" @click="go('catalog', { category })">
      <view class="category-circle category-circle-icon">
        <image v-if="state.department === 'women' && icons[category]" :src="`/static/categories/${category}.jpg`" mode="aspectFill" />
        <LineIcon v-else :name="icons[category] || 'tag'" :size="28" />
        <CategoryImageRotator v-if="categoryImages[category].length" :images="categoryImages[category]" :stagger="index * 650" />
      </view>
      <text>{{ t(category) }}</text>
    </button>
  </view>
</template>
<script setup>
import { computed } from 'vue';
import { state, go, browseProducts } from '../store.js';
import { thumbnailUrl } from '../core/commerce.js';
import { t } from '../i18n.js';
import LineIcon from './LineIcon.vue';
import CategoryImageRotator from './CategoryImageRotator.vue';
const categories = computed(() => state.categories.map(category => category.id));
const icons = { clothes: 'clothes', bags: 'bag', shoes: 'shoes', accessories: 'accessories' };
const categoryImages = computed(() => {
  const images = Object.fromEntries(categories.value.map(category => [category, []]));
  const products = browseProducts();
  const pending = new Set(categories.value);
  for (let i = 0; i < products.length && pending.size; i++) {
    const product = products[i];
    const category = product.category;
    if (!pending.has(category) || (product.stock != null && Number(product.stock) <= 0)) continue;
    const urls = images[category];
    for (const original of product.images || []) {
      const image = thumbnailUrl(original);
      if (image && image !== '/static/product-placeholder.png' && !urls.includes(image)) urls.push(image);
      if (urls.length === 8) {
        pending.delete(category);
        break;
      }
    }
  }
  return images;
});
</script>
