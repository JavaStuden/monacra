<script setup>
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app';
import { refreshProducts, refreshNetworkStatus } from './store.js';
import { activateApp } from './core/meta-events.js';
onLaunch(() => {
  refreshNetworkStatus().finally(() => refreshProducts().catch(() => {}));
  if (typeof uni.onNetworkStatusChange === 'function') uni.onNetworkStatusChange(result => {
    refreshNetworkStatus();
    if (result?.isConnected) refreshProducts().catch(() => {});
  });
});
onShow(() => { activateApp(); refreshNetworkStatus(); uni.$emit('monarca-app-visible', true); });
onHide(() => uni.$emit('monarca-app-visible', false));
</script>
<style>
@import './styles.css';
</style>
