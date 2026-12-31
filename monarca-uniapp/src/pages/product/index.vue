<template>
  <AppShell :key="state.language" :title="t('details')" action="share" edge purchase :purchase-disabled="!maxQty" @action="shareProduct" @add="add(false)" @buy="add(true)">
    <view v-if="detailFailed && !product" class="error">{{ t('network') }}<button @click="refresh">{{ t('retry') }}</button></view>
    <text v-else-if="detailLoading && !product" class="muted">{{ t('loading') }}</text>
    <template v-else-if="product">
      <view class="product-stage" :style="stageStyle">
        <swiper class="detail-gallery" :style="stageStyle" dir="ltr" :current="galleryIndex" @change="galleryIndex = $event.detail.current">
          <swiper-item v-for="(photo, index) in gallery" :key="`${photo.url}-${index}-${stageRetryKey[photo.url] || 0}`">
            <button v-if="!stageFailed[photo.url]" class="stage-photo" :aria-label="t('zoom')" @click.stop="openPhoto(index)">
              <image
                v-if="index === 0 || Math.abs(galleryIndex - index) <= 1"
                class="detail-image"
                :class="{ 'zoomed-detail': photo.crop }"
                :src="photo.url"
                mode="aspectFit"
                :lazy-load="index > 0"
                :fade-show="true"
                :alt="productName(product)"
                @load="onStageImageLoad(photo.url, $event)"
                @error="onStageImageError(photo.url)"
              />
            </button>
            <view v-else class="stage-image-error">
              <text class="stage-error-text">{{ t('photoLoadFailed') }}</text>
              <button class="secondary stage-retry-btn" @click.stop="retryStageImage(photo.url)">{{ t('retry') }}</button>
            </view>
          </swiper-item>
        </swiper>
        <button class="wish-button" :class="{ saved: state.wish.includes(product.id) }" :aria-label="t('wishlist')" @click="saveWish">
          <LineIcon name="heart" :size="23" />
        </button>
        <ProductVideo v-if="product.videoUrl" :key="product.videoUrl"
          :src="pageVisible && !galleryOpen && !videoOpen ? product.videoUrl : ''"
          :poster="product.images[0]" @open="videoOpen = true" />
        <view class="stage-bottom-pills" :class="{ 'has-video': !!product.videoUrl }">
          <button
            v-if="product.videoUrl"
            class="stage-video-pill"
            :aria-label="text('تشغيل فيديو المنتج', 'Play product video')"
            @click.stop="openVideo"
          >
            <view class="stage-video-play" />
            <text>{{ text('فيديو', 'Video') }}</text>
          </button>
          <text class="photo-count ltr">{{ fullscreenInitialIndex + 1 }} / {{ fullscreenImages.length }}</text>
          <button class="zoom-hint" @click.stop="openPhoto(galleryIndex)">
            <LineIcon name="eye" :size="14" />
            <text>{{ t('zoom') }}</text>
          </button>
        </view>
      </view>

      <scroll-view v-if="gallery.length > 1 || product.videoUrl" class="product-thumbnails-scroll" dir="ltr" scroll-x :show-scrollbar="false"
        :scroll-into-view="thumbScrollTarget" scroll-with-animation>
        <view class="product-thumbnails">
          <button
            v-if="product.videoUrl"
            id="product-thumb-video"
            class="video-thumb-btn"
            :aria-label="text('تشغيل فيديو المنتج', 'Play product video')"
            @click="openVideo"
          >
            <view class="thumbnail-image video-thumb-media">
              <image v-if="product.images[0]" :src="product.images[0]" mode="aspectFill" />
              <view class="video-thumb-scrim">
                <view class="video-thumb-play" />
              </view>
            </view>
            <text v-if="colorImages.length === 1">{{ text('فيديو', 'Video') }}</text>
          </button>
          <button
            v-for="(photo, index) in gallery"
            :id="`product-thumb-${index}`"
            :key="`${photo.url}-${index}`"
            :class="{ selected: galleryIndex === index }"
            @click="galleryIndex = index"
          >
            <view class="thumbnail-image">
              <image :src="thumbnailUrl(photo.url)" :class="{ 'zoomed-detail': photo.crop }" mode="aspectFill" :lazy-load="index > 3" />
            </view>
            <text v-if="colorImages.length === 1">{{ photo.crop ? t('detailPhoto') : t('fullPhoto') }}</text>
          </button>
        </view>
      </scroll-view>

      <view class="product-content">
        <view class="product-summary">
          <view class="product-price-band">
            <view class="product-price-main">
              <text class="detail-price ltr">{{ money(product.price) }}</text>
              <text v-if="discount > 0" class="old-price ltr">{{ money(product.oldPrice) }}</text>
              <text v-if="discount > 0" class="discount-pill ltr">-{{ discount }}%</text>
            </view>
            <text v-if="!productInStock" class="stock-pill out">{{ t('soldOut') }}</text>
            <text v-else-if="stockStatus.lowStock" class="stock-pill low">{{ t('lowStock') }}</text>
          </view>
          <view class="iqd-product-reference">
            <text class="ltr">≈ {{ iqdReference(product.price) }}</text>
            <text>{{ t('iqdCardEstimate') }}</text>
          </view>

          <text class="detail-title">{{ productName(product) }}</text>

          <view class="product-meta-row">
            <text class="fulfillment-tag" :class="{ international: product.fulfillmentSource === 'china' }">
              {{ t(product.fulfillmentSource === 'china' ? 'international' : 'local') }}
            </text>
            <text v-if="product.material" class="product-material-inline">{{ product.material }}</text>
          </view>
        </view>

        <view class="product-rule" />

        <template v-if="product.colors && product.colors.length">
          <view class="option-title">
            <text>{{ t('color') }}: {{ colorName(color, product) }}</text>
            <text class="muted ltr">{{ product.colors.length }}</text>
          </view>
          <view class="product-colors">
            <button
              v-for="c in product.colors"
              :key="c"
              class="color-option-pill"
              :class="{ selected: color === c, soldout: !colorHasStock(c) }"
              :aria-pressed="color === c"
              @click="color = c"
            >
              <image
                v-if="colorPhoto(c)"
                class="color-option-thumb"
                :src="thumbnailUrl(colorPhoto(c))"
                mode="aspectFill"
                lazy-load
              />
              <view v-else class="color-swatch" :style="{ backgroundColor: colorSwatch(c, product) }" />
              <text class="color-option-label">{{ colorName(c, product) }}</text>
            </button>
          </view>
          <text v-if="colorPhotoMissing" class="muted variant-note">
            {{ text('لا توجد صور مخصصة لهذا اللون؛ الصور المعروضة مرجعية.', 'No photos are assigned to this colour; showing reference images.') }}
          </text>
        </template>

        <view class="option-title">
          <view class="option-title-main">
            <text>{{ t('size') }}:</text>
            <text :class="{ ltr: size && size !== 'مقاس موحّد' }">{{ sizeLabel(size) || t('chooseSize') }}</text>
          </view>
          <button class="text-button" @click="showSizeGuide">{{ t('sizeGuide') }}</button>
        </view>
        <view class="product-sizes">
          <button
            v-for="s in product.sizes"
            :key="s"
            :class="{ selected: size === s, ltr: s !== 'مقاس موحّد' }"
            :disabled="isSizeDisabled(s)"
            @click="size = s"
          >
            {{ sizeLabel(s) }}
          </button>
        </view>
        <text v-if="hasUnavailableSizes" class="muted variant-note">{{ t('sizeUnavailableHint') }}</text>

        <button class="ask-whatsapp" @click="askOnWhatsApp">
          <LineIcon name="whatsapp" :size="20" />
          <text>{{ product.gender === 'men' ? text('اسأل عن هالقطعة على واتساب', 'Ask about this item on WhatsApp') : text('اسألي عن هالقطعة على واتساب', 'Ask about this item on WhatsApp') }}</text>
        </button>

        <view class="quantity-row">
          <view class="quantity-meta">
            <text class="quantity-label">{{ t('quantity') }}</text>
            <text v-if="stockStatus.kind === 'sold_out'" class="stock-status out">{{ t('soldOut') }}</text>
            <text v-else-if="stockStatus.kind === 'color_sold_out' || stockStatus.kind === 'variant_sold_out'" class="stock-status out">{{ t('optionSoldOut') }}</text>
            <text v-else-if="stockStatus.kind === 'choose_size'" class="stock-status hint">{{ t('chooseSizeStock') }}</text>
            <view v-else-if="stockStatus.kind === 'low_stock'" class="stock-status-inline low">
              <text>{{ t('onlyLeft') }}</text>
              <text class="ltr">{{ stockStatus.count }}</text>
            </view>
            <view v-else class="stock-status-inline ok">
              <text>{{ t('stock') }}:</text>
              <text class="ltr">{{ stockStatus.count }}</text>
            </view>
          </view>
          <view class="stepper ltr">
            <button :disabled="qty <= 1" :aria-label="text('تقليل الكمية', 'Decrease quantity')" @click="qty = Math.max(1, qty - 1)">−</button>
            <text>{{ qty }}</text>
            <button :disabled="!canIncreaseQty" :aria-label="text('زيادة الكمية', 'Increase quantity')" @click="qty = Math.min(maxQty, qty + 1)">+</button>
          </view>
        </view>

        <view class="product-delivery">
          <button @click="go('address')">
            <LineIcon name="pin" :size="20" />
            <view>
              <text>{{ t('address') }}</text>
              <text class="muted">{{ state.addresses.find(a => a.id === state.selectedAddressId)?.city || text('العراق', 'Iraq') }}</text>
            </view>
            <LineIcon name="chevron" :size="17" :mirror="state.language === 'ar'" />
          </button>
          <view><LineIcon name="truck" :size="18" /><text>{{ t(product.fulfillmentSource === 'china' ? 'international' : 'local') }}</text></view>
          <view><LineIcon name="return" :size="18" /><text>{{ t('deliveryReturns') }}</text></view>
          <view><LineIcon name="card" :size="18" /><text>{{ t('cardOnly') }}</text></view>
        </view>

        <view v-for="section in ['aboutPiece', 'material', 'deliveryReturns']" :key="section" class="product-accordion">
          <button @click="expanded[section] = !expanded[section]">
            <text>{{ t(section) }}</text>
            <LineIcon :name="expanded[section] ? 'minus' : 'plus'" :size="16" />
          </button>
          <view v-if="expanded[section]">
            <text v-if="section === 'aboutPiece'" class="body-copy">{{ product.measure || product.material }}</text>
            <template v-else-if="section === 'material'">
              <text class="body-copy">{{ product.fabric || product.material }}</text>
              <text class="body-copy">{{ product.care }}</text>
            </template>
            <template v-else>
              <text class="body-copy">{{ t(product.fulfillmentSource === 'china' ? 'international' : 'local') }}</text>
              <button class="text-button" @click="go('policy', { type: 'shipping' })">{{ t('policies') }}</button>
            </template>
          </view>
        </view>
      </view>

      <view class="related-products">
        <view class="section-head">
          <text class="section-title">{{ t('completeLook') }}</text>
          <button class="text-button" @click="go('catalog')">{{ t('viewAll') }}</button>
        </view>
        <view class="product-grid"><ProductCard v-for="p in related" :key="p.id" :product="p" /></view>
      </view>
    </template>
    <EmptyState v-else :title="t('unavailable')" />
    <ProductVideoPlayer v-if="videoOpen && product?.videoUrl" :key="product.videoUrl"
      :src="product.videoUrl" :poster="product.images[0]" @close="videoOpen = false" />
    <ProductGallery
      :open="galleryOpen"
      :images="fullscreenImages"
      :initial-index="fullscreenInitialIndex"
      :image-colors="product?.imageColors || {}"
      :color-options="product?.colorOptions || []"
      :name="product ? productName(product) : ''"
      @change="syncGalleryIndex"
      @close="closeGallery"
    />
  </AppShell>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { onLoad, onBackPress, onHide, onShow } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import EmptyState from '../../components/EmptyState.vue';
