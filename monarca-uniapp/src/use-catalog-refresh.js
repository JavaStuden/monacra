import { onBeforeUnmount, watch } from 'vue';
import { onHide, onShow, onUnload } from '@dcloudio/uni-app';
import { state, stopListing } from './store.js';

export function useCatalogRefresh(refresh, failed = () => state.catalogError) {
  let active = false;
  onShow(() => {
    active = true;
    refresh();
  });
  function leave() {
    if (!active) return;
    active = false;
    stopListing();
  }
  onHide(leave);
  onUnload(leave);
  watch(() => state.department, () => { if (active) refresh(); });
  function reconnect() {
    if (active && failed()) refresh();
  }
  uni.$on('monarca-network-restored', reconnect);
  onBeforeUnmount(() => uni.$off('monarca-network-restored', reconnect));
}
