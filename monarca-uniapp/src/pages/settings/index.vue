<template>
  <AppShell :key="state.language" :title="t('settings')">
    <text class="section-title">{{ t('language') }}</text><view class="pair"><button class="secondary" @click="change('ar')">العربية</button><button class="secondary" @click="change('en')">English</button></view>
    <view class="notice">{{ t('currencyNote') }}</view>
    <!-- #ifdef APP-PLUS -->
    <view v-if="isIOS" class="card">
      <text class="section-title">{{ t('metaAdsTitle') }}</text>
      <template v-if="metaConfigured">
        <text class="body-copy">{{ t('metaAdsDisclosure') }}</text>
        <button class="secondary" :disabled="busy || status === 'restricted' || status === 'denied'"
          :loading="busy" @click="changeMetaConsent">{{ t(metaEnabled ? 'metaAdsStop' : 'metaAdsConsent') }}</button>
        <text class="muted">{{ t(message) }}</text>
      </template>
      <text v-else class="body-copy">{{ t('metaAdsUnavailable') }}</text>
    </view>
    <!-- #endif -->
    <button class="menu-row" @click="go('policy', { type: 'privacy' })">{{ t('privacy') }}</button>
    <view class="card"><text class="body-copy">{{ t('clearNote') }}</text><button class="secondary" @click="clear">{{ t('clearLocal') }}</button></view><text class="muted">Monarca · uni-app · 4.7.5</text>
  </AppShell>
</template>
<script setup>
import { onShow, onUnload } from '@dcloudio/uni-app'; import { ref, computed } from 'vue'; import AppShell from '../../components/AppShell.vue'; import { state, persist, go, setLanguage, toast } from '../../store.js'; import { t, errorText } from '../../i18n.js'; import { metaEventsConfigured, metaEventsEnabled, setMetaEventsEnabled, trackingStatus } from '../../core/meta-events.js';
const isIOS = ref(false), metaEnabled = ref(false), metaConfigured = ref(false), busy = ref(false), status = ref('');
const message = computed(() => {
  if (status.value === 'denied') return 'metaAdsDenied';
  if (status.value === 'restricted') return 'metaAdsRestricted';
  return metaEnabled.value ? 'metaAdsOn' : 'metaAdsOff';
});
function refreshConsent(visible = true) {
  if (!visible) return;
  // #ifdef APP-PLUS
  isIOS.value = uni.getSystemInfoSync().platform === 'ios';
  if (!isIOS.value) return;
  status.value = trackingStatus();
  metaConfigured.value = metaEventsConfigured() && status.value !== 'unavailable';
  metaEnabled.value = metaConfigured.value && metaEventsEnabled();
  // #endif
}
onShow(() => refreshConsent());
uni.$on('monarca-app-visible', refreshConsent);
onUnload(() => uni.$off('monarca-app-visible', refreshConsent));
function change(value) { try { setLanguage(value); } catch (e) { toast(errorText(e)); } }
async function changeMetaConsent() {
  if (busy.value) return;
  busy.value = true;
  try {
    const result = await setMetaEventsEnabled(!metaEnabled.value);
    if (result === 'error' || result === 'unavailable') toast(t('metaAdsSaveFailed'));
    if (result === 'notDetermined') toast(t('metaAdsNotDetermined'));
  } finally {
    busy.value = false;
    refreshConsent();
  }
}
function clear() { uni.showModal({ title: t('clearLocal'), content: t('clearNote'), confirmText: t('confirm'), cancelText: t('cancel'), success: result => { if (!result.confirm) return; try { state.addresses = []; state.selectedAddressId = ''; state.wish = []; persist(); } catch (e) { toast(errorText(e)); } } }); }
</script>