import ProductGallery from '../../components/ProductGallery.vue';
import ProductVideo from '../../components/ProductVideo.vue';
import ProductVideoPlayer from '../../components/ProductVideoPlayer.vue';
import LineIcon from '../../components/LineIcon.vue';
import ProductCard from '../../components/ProductCard.vue';
import { state, addCart, toggleWish, go, toast, loadProductsById, recordProductView, openExternal } from '../../store.js';
import { productWhatsAppUrl } from '../../core/whatsapp.js';
import { t, text, productName, money, iqdReference, errorText, colorName, colorSwatch } from '../../i18n.js';
import { thumbnailUrl, validateVariant, lineKey, sizeName, imagesForColor, relatedProducts, departmentOf, kidsSizeLabel } from '../../core/commerce.js';
import { uniquePhotos, toFullscreenIndex, toStageIndex } from '../../core/gallery.js';
import { productHasStock } from '../../core/catalog-filter.js';
import {
  discountPercent,
  colorThumbnail,
  colorHasAvailableStock,
  sizeAvailableStock,
  pickInitialColor,
  pickValidSize,
  variantStockStatus,
  resolvePrimaryStageSize,
  detailStageHeight
} from '../../core/product-detail.js';

const id = ref(0);
const color = ref('');
const size = ref('');
const qty = ref(1);
const galleryIndex = ref(0);
const expanded = ref({});
const galleryOpen = ref(false);
const videoOpen = ref(false);
const pageVisible = ref(true);
const instance = getCurrentInstance();
const stageFailed = ref({});
const stageRetryKey = ref({});
const stageImageSizes = ref({});
const stageViewport = ref({ width: 390, height: 812 });
const measuredStageWidth = ref(0);

