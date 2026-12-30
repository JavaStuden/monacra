<template>
  <view class="product-card" @click="go('product', { id: product.id })">
    <view class="product-image-wrap">
      <image
        class="product-image"
        :src="imageSrc"
        mode="aspectFill"
        :lazy-load="!priority"
        :fade-show="true"
        :alt="productName(product)"
        @error="imageFailed = true"
      />
      <button
        class="wish-button"
        :class="{ saved: state.wish.includes(product.id) }"
        :aria-label="t('wishlist')"
        @click.stop="save"
      >
        <LineIcon name="heart" :size="19" />
      </button>
      <text v-if="discount > 0" class="card-discount-badge ltr">-{{ discount }}%</text>
      <text v-if="!inStock" class="stock-label">{{ t('soldOut') }}</text>
    </view>
    <view class="product-card-body">
      <text class="product-name">{{ productName(product) }}</text>
      <view class="prices">
        <text class="card-price ltr">{{ money(product.price) }}</text>
        <text v-if="discount > 0" class="old-price ltr">{{ money(product.oldPrice) }}</text>
      </view>
      <text class="fulfillment-tag" :class="{ international: product.fulfillmentSource === 'china' }">
        {{ t(product.fulfillmentSource === 'china' ? 'international' : 'local') }}
      </text>
    </view>
  </view>
</template>
<script setup>
import { computed, ref, watch } from 'vue';
import { state, go, toggleWish, toast } from '../store.js';
import { productName, money, t, errorText } from '../i18n.js';
import { thumbnailUrl } from '../core/commerce.js';
import { discountPercent } from '../core/product-detail.js';
import { productHasStock } from '../core/catalog-filter.js';
import LineIcon from './LineIcon.vue';

const props = defineProps({ product: { type: Object, required: true }, priority: Boolean });
const imageFailed = ref(false);
const primaryImage = computed(() => props.product?.images?.[0] || '/static/product-placeholder.png');
const imageSrc = computed(() => (imageFailed.value ? '/static/product-placeholder.png' : thumbnailUrl(primaryImage.value)));
const discount = computed(() => discountPercent(props.product?.price, props.product?.oldPrice));
const inStock = computed(() => productHasStock(props.product));

watch(primaryImage, () => {
  imageFailed.value = false;
});

function save() {
  try {
    toggleWish(props.product.id);
  } catch (e) {
    toast(errorText(e));
  }
}
</script>
