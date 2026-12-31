import { api } from '../api.js';
import { state, go, root, setDepartment } from '../store.js';
import { pushLinkTarget } from './push-link.js';

let started = false;

function openLink(link) {
  const target = pushLinkTarget(link);
  if (target.department) setDepartment(target.department);
  if (target.page === 'home') root('home');
  else go(target.page, target.query || {});
}

// Registers this phone for store notifications (uni-push 2.0) and opens the page a tapped notification points to.
export function startPush() {
  // #ifdef APP-PLUS
  if (started) return;
  started = true;
  const platform = uni.getSystemInfoSync().platform === 'ios' ? 'ios' : 'android';
  uni.getPushClientId({
    success: res => {
      if (!res?.cid) return;
      api.registerPush({ clientId: res.cid, platform, language: state.language === 'en' ? 'en' : 'ar', versionCode: Number(plus.runtime.versionCode) || undefined })
        .catch(() => {});
    },
    fail: () => {}
  });
  uni.onPushMessage(res => {
    const payload = typeof res?.data?.payload === 'string' ? safeJson(res.data.payload) : (res?.data?.payload || {});
    if (res.type === 'click') {
      openLink(payload.link);
    } else if (res.type === 'receive' && res.data?.title) {
      // App is open: show it in the notification centre so the customer can still tap it.
      uni.createPushMessage({ title: res.data.title, content: res.data.content || '', payload });
    }
  });
  // #endif
}

function safeJson(text) {
  try { return JSON.parse(text); } catch (e) { return {}; }
}
