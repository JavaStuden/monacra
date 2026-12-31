import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(root, 'src', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const sourceRoot = path.join(root, 'src');
const sourceFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(js|vue|json)$/.test(entry.name)) sourceFiles.push(file);
  }
}
walk(sourceRoot);

const forbidden = [
  ['hidden preview mode', /preview\s*[=:]\s*['"]?1|isPreview/],
  ['fixed demo OTP', /(?:demo|test).{0,40}(?:otp|verification).{0,40}1234|1234.{0,40}(?:demo|test).{0,40}(?:otp|verification)/i],
  ['simulated payment', /(?:demo|mock|fake|simulat(?:e|ed|ion)).{0,40}(?:payment|checkout|refund)|pay-success|M-DEMO/i],
  ['device simulator', /device-simulator|viewport switcher|sim-bar/],
];
const failures = [];
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(manifest.versionName) || !/^[1-9]\d*$/.test(manifest.versionCode) ||
    [pkg.version, lock.version, lock.packages[''].version].some(version => version !== manifest.versionName)) {
  failures.push('Check versionName, versionCode and the matching npm package and lockfile versions');
}
if (manifest.appid !== '__UNI__F62FACB') failures.push('Unexpected Monarca DCloud AppID');

if (process.argv.includes('--built')) {
  const output = path.join(root, 'dist/build/app');
  const built = JSON.parse(fs.readFileSync(path.join(output, 'manifest.json'), 'utf8'));
  const distribution = built.plus?.distribute;
  if (built.id !== manifest.appid || built.version?.name !== manifest.versionName ||
      String(built.version?.code) !== String(manifest.versionCode) ||
      distribution?.apple?.appid !== manifest['app-plus'].distribute.ios.appid ||
      distribution?.google?.packagename !== manifest['app-plus'].distribute.android.packagename) {
    failures.push('Compiled App resources do not match the source version or platform identifiers');
  }
  const plist = fs.readFileSync(path.join(output, 'uni_modules/monarca-facebook-events/utssdk/app-ios/info.plist'), 'utf8');
  if (process.env.GITHUB_ACTIONS === 'true' && plist.includes('FacebookClientToken')) {
    failures.push('Public CI artifacts must exclude the local Meta client token');
  }
}
const metaDir = path.join(sourceRoot, 'uni_modules/monarca-facebook-events/utssdk/app-ios');
const metaPlist = fs.readFileSync(path.join(metaDir, 'info.plist'), 'utf8');
const metaConfig = JSON.parse(fs.readFileSync(path.join(metaDir, 'config.json'), 'utf8'));
if (!metaConfig.frameworks?.includes('AppTrackingTransparency.framework') ||
    !/<key>NSUserTrackingUsageDescription<\/key>\s*<string>[^<]*Meta[^<]*<\/string>/.test(metaPlist)) {
  failures.push('Missing iOS ATT framework or purpose string');
}
if (!/<key>FacebookAutoInitEnabled<\/key>\s*<false\s*\/>/.test(metaPlist) ||
    !/<key>FacebookAutoLogAppEventsEnabled<\/key>\s*<false\s*\/>/.test(metaPlist) ||
    !/<key>FacebookAdvertiserIDCollectionEnabled<\/key>\s*<false\s*\/>/.test(metaPlist) ||
    manifest['app-plus']?.distribute?.ios?.idfa !== false) {
  failures.push('Meta basic events must initialize automatically while IDFA remains disabled by app distribution settings');
}
if (metaPlist.includes('FacebookClientToken')) failures.push('Keep the client token out of the source plugin plist');
for (const file of sourceFiles) {
  const text = fs.readFileSync(file, 'utf8');
  for (const [label, pattern] of forbidden) {
    if (pattern.test(text)) failures.push(`${label}: ${path.relative(root, file)}`);
  }
}

if (manifest['app-plus']?.distribute?.ios?.appid !== 'com.itsmonarca.shopping') {
  failures.push('iOS Bundle ID must be com.itsmonarca.shopping');
}
if (manifest['app-plus']?.distribute?.android?.packagename !== 'com.itsmonarca.shopping') {
  failures.push('Android package name must be com.itsmonarca.shopping');
}
if (manifest['app-plus']?.modules?.Camera || manifest['app-plus']?.distribute?.ios?.privacyDescription) {
  const photoPage = fs.existsSync(path.join(sourceRoot, 'pages/photo-search/index.vue'))
    ? fs.readFileSync(path.join(sourceRoot, 'pages/photo-search/index.vue'), 'utf8')
    : '';
  if (!manifest['app-plus']?.modules?.Camera ||
      !manifest['app-plus']?.distribute?.ios?.privacyDescription?.NSCameraUsageDescription ||
      !manifest['app-plus']?.distribute?.ios?.privacyDescription?.NSPhotoLibraryUsageDescription ||
      !/uni\.chooseImage/.test(photoPage) ||
      !/api\.photoSearch/.test(photoPage)) {
    failures.push('Photo search must declare permissions and upload selected photos through the matched-results page');
  }
} else {
  failures.push('Photo search must declare camera and photo-library usage descriptions');
}
if (manifest['app-plus']?.distribute?.ios?.NSLocalNetworkUsageDescription || manifest['app-plus']?.distribute?.ios?.NSBonjourServices) {
  failures.push('Public HTTPS store access must not request local-network discovery permissions');
}
if (failures.length) {
  console.error('App Store submission audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`App Store submission audit passed for ${manifest.versionName} (${manifest.versionCode}), ${sourceFiles.length} source files, Bundle ID com.itsmonarca.shopping.`);
