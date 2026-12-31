<script setup>
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app';
import { refreshCategories, refreshNetworkStatus, state } from './store.js';
import { api } from './api.js';
import { checkForAppUpdate } from './core/app-update.js';
import { startAutomatically } from './core/meta-events.js';
import { startPush } from './core/push.js';
onLaunch(() => {
  refreshNetworkStatus();
  refreshCategories();
  startPush();
  if (typeof uni.onNetworkStatusChange === 'function') uni.onNetworkStatusChange(result => {
    refreshNetworkStatus();
    if (result?.isConnected) uni.$emit('monarca-network-restored');
  });
});
onShow(() => { startAutomatically(); refreshNetworkStatus(); uni.$emit('monarca-app-visible', true); checkForAppUpdate(api.config, state.language); });
onHide(() => uni.$emit('monarca-app-visible', false));
</script>
<style>
@import './styles.css';
</style>
