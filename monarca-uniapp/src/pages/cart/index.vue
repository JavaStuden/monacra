<template>
  <AppShell :key="state.language" :title="t('bagTitle')" active="cart" class="cart-screen">
    <EmptyState v-if="!state.cart.length" :title="t('emptyBag')" />
    <template v-else>
      <view class="basket-intro">
        <text>{{ t('bagIntro') }}</text>
        <text class="muted"><text class="ltr">{{ totalItemCount }}</text> {{ totalItemCount === 1 ? text('قطعة', 'item') : t('pieces') }}</text>
      </view>
      <view class="select-all">
        <checkbox-group @change="selectAll($event.detail.value.length > 0)">
          <label><checkbox value="all" :checked="allSelected" color="#6a4c38" /><text>{{ t('selectAll') }}</text></label>
        </checkbox-group>
        <text class="muted"><text class="ltr">{{ selectedCount }}</text> {{ selectedCount === 1 ? text('قطعة', 'item') : t('pieces') }}</text>
      </view>

      <view
        v-for="line in state.cart"
        :key="lineKey(line)"
        class="line-item"
        :class="{ 'line-unselected': line.selected === false }"
      >
        <checkbox-group class="line-select" @change="selectLine(line, $event.detail.value.length > 0)">
          <checkbox :value="lineKey(line)" :checked="line.selected !== false" color="#6a4c38" />
        </checkbox-group>
        <image
          class="line-image"
          :src="thumbnailUrl(lineThumb(line))"
          mode="aspectFill"
          lazy-load
          @error="onImageError(line)"
          @click="go('product', { id: line.productId })"
        />
        <view class="line-body">
          <text class="line-name" @click="go('product', { id: line.productId })">{{ product(line) ? productName(product(line)) : '#' + line.productId }}</text>
          <button
            class="line-variant-row cart-variant-trigger"
            :disabled="!product(line)"
            :aria-label="`${t('editCartVariant')} · ${colorName(line.color, product(line))} · ${sizeName(line.size, state.language === 'en')}`"
            @click="openVariant(line)"
          >
            <view class="line-color-dot" :style="{ backgroundColor: colorSwatch(line.color, product(line)) }" />
            <text class="line-variant-text">{{ colorName(line.color, product(line)) }}</text>
            <text class="line-variant-sep">·</text>
            <text class="line-variant-text" :class="{ ltr: line.size && line.size !== 'مقاس موحّد' }">{{ sizeName(line.size, state.language === 'en') }}</text>
            <view v-if="product(line)" class="cart-variant-chevron"><LineIcon name="chevron" :size="12" /></view>
          </button>
          <view v-if="product(line)" class="line-price-row">
            <view class="line-price-copy">
              <text class="line-price ltr">{{ money(lineSubtotal(line)) }}</text>
              <text v-if="line.qty > 1 && product(line)" class="line-unit-price ltr">{{ money(product(line).price) }} × {{ line.qty }}</text>
            </view>
            <view class="stepper line-quantity-stepper ltr">
              <button
                :disabled="line.qty <= 1"
                :aria-label="text('تقليل الكمية', 'Decrease quantity')"
                @click="change(line, -1)"
              >−</button>
              <text>{{ line.qty }}</text>
              <button
                :disabled="!canIncrease(line)"
                :aria-label="text('زيادة الكمية', 'Increase quantity')"
                @click="change(line, 1)"
              >+</button>
            </view>
          </view>
          <text v-else class="muted">{{ productsLoading ? t('loading') : productsFailed
            ? text('تعذّر تحميل تفاصيل المنتج', 'Could not load product details')
            : text('هذا المنتج لم يعد متاحاً', 'This item is no longer available') }}</text>
          <view v-if="product(line)" class="line-meta-row">
            <text class="fulfillment-tag" :class="{ international: product(line)?.fulfillmentSource === 'china' }">
              {{ t(product(line)?.fulfillmentSource === 'china' ? 'international' : 'local') }}
            </text>
            <text v-if="lineLimit(line) < 1" class="line-stock-note out">{{ t('optionSoldOut') }}</text>
            <text v-else-if="line.qty > lineLimit(line)" class="line-stock-note out">{{ t('stock') }}: <text class="ltr">{{ lineLimit(line) }}</text></text>
            <text v-else-if="lineLimit(line) <= 3" class="line-stock-note low">{{ t('onlyLeft') }} <text class="ltr">{{ lineLimit(line) }}</text></text>
            <text v-else class="line-stock-note">{{ t('stock') }}: <text class="ltr">{{ lineLimit(line) }}</text></text>
          </view>
          <view class="line-controls">
            <view class="line-secondary-actions">
              <button class="text-button small" @click="saveForLater(line)">{{ t('saveForLater') }}</button>
              <button class="line-remove" :aria-label="t('remove')" @click="remove(line)"><LineIcon name="trash" :size="18" /></button>
            </view>
          </view>
        </view>
      </view>

      <view v-if="error" class="row">
        <text class="error">{{ error }}</text>
        <button class="text-button" @click="update()">{{ t('retry') }}</button>
      </view>
      <OrderTotals show-card-estimate :quote="quote" :fallback-subtotal="selectedSubtotal" />
      <view class="cart-checkout-bar">
        <view class="cart-checkout-summary" aria-live="polite">
          <template v-if="quote?.total != null || selectedSubtotal != null">
            <text>{{ t(quote?.total != null ? 'total' : 'subtotal') }}</text>
            <text class="cart-summary-amount ltr">{{ money(quote?.total ?? selectedSubtotal) }}</text>
          </template>
          <text v-else>{{ selectedCount ? t('pricePending') : t('cartNothingSelected') }}</text>
          <text v-if="loading && selectedCount" class="cart-summary-status">{{ t('cartCheckingDelivery') }}</text>
        </view>
        <button
          class="primary cart-checkout-btn"
          :disabled="!selectedCount || hasSelectedStockIssue"
          @click="go('checkout')"
        >
          <text>{{ t('checkout') }}</text>
          <LineIcon name="arrow" :size="17" :mirror="state.language === 'en'" />
        </button>
      </view>
      <view class="assurances"><LineIcon name="shield" :size="18" /><text>{{ t('stripeNote') }}</text></view>

      <view v-if="editLine && editProduct" class="filter-sheet-mask" @click.self="closeVariant" @touchmove.stop.prevent>
        <view class="filter-sheet cart-variant-sheet" role="dialog" aria-modal="true" :aria-label="t('editCartVariant')" @click.stop>
          <view class="filter-sheet-head">
            <image class="cart-variant-preview" :src="thumbnailUrl(cartLineThumbnail(editProduct, draft))" mode="aspectFit" />
            <view class="cart-variant-heading">
              <text class="filter-sheet-title">{{ t('editCartVariant') }}</text>
              <text class="line-name">{{ productName(editProduct) }}</text>
              <text class="line-price ltr">{{ money(editProduct.price) }}</text>
            </view>
            <button class="filter-sheet-close" :aria-label="t('cancel')" @click="closeVariant"><LineIcon name="close" :size="18" /></button>
          </view>
          <scroll-view scroll-y class="filter-sheet-body" @touchmove.stop>
            <view class="filter-sheet-content">
              <view>
                <text class="filter-group-title">{{ t('color') }}</text>
                <view class="filter-chip-group">
                  <button v-for="option in editProduct.colors" :key="option" class="filter-chip cart-variant-option"
                    :class="{ active: draft.color === option }" :aria-pressed="draft.color === option"
                    :disabled="!colorHasAvailableStock(editProduct, option)" @click="chooseColor(option)">
                    <view class="line-color-dot" :style="{ backgroundColor: colorSwatch(option, editProduct) }" />
                    <text>{{ colorName(option, editProduct) }}</text>
                  </button>
                </view>
              </view>
              <view>
                <text class="filter-group-title">{{ t('size') }}</text>
                <view class="filter-chip-group">
                  <button v-for="option in editProduct.sizes" :key="option" class="filter-chip cart-variant-option"
                    :class="{ active: draft.size === option }" :aria-pressed="draft.size === option"
                    :disabled="!sizeAvailableStock(editProduct, draft.color, option)" @click="draft.size = option">
                    <text :class="{ ltr: option !== 'مقاس موحّد' }">{{ sizeName(option, state.language === 'en') }}</text>
                  </button>
                </view>
              </view>
              <text v-if="draft.size && !editedCart" class="catalog-filter-error">{{ t('cartVariantQuantityUnavailable') }}</text>
            </view>
          </scroll-view>
          <view class="filter-sheet-footer">
            <button class="secondary" @click="closeVariant">{{ t('cancel') }}</button>
            <button class="primary" :disabled="!editedCart" @click="saveVariant">{{ t('confirm') }}</button>
          </view>
        </view>
      </view>
    </template>
  </AppShell>
