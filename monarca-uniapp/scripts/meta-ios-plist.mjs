import fs from 'node:fs';
import path from 'node:path';

const pluginDir = 'uni_modules/monarca-facebook-events/utssdk/app-ios';
const tokenKey = /<key>FacebookClientToken<\/key>/g;
const tokenEntry = /<key>FacebookClientToken<\/key>\s*<string>([A-Za-z0-9]{10,})<\/string>/;

// This CLI project packages the UTS plist, but does not copy src/Info.plist into the WGT.
export function prepareMetaPlist(inputDir, outputDir) {
  const local = path.resolve(inputDir, 'Info.plist');
  const target = path.resolve(outputDir, pluginDir, 'info.plist');
  // HBuilderX hot-update WGT exports exclude native modules entirely.
  if (!fs.existsSync(path.dirname(target))) return;
  if (!fs.existsSync(local)) {
    // Resource-only CI builds do not have the machine-local client token.
    console.warn('[Meta iOS] No local Info.plist. Resources are not ready for an iOS release.');
    return;
  }
  const options = fs.readFileSync(local, 'utf8');
  const token = options.match(tokenEntry)?.[1];
  if (!token || options.match(tokenKey)?.length !== 1) {
    throw new Error('[Meta iOS] Expected exactly one valid FacebookClientToken in src/Info.plist.');
  }
  const source = path.resolve(inputDir, pluginDir, 'info.plist');
  if (fs.realpathSync(target) === fs.realpathSync(source) || fs.statSync(target).nlink !== 1) {
    throw new Error('[Meta iOS] Refusing to change the source plist.');
  }
  const xml = fs.readFileSync(target, 'utf8');
  if (!xml.includes('<key>FacebookAppID</key>') || !/<\/dict>\s*<\/plist>\s*$/.test(xml)) {
    throw new Error('[Meta iOS] Unexpected UTS plist format.');
  }
  const entry = `<key>FacebookClientToken</key>\n  <string>${token}</string>`;
  const merged = xml.includes('<key>FacebookClientToken</key>')
    ? xml.replace(tokenEntry, entry)
    : xml.replace('<key>FacebookAppID</key>', entry + '\n  <key>FacebookAppID</key>');
  if (merged.match(tokenKey)?.length !== 1 || merged.match(tokenEntry)?.[1] !== token) {
    throw new Error('[Meta iOS] Could not set a unique client token.');
  }
  if (merged !== xml) fs.writeFileSync(target, merged);
}

export function metaIosPlist() {
  return {
    name: 'monarca-meta-ios-plist',
    apply: 'build',
    enforce: 'post',
    closeBundle: {
      order: 'post',
      sequential: true,
      handler() {
        if (process.env.UNI_PLATFORM !== 'app' || process.env.UNI_COMPILER === 'nvue') return;
        prepareMetaPlist(process.env.UNI_INPUT_DIR, process.env.UNI_OUTPUT_DIR);
      }
    }
  };
}
