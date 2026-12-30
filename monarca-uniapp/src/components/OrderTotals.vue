<template>
  <view v-if="quote || fallbackSubtotal != null" class="totals">
    <template v-if="!quote">
      <view class="row"><text>{{ t('subtotal') }}</text><text class="ltr">{{ money(fallbackSubtotal) }}</text></view>
      <view class="row total"><text>{{ t('total') }}</text><text class="ltr">{{ money(fallbackSubtotal) }}</text></view>
    </template>
    <template v-else>
    <view class="row"><text>{{ t('subtotal') }}</text><text class="ltr">{{ money(quote.subtotal) }}</text></view>
    <view v-if="Number(quote.discount)" class="row"><text>{{ t('discount') }}</text><text class="ltr">− {{ money(quote.discount) }}</text></view>
    <view class="row"><text>{{ t('shipping') }}</text><text class="ltr">{{ money(quote.shippingFee) }}</text></view>
    <view class="row total"><text>{{ t('total') }}</text><text class="ltr">{{ money(quote.total) }}</text></view>
    <view v-if="showEstimate" class="iqd-total-reference"><text>{{ t('iqdCardEstimate') }}</text><text class="ltr">≈ {{ iqdReference(quote.total) }}</text></view>
    <view v-if="currency === 'AED'" class="row"><text>{{ t('due') }}</text><text class="ltr">{{ money(quote.chargeAmount ?? aedAmount(quote.total), 'AED') }}</text></view>
    </template>
  </view>
  <text v-if="showEstimate" class="iqd-rate-note">{{ t('iqdRateNote') }}</text>
</template>
<script setup>
import { computed } from 'vue';
import { t, money, iqdReference } from '../i18n.js';
import { aedAmount } from '../core/commerce.js';
const props = defineProps({ quote: Object, currency: { type: String, default: 'USD' }, showCardEstimate: Boolean, fallbackSubtotal: { type: Number, default: undefined } });
const showEstimate = computed(() => props.showCardEstimate && props.quote?.total != null && Number.isFinite(Number(props.quote.total)));
</script>