function measureStageViewport() {
  try {
    const info = uni.getSystemInfoSync();
    if (info?.windowWidth > 0 && info?.windowHeight > 0) {
      stageViewport.value = { width: Math.min(info.windowWidth, 760), height: info.windowHeight };
      return;
    }
  } catch {}
  // #ifdef H5
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    stageViewport.value = { width: Math.min(window.innerWidth, 760), height: window.innerHeight };
  }
  // #endif
}

function measureStageRect() {
  measureStageViewport();
  nextTick(() => {
    try {
      const query = instance?.proxy
        ? uni.createSelectorQuery().in(instance.proxy)
        : uni.createSelectorQuery();
      query.select('.product-stage').boundingClientRect(rect => {
        if (rect?.width > 0) {
          measuredStageWidth.value = Math.round(rect.width);
        }
      }).exec();
    } catch {}
  });
}
measureStageViewport();

const product = computed(() => state.products.find(p => p.id === id.value));
const productInStock = computed(() => productHasStock(product.value));
const discount = computed(() => discountPercent(product.value?.price, product.value?.oldPrice));
const stockStatus = computed(() => variantStockStatus(product.value, color.value, size.value));
const selectedStock = computed(() => sizeAvailableStock(product.value, color.value, size.value));
const maxQty = computed(() => Math.min(99, Math.max(0, selectedStock.value)));
const canIncreaseQty = computed(() => productInStock.value && maxQty.value > 0 && qty.value < maxQty.value);

