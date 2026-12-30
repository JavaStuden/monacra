<script setup>
import { onLaunch, onShow, onHide } from '@dcloudio/uni-app';
import { refreshCategories, refreshNetworkStatus } from './store.js';
import { startAutomatically } from './core/meta-events.js';
onLaunch(() => {
  refreshNetworkStatus();
  refreshCategories();
  if (typeof uni.onNetworkStatusChange === 'function') uni.onNetworkStatusChange(result => {
    refreshNetworkStatus();
    if (result?.isConnected) uni.$emit('monarca-network-restored');
  });
});
onShow(() => { startAutomatically(); refreshNetworkStatus(); uni.$emit('monarca-app-visible', true); });
onHide(() => uni.$emit('monarca-app-visible', false));
</script>
<style>
@import './styles.css';
</style>
