// Store update prompt, driven by the server's public config (/api/v1/config),
// so the shop decides from the admin panel which app versions must update.
//
// Config keys (versionCode numbers, e.g. 47010; one set per platform):
//   app.ios.minVersionCode       older builds must update before using the app
//   app.ios.latestVersionCode    older builds see a dismissible "update available" prompt
//   app.ios.storeUrl             App Store page
//   app.android.minVersionCode / app.android.latestVersionCode / app.android.storeUrl
// Missing or invalid values never block anyone, and neither does a config that fails to load.

const toCode = value => {
  const n = Number(String(value ?? '').trim());
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/** Pure decision: 'force', 'suggest' or 'none'. */
export function updateDecision(config, platform, currentCode) {
  const current = toCode(currentCode);
  if (!config || !current || (platform !== 'ios' && platform !== 'android')) return { action: 'none' };
  const min = toCode(config[`app.${platform}.minVersionCode`]);
  const latest = toCode(config[`app.${platform}.latestVersionCode`]);
  const url = String(config[`app.${platform}.storeUrl`] || '').trim();
  if (!/^(https:\/\/|market:\/\/|itms-apps:\/\/)/.test(url)) return { action: 'none' };
  if (min && current < min) return { action: 'force', url };
  if (latest && current < latest) return { action: 'suggest', url };
  return { action: 'none' };
}

const messages = {
  ar: {
    title: 'تحديث جديد',
    force: 'يتوفر إصدار جديد من Monarca. حدّث التطبيق للمتابعة.',
    suggest: 'يتوفر إصدار جديد من Monarca مع تحسينات جديدة.',
    update: 'تحديث', later: 'لاحقاً'
  },
  en: {
    title: 'Update available',
    force: 'A new version of Monarca is available. Please update to continue.',
    suggest: 'A new version of Monarca is available with improvements.',
    update: 'Update', later: 'Later'
  }
};

let suggestedThisLaunch = false;
let forcedPromptOpen = false;

function openStore(url) {
  // #ifdef APP-PLUS
  plus.runtime.openURL(url);
  // #endif
}

/** Called on launch and whenever the app returns to the foreground. */
export function checkForAppUpdate(fetchConfig, language = 'ar') {
  // #ifdef APP-PLUS
  if (forcedPromptOpen) return Promise.resolve();
  let platform = '';
  let code = 0;
  try {
    const info = uni.getSystemInfoSync();
    platform = String(info.platform || info.osName || '').toLowerCase();
    code = toCode(info.appVersionCode || plus.runtime.versionCode);
  } catch {
    return Promise.resolve();
  }
  return fetchConfig().then(config => {
    const decision = updateDecision(config, platform, code);
    const text = messages[language === 'en' ? 'en' : 'ar'];
    if (decision.action === 'force') {
      forcedPromptOpen = true;
      const show = () => uni.showModal({
        title: text.title, content: text.force, confirmText: text.update, showCancel: false,
        success: () => { openStore(decision.url); setTimeout(show, 500); }
      });
      show();
    } else if (decision.action === 'suggest' && !suggestedThisLaunch) {
      suggestedThisLaunch = true;
      uni.showModal({
        title: text.title, content: text.suggest, confirmText: text.update, cancelText: text.later,
        success: result => { if (result.confirm) openStore(decision.url); }
      });
    }
  }).catch(() => {});
  // #endif
  // #ifndef APP-PLUS
  return Promise.resolve();
  // #endif
}