const colorHasStock = key => colorHasAvailableStock(product.value, key);
const colorPhoto = key => colorThumbnail(product.value, key);
const isSizeDisabled = s => sizeAvailableStock(product.value, color.value, s) < 1;
const hasUnavailableSizes = computed(() => Boolean(product.value?.sizes?.some(s => isSizeDisabled(s))));

const colorImages = computed(() => imagesForColor(product.value, color.value));
const fullscreenImages = computed(() => uniquePhotos(colorImages.value));
const fullscreenInitialIndex = computed(() => toFullscreenIndex(galleryIndex.value, fullscreenImages.value.length));
const hasColorImages = computed(() => colorImages.value.some(url => product.value?.imageColors?.[url] === color.value));
const colorPhotoMissing = computed(() => (product.value?.colors?.length || 0) > 1 && !hasColorImages.value);
const gallery = computed(() => {
  const photos = colorImages.value.map(url => ({ url }));
  return photos.length === 1 ? [...photos, { url: photos[0].url, crop: true }] : photos;
});
const thumbScrollTarget = computed(() =>
  galleryIndex.value === 0 && product.value?.videoUrl
    ? 'product-thumb-video'
    : `product-thumb-${galleryIndex.value}`
);
const primaryStageSize = computed(() =>
  resolvePrimaryStageSize(gallery.value, stageImageSizes.value, stageFailed.value)
);
const effectiveStageWidth = computed(() =>
  measuredStageWidth.value > 0 ? measuredStageWidth.value : stageViewport.value.width
);
const stageHeight = computed(() =>
  detailStageHeight({
    stageWidth: effectiveStageWidth.value,
    windowHeight: stageViewport.value.height,
    imageWidth: primaryStageSize.value?.width || 0,
    imageHeight: primaryStageSize.value?.height || 0,
    hasVideo: Boolean(product.value?.videoUrl)
  })
);
const stageStyle = computed(() => ({ height: `${stageHeight.value}px` }));

