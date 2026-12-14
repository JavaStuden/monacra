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
          :src="lineThumb(line)"
          mode="aspectFill"
          lazy-load
          @error="onImageError(line)"
          @click="go('product', { id: line.productId })"
        />
        <view class="line-body">
          <text class="line-name" @click="go('product', { id: line.productId })">{{ product(line) ? productName(product(line)) : '#' + line.productId }}</text>
          <view class="line-variant-row">
            <view class="line-color-dot" :style="{ backgroundColor: colorSwatch(line.color, product(line)) }" />
            <text class="line-variant-text">{{ colorName(line.color, product(line)) }}</text>
            <text class="line-variant-sep">·</text>
            <text class="line-variant-text" :class="{ ltr: line.size && line.size !== 'مقاس موحّد' }">{{ sizeName(line.size, state.language === 'en') }}</text>
          </view>
          <view v-if="product(line)" class="line-price-row">
            <text class="line-price ltr">{{ money(lineSubtotal(line)) }}</text>
            <text v-if="line.qty > 1 && product(line)" class="line-unit-price ltr">{{ money(product(line).price) }} × {{ line.qty }}</text>
          </view>
          <text v-else class="muted">{{ state.loading ? t('loading') : state.catalogError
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
        </view>

        <view class="line-controls">
          <view class="stepper ltr">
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
          <view class="line-secondary-actions">
            <button class="text-button small" @click="go('product', { id: line.productId })">{{ t('edit') }}<LineIcon name="edit" :size="13" /></button>
            <button class="text-button small" @click="saveForLater(line)">{{ t('saveForLater') }}</button>
            <button class="line-remove" :aria-label="t('remove')" @click="remove(line)"><LineIcon name="trash" :size="18" /></button>
          </view>
        </view>
      </view>

      <view v-if="error" class="row">
        <text class="error">{{ error }}</text>
        <button class="text-button" @click="update()">{{ t('retry') }}</button>
      </view>
      <OrderTotals show-card-estimate :quote="quote" />
      <view class="cart-checkout-bar">
        <button
          class="primary cart-checkout-btn"
          :disabled="quote?.total == null || loading || !!error || !selectedCount || hasSelectedStockIssue"
          @click="go('checkout')"
        >
          <text v-if="loading">{{ text('جارٍ حساب الإجمالي…', 'Calculating total…') }}</text>
          <template v-else>
            <text>{{ t('checkout') }}</text>
            <template v-if="quote && quote.total != null">
              <text class="cart-checkout-sep">·</text>
              <text class="ltr">{{ money(quote.total) }}</text>
            </template>
            <LineIcon name="arrow" :size="17" :mirror="state.language === 'en'" />
          </template>
        </button>
      </view>
      <view class="assurances"><LineIcon name="shield" :size="18" /><text>{{ t('stripeNote') }}</text></view>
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
import { state, go, persist, refreshProducts, toast } from '../../store.js';
import { t, text, money, productName, errorText, colorName, colorSwatch } from '../../i18n.js';
import { lineKey, sizeName } from '../../core/commerce.js';
import {
  cartLineStockLimit,
  canIncreaseCartLine,
  updateCartLineQty,
  toggleCartLineSelected,
  removeCartLine,
  cartLineThumbnail,
  cartLineSubtotal,
  cartLineInvalid
} from '../../core/cart.js';
import { api } from '../../api.js';

const quote = ref(null);
const error = ref('');
const loading = ref(false);
const failedThumbs = ref({});
let sequence = 0;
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

function onImageError(line) {
  failedThumbs.value = { ...failedThumbs.value, [lineKey(line)]: true };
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
    // Edits during a catalogue refresh supersede earlier quotes and share the same refresh.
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
  // On a failed product refresh, the server quote still validates the selected lines.
  refreshingProducts = refreshProducts().catch(() => {}).finally(() => { refreshingProducts = null; });
  update();
});
</script>
