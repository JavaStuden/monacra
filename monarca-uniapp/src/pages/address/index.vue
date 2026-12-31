<template>
  <AppShell :key="state.language" :title="t('addresses')">
    <view v-for="a in state.addresses" :key="a.id" class="card" :class="{ 'selected-card': state.selectedAddressId === a.id }"><view @click="select(a)"><text>{{ a.name }}</text><text class="muted">{{ [a.city, a.area, a.street].join(' · ') }}</text><text class="ltr">{{ a.phone }}</text></view><button class="text-button" @click="edit(a)">{{ t('edit') }}</button></view>
    <text class="eyebrow">YOUR ADDRESS</text><text class="section-title">{{ draft.id ? t('edit') : t('addAddress') }}</text><text class="muted body-copy">{{ t('myAddress') }}</text>
    <view class="address-form"><label v-for="key in fields" :key="key" class="field" :class="'field-' + key"><text class="field-label">{{ t(key) }}{{ required.includes(key) ? ' *' : '' }}</text><view v-if="key === 'phone'" class="phone-row"><picker :range="countryLabels" :value="countryIndex" @change="countryIndex = Number($event.detail.value)"><view class="phone-country" :aria-label="countryLabels[countryIndex]">{{ COUNTRIES[countryIndex].flag }} +{{ COUNTRIES[countryIndex].dial }} ▾</view></picker><input v-model="phoneLocal" class="phone-local" :aria-label="t('phone')" type="tel" maxlength="20" :placeholder="COUNTRIES[countryIndex].dial === '964' ? '7xx xxx xxxx' : ''" /></view><input v-else v-model="draft[key]" :aria-label="t(key)" type="text" maxlength="100" /></label></view>
    <text v-if="error" class="error">{{ error }}</text><button class="primary" @click="save">{{ t('save') }}</button>
  </AppShell>
</template>
<script setup>
import { ref, computed } from 'vue'; import { COUNTRIES, joinPhone, splitPhone } from '../../core/phone.js'; import AppShell from '../../components/AppShell.vue'; import { state, persist, toast } from '../../store.js'; import { t, errorText } from '../../i18n.js'; import { addressValid } from '../../core/commerce.js';
const fields = ['name', 'phone', 'city', 'locality', 'area', 'street', 'landmark', 'building', 'apartment'], required = ['name', 'phone', 'city', 'area', 'street'];
const draft = ref(Object.fromEntries(fields.map(key => [key, '']))), error = ref('');
// Iraq (+964) is filled in by default; the customer can pick another country.
const countryIndex = ref(0), phoneLocal = ref('');
const countryLabels = computed(() => COUNTRIES.map(c => `${c.flag} ${state.language === 'en' ? c.en : c.ar} +${c.dial}`));
function edit(a) {
  draft.value = { ...a };
  const { dial, local } = splitPhone(a.phone);
  countryIndex.value = Math.max(0, COUNTRIES.findIndex(c => c.dial === dial));
  phoneLocal.value = local;
}
function select(a) { state.selectedAddressId = a.id; try { persist(); toast(t('save')); } catch (e) { error.value = errorText(e); } }
function save() {
  draft.value.phone = joinPhone(COUNTRIES[countryIndex.value].dial, phoneLocal.value) || '';
  if (!addressValid(draft.value)) { error.value = t('invalidAddress'); return; }
  try {
    const a = { ...draft.value, id: draft.value.id || `address-${Date.now()}`, label: `${draft.value.name} · ${draft.value.city} · ${draft.value.area}` };
    const index = state.addresses.findIndex(x => x.id === a.id); if (index >= 0) state.addresses[index] = a; else state.addresses.push(a);
    state.selectedAddressId = a.id; persist(); uni.navigateBack({ fail: () => toast(t('save')) });
  } catch (e) { error.value = errorText(e); }
}
</script>
