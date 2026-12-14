import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeVideo, normalizeProduct } from '../src/core/commerce.js';

test('video media accepts only uploaded same-origin MP4 paths and remains optional for old products', () => {
  const path = '/api/v1/product-videos/12345678-1234-1234-1234-123456789abc.mp4';
  assert.equal(safeVideo(path), 'https://itsmonarca.com' + path);
  for (const bad of ['https://example.com/a.mp4', '//example.com/a.mp4', path + '?x=1', '/api/v1/product-videos/../a.mp4', null]) assert.equal(safeVideo(bad), '');
  const base = { id: 1, price: 12, colors: 'brown', sizes: 'M' };
  assert.equal(normalizeProduct(base).videoUrl, '');
  assert.equal(normalizeProduct({ ...base, videoUrl: path }).videoUrl, 'https://itsmonarca.com' + path);
  assert.deepEqual(normalizeProduct({ ...base, videoUrl: path }).colors, ['brown']);
});

test('product media opens a tappable video viewer with controls and preserves photo gallery entry points', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const productPage = fs.readFileSync(path.join(root, 'src', 'pages', 'product', 'index.vue'), 'utf8');
  const preview = fs.readFileSync(path.join(root, 'src', 'components', 'ProductVideo.vue'), 'utf8');
  const player = fs.readFileSync(path.join(root, 'src', 'components', 'ProductVideoPlayer.vue'), 'utf8');
  assert.match(productPage, /@open="videoOpen = true"/);
  assert.match(productPage, /<ProductVideoPlayer\b/);
  assert.match(productPage, /@click\.stop="openPhoto\(index\)"/);
  assert.match(preview, /class="video-card"/);
  assert.match(preview, /pointer-events:none/);
  assert.match(player, /<view class="clip-header"/);
  assert.match(player, /<button\s+class="clip-close"/);
  assert.doesNotMatch(player, /<cover-view/, 'Controls outside the video surface must not depend on cover-view');
  assert.doesNotMatch(player, /@touchmove\.stop\.prevent/);
  assert.match(player, /:controls="true"/);
  assert.match(player, /:show-fullscreen-btn="true"/);
  assert.match(player, /@error="fail"/);
});

test('product video viewer provides safe-area close, retry, mute, mutual exclusion, and no sensitive permissions', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const productPage = fs.readFileSync(path.join(root, 'src', 'pages', 'product', 'index.vue'), 'utf8');
  const preview = fs.readFileSync(path.join(root, 'src', 'components', 'ProductVideo.vue'), 'utf8');
  const player = fs.readFileSync(path.join(root, 'src', 'components', 'ProductVideoPlayer.vue'), 'utf8');

  assert.match(productPage, /class="stage-video-pill"/, 'Stage must show explicit video pill when videoUrl exists');
  assert.match(productPage, /class="video-thumb-btn"/, 'Thumbnail rail must expose video entry when videoUrl exists');
  assert.match(productPage, /if \(open\) galleryOpen\.value = false;/, 'Opening video must close photo gallery');
  assert.match(productPage, /if \(open\) videoOpen\.value = false;/, 'Opening photo gallery must close video viewer');
  assert.match(productPage, /if \(videoOpen\.value\) \{\s*videoOpen\.value = false;\s*return true;/, 'Android back closes video viewer first');

  assert.match(player, /class="clip-close"/, 'Video viewer must provide close button');
  assert.match(player, /class="clip-retry"/, 'Video viewer must provide retry button');
  assert.match(player, /class="clip-mute"/, 'Video viewer must provide mute/unmute toggle');
  assert.match(player, /const muted = ref\(true\)/, 'Video viewer starts muted to avoid unwanted audio autoplay');
  assert.match(player, /safe-area-inset-top/, 'Video viewer respects iPhone safe area');
  assert.match(player, /\.clip-viewer button\s*\{[^}]*appearance:\s*none/s, 'Player buttons reset browser and uni-app defaults');
  const nativeStyles = player.replace(/\/\* #ifdef H5 \*\/[\s\S]*?\/\* #endif \*\//g, '');
  assert.doesNotMatch(nativeStyles, /\.clip-header\s*\{[^}]*position:\s*absolute/s, 'Keep the close button above the native video surface');
  assert.match(nativeStyles, /\.clip-header\s*\{[^}]*flex-shrink:\s*0/s);
  assert.doesNotMatch(player, /class="clip-footer"/, 'Use the player controls without a second toolbar');

  const combined = `${productPage}\n${preview}\n${player}`;
  assert.equal(/uni\.chooseImage|uni\.chooseVideo|uni\.saveImageToPhotosAlbum|uni\.saveVideoToPhotosAlbum|uni\.previewImage|plus\.camera/.test(combined), false, 'Media components must not add camera/album/mic permission APIs');
});