</template>

<script setup>
import { computed, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import AppShell from '../../components/AppShell.vue';
import EmptyState from '../../components/EmptyState.vue';
import OrderTotals from '../../components/OrderTotals.vue';
import LineIcon from '../../components/LineIcon.vue';
import { state, go, persist, loadProductsById, toast } from '../../store.js';
import { t, text, money, productName, errorText, colorName, colorSwatch } from '../../i18n.js';
import { thumbnailUrl, lineKey, sizeName } from '../../core/commerce.js';
import {
  cartLineStockLimit,
  canIncreaseCartLine,
  updateCartLineQty,
  toggleCartLineSelected,
  removeCartLine,
  cartLineThumbnail,
  cartLineSubtotal,
  cartLineInvalid,
  replaceCartLineVariant
} from '../../core/cart.js';
import { colorHasAvailableStock, sizeAvailableStock, pickValidSize } from '../../core/product-detail.js';
import { api } from '../../api.js';

const quote = ref(null);
const error = ref('');
const loading = ref(false);
const failedThumbs = ref({});
let sequence = 0;
const productsLoading = ref(false);
const productsFailed = ref(false);
let productSequence = 0;
let refreshingProducts;

const product = line => state.products.find(p => p.id === line.productId);
const totalItemCount = computed(() => state.cart.reduce((n, l) => n + l.qty, 0));
const selectedLines = computed(() => state.cart.filter(l => l.selected !== false));
const selectedCount = computed(() => selectedLines.value.reduce((n, l) => n + l.qty, 0));
const allSelected = computed(() => state.cart.length > 0 && state.cart.every(l => l.selected !== false));
const hasSelectedStockIssue = computed(() =>
  state.products.length > 0 && selectedLines.value.some(line => cartLineInvalid(product(line), line))
);

const lineLimit = line => cartLineStockLimit(product(line), line);
const canIncrease = line => canIncreaseCartLine(product(line), line);
const lineSubtotal = line => cartLineSubtotal(product(line), line);
const lineThumb = line => (failedThumbs.value[lineKey(line)] ? '/static/product-placeholder.png' : cartLineThumbnail(product(line), line));
const selectedSubtotal = computed(() => selectedLines.value.reduce((sum, line) => sum + lineSubtotal(line), 0));
const editLine = ref(null);
const draft = ref({ color: '', size: '' });
const editProduct = computed(() => editLine.value ? product(editLine.value) : null);
const editedCart = computed(() => editProduct.value && draft.value.color && draft.value.size
  ? replaceCartLineVariant(state.cart, editLine.value, draft.value, editProduct.value)
  : null);

function onImageError(line) {
  failedThumbs.value = { ...failedThumbs.value, [lineKey(line)]: true };
}

function openVariant(line) {
  const currentProduct = product(line);
  if (!currentProduct) return;
  editLine.value = line;
  draft.value = { color: line.color, size: line.size };
}

function closeVariant() {
  editLine.value = null;
}

function chooseColor(color) {
  draft.value = { ...draft.value, color, size: pickValidSize(editProduct.value, color, draft.value.size) };
}

function saveVariant() {
  const nextCart = editedCart.value;
  if (!nextCart) return;
  state.cart = nextCart;
  try {
    persist();
    closeVariant();
    update();
  } catch (e) {
    toast(errorText(e));
  }
}

function selectLine(line, selected) {
  state.cart = toggleCartLineSelected(state.cart, line, selected);
  try {
    persist();
    update();
  } catch (e) {
    toast(errorText(e));
  }
}

function selectAll(selected) {
  state.cart = state.cart.map(line => ({ ...line, selected }));
  try {
    persist();
    update();
  } catch (e) {
    toast(errorText(e));
  }
}

function saveForLater(line) {
  if (!state.wish.includes(line.productId)) state.wish.push(line.productId);
  remove(line);
}

async function update() {
  const token = ++sequence;
  quote.value = null;
  error.value = '';
  loading.value = true;
  try {
    if (refreshingProducts) await refreshingProducts;
    if (token !== sequence) return;
    const selected = state.cart.filter(l => l.selected !== false);
    if (selected.length) {
      const result = await api.quote(selected, '');
      if (token === sequence) quote.value = result;
    }
  } catch (e) {
    if (token === sequence) error.value = errorText(e);
  } finally {
    if (token === sequence) loading.value = false;
  }
}

function change(line, delta) {
  const result = updateCartLineQty(state.cart, line, delta, product(line));
  if (!result.changed) return;
  state.cart = result.cart;
  try {
    persist();
    update();
  } catch (e) {
    toast(errorText(e));
  }
}

function remove(line) {
  state.cart = removeCartLine(state.cart, line);
  try {
    persist();
    update();
  } catch (e) {
    toast(errorText(e));
  }
}

onShow(() => {
  failedThumbs.value = {};
  const token = ++productSequence;
  productsLoading.value = true;
  productsFailed.value = false;
  refreshingProducts = loadProductsById(state.cart.map(line => line.productId))
    .catch(() => { if (token === productSequence) productsFailed.value = true; })
    .finally(() => {
      if (token === productSequence) {
        productsLoading.value = false;
        refreshingProducts = null;
      }
    });
  update();
});
</script>