function syncDefaultSelection() {
  if (!product.value) return;
  const nextColor = pickInitialColor(product.value, color.value);
  if (nextColor !== color.value) color.value = nextColor;
  const nextSize = pickValidSize(product.value, color.value, size.value);
  if (nextSize !== size.value) size.value = nextSize;
}

watch(id, () => {
  color.value = '';
  size.value = '';
  qty.value = 1;
  galleryIndex.value = 0;
  galleryOpen.value = false;
  videoOpen.value = false;
  expanded.value = {};
  stageFailed.value = {};
  stageRetryKey.value = {};
  syncDefaultSelection();
});

watch(product, next => {
  syncDefaultSelection();
  if (next) measureStageRect();
}, { immediate: true });

watch(color, (nextColor, prevColor) => {
  galleryIndex.value = 0;
  // A tap on another colour changes the photo at the top of the page; bring it into view.
  if (prevColor && nextColor && nextColor !== prevColor) {
    uni.pageScrollTo({ scrollTop: 0, duration: 250 });
  }
  if (product.value) {
    size.value = pickValidSize(product.value, nextColor, size.value);
  }
});

watch(() => colorImages.value.join('|'), () => {
  galleryIndex.value = 0;
});

watch(() => product.value?.videoUrl, () => { videoOpen.value = false; });

watch(videoOpen, open => {
  if (open) galleryOpen.value = false;
});

watch(galleryOpen, open => {
  if (open) videoOpen.value = false;
});

watch([color, size, maxQty], () => {
  qty.value = Math.max(1, Math.min(qty.value, maxQty.value || 1));
});

const related = computed(() =>
  relatedProducts(
    state.products,
    product.value,
    departmentOf(product.value, state.department),
    4
  )
);

function onStageImageLoad(url, event) {
  const width = Number(event?.detail?.width) || 0;
  const height = Number(event?.detail?.height) || 0;
  if (width > 0 && height > 0) {
    stageImageSizes.value = { ...stageImageSizes.value, [url]: { width, height } };
  }
}

function onStageImageError(url) {
  stageFailed.value = { ...stageFailed.value, [url]: true };
}

function retryStageImage(url) {
  const nextFailed = { ...stageFailed.value };
  delete nextFailed[url];
  stageFailed.value = nextFailed;
  stageRetryKey.value = { ...stageRetryKey.value, [url]: (stageRetryKey.value[url] || 0) + 1 };
}

function showSizeGuide() {
  if (product.value) go('size-guide', { id: product.value.id });
}

const detailLoading = ref(false);
const detailFailed = ref(false);
async function refresh() {
  detailLoading.value = true;
  detailFailed.value = false;
  try {
    await loadProductsById([id.value]);
    syncDefaultSelection();
  } catch {
    detailFailed.value = true;
  } finally {
    detailLoading.value = false;
  }
}

onLoad(options => {
  id.value = Number(options.id);
  recordProductView(id.value);
  measureStageRect();
  refresh();
});

onMounted(() => {
  measureStageRect();
  // #ifdef H5
  if (typeof window !== 'undefined') window.addEventListener('resize', measureStageRect);
  // #endif
});

onUnmounted(() => {
  // #ifdef H5
  if (typeof window !== 'undefined') window.removeEventListener('resize', measureStageRect);
  // #endif
});

onBackPress(() => {
  if (videoOpen.value) {
    videoOpen.value = false;
    return true;
  }
  if (galleryOpen.value) {
    galleryOpen.value = false;
    return true;
  }
});

onShow(() => {
  pageVisible.value = true;
  measureStageRect();
});
onHide(() => {
  pageVisible.value = false;
  videoOpen.value = false;
  galleryOpen.value = false;
});

function saveWish() {
  try {
    toggleWish(id.value);
  } catch (e) {
    toast(errorText(e));
  }
}

function openVideo() {
  if (!product.value?.videoUrl) return;
  galleryOpen.value = false;
  videoOpen.value = true;
}

function openPhoto(index) {
  if (!fullscreenImages.value.length || videoOpen.value) return;
  galleryIndex.value = index;
  galleryOpen.value = true;
}

function syncGalleryIndex(index) {
  galleryIndex.value = toStageIndex(index, fullscreenImages.value.length, gallery.value.length, galleryIndex.value);
}

function closeGallery(index) {
  if (index != null) syncGalleryIndex(index);
  galleryOpen.value = false;
}

function sizeLabel(value) {
  if (!value) return '';
  const english = state.language === 'en';
  return kidsSizeLabel(value, product.value, english) || sizeName(value, english);
}

function askOnWhatsApp() {
  if (!product.value) return;
  openExternal(productWhatsAppUrl({
    id: id.value,
    name: productName(product.value),
    color: color.value ? colorName(color.value, product.value) : '',
    size: size.value ? sizeLabel(size.value) : '',
    english: state.language === 'en',
  }));
}

function shareProduct() {
  uni.setClipboardData({ data: `https://itsmonarca.com/#product/${id.value}` });
}

function add(buy) {
  const line = { productId: id.value, color: color.value, size: size.value, qty: qty.value };
  if (!validateVariant(product.value, line)) {
    toast(t('choose'));
    return;
  }
  try {
    if (buy) {
      if (state.cart.length) {
        const existing = state.cart.find(item => lineKey(item) === lineKey(line));
        if (!validateVariant(product.value, { ...line, qty: line.qty + (existing?.qty || 0) })) {
          toast(t('unavailable'));
          return;
        }
        addCart(line);
        go('cart');
        return;
      }
      uni.setStorageSync('monarca-buy-now', line);
      go('checkout', { source: 'buy' });
    } else {
      const existing = state.cart.find(x => lineKey(x) === lineKey(line));
      if (!validateVariant(product.value, { ...line, qty: qty.value + (existing?.qty || 0) })) {
        toast(t('unavailable'));
        return;
      }
      addCart(line);
      toast(t('added'));
    }
  } catch (e) {
    toast(errorText(e));
  }
}
</script>

<style scoped>
.product-stage .stage-photo {
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.stage-photo .detail-image {
  pointer-events: none;
}
</style>
