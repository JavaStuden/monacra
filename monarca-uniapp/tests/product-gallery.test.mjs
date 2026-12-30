import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeProduct, imagesForColor } from '../src/core/commerce.js';
import {
  MIN_SCALE,
  MAX_SCALE,
  DOUBLE_TAP_SCALE,
  uniquePhotos,
  clampIndex,
  toFullscreenIndex,
  toStageIndex,
  resetZoomState,
  isZoomedScale,
  clampScale,
  rubberBandScale,
  touchDistance,
  touchMidpoint,
  panBounds,
  clampOffset,
  zoomAtPoint,
  toggleDoubleTapZoom,
  isDoubleTap
} from '../src/core/gallery.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const paths = [1, 2, 3, 4].map(n => `/api/v1/product-images/12345678-1234-1234-1234-123456789ab${n}.png`);

test('Fullscreen gallery uses colour-first photos followed by general photos and removes duplicates', () => {
  const product = normalizeProduct({
    id: 10,
    colors: 'black,cream',
    imageUrls: paths,
    imageColors: { [paths[1]]: 'black', [paths[3]]: 'black' }
  });
  const blackPhotos = uniquePhotos(imagesForColor(product, 'black'));
  assert.deepEqual(blackPhotos, [product.images[1], product.images[3], product.images[0], product.images[2]]);

  const creamPhotos = uniquePhotos(imagesForColor(product, 'cream'));
  assert.deepEqual(creamPhotos, [product.images[0], product.images[2]]);

  assert.deepEqual(uniquePhotos([paths[0], '', null, paths[0], paths[1]]), [paths[0], paths[1]]);
});

test('Opening and closing fullscreen preserves active index and safely handles single-photo crop slides', () => {
  assert.equal(toFullscreenIndex(2, 4), 2);
  assert.equal(toFullscreenIndex(9, 4), 3);
  assert.equal(toFullscreenIndex(-1, 4), 0);
  assert.equal(toFullscreenIndex(1, 1), 0);

  assert.equal(toStageIndex(3, 5, 5, 1), 3);
  assert.equal(toStageIndex(0, 1, 2, 1), 1);
  assert.equal(toStageIndex(0, 1, 2, 0), 0);
  assert.equal(clampIndex(Number.NaN, 3), 0);
});

test('Double-tap zooms in around tap point and second double-tap resets cleanly', () => {
  const viewport = { width: 390, height: 844 };
  const imageSize = { width: 1000, height: 1500 };

  const zoomed = toggleDoubleTapZoom(resetZoomState(), { x: 260, y: 300 }, viewport, imageSize);
  assert.equal(zoomed.scale, DOUBLE_TAP_SCALE);
  assert.equal(isZoomedScale(zoomed.scale), true);
  assert.ok(zoomed.x < 0, 'Tapping right of center shifts image left to focus tapped detail');
  assert.ok(zoomed.y > 0, 'Tapping above center shifts image down to focus tapped detail');

  const restored = toggleDoubleTapZoom(zoomed, { x: 260, y: 300 }, viewport, imageSize);
  assert.deepEqual(restored, { scale: MIN_SCALE, x: 0, y: 0 });
  assert.equal(isZoomedScale(restored.scale), false);
});

test('Pinch zoom and panning clamp within aspect-fit image bounds and reset cleanly', () => {
  const viewport = { width: 390, height: 844 };
  const squareImage = { width: 1000, height: 1000 };

  assert.equal(clampScale(0.2), MIN_SCALE);
  assert.equal(clampScale(12), MAX_SCALE);
  assert.ok(rubberBandScale(0.5) >= 0.85 && rubberBandScale(0.5) < MIN_SCALE);
  assert.ok(rubberBandScale(6) <= MAX_SCALE + 0.5 && rubberBandScale(6) > MAX_SCALE);

  const boundsAt2x = panBounds(2, viewport, squareImage);
  assert.equal(boundsAt2x.maxX, 195);
  assert.equal(boundsAt2x.maxY, 0, 'Square image at 2x height (780px) fits inside 844px viewport vertically');

  const boundsAt3x = panBounds(3, viewport, squareImage);
  assert.equal(boundsAt3x.maxX, 390);
  assert.equal(boundsAt3x.maxY, 163);

  const clamped = clampOffset(999, -999, 3, viewport, squareImage);
  assert.deepEqual(clamped, { x: 390, y: -163 });

  const pinched = zoomAtPoint(resetZoomState(), 2.2, { x: 195, y: 422 }, viewport, squareImage);
  assert.equal(pinched.scale, 2.2);
  assert.equal(pinched.x, 0);
  assert.equal(pinched.y, 0);

  assert.equal(touchDistance({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);
  assert.deepEqual(touchMidpoint({ x: 10, y: 20 }, { x: 30, y: 60 }), { x: 20, y: 40 });
});

test('Double-tap detector accepts fast close taps and rejects slow or distant taps', () => {
  const first = { x: 150, y: 300, time: 1000 };
  assert.equal(isDoubleTap(first, { x: 162, y: 310, time: 1180 }), true);
  assert.equal(isDoubleTap(first, { x: 155, y: 305, time: 1400 }), false);
  assert.equal(isDoubleTap(first, { x: 240, y: 300, time: 1150 }), false);
  assert.equal(isDoubleTap(first, { x: 150, y: 300, time: 1000 }), false);
});

test('ProductGallery removes vertical scroll list and avoids native album/camera permissions', () => {
  const source = fs.readFileSync(path.join(root, 'src', 'components', 'ProductGallery.vue'), 'utf8');
  assert.equal(/scroll-y/.test(source), false, 'Vertical photo list must be removed');
  assert.equal(/<swiper\b/.test(source), true, 'Fullscreen horizontal swiper must be present');
  assert.equal(/uni\.previewImage|saveImageToPhotosAlbum|chooseImage/.test(source), false, 'Must not invoke album/camera APIs');
  assert.match(source, /v-if="Math\.abs\(index - activeIndex\) <= 1"\s+class="pg-image"/, 'Only the current and adjacent slides mount full-resolution images');
  assert.match(source, /class="pg-thumb-image" :src="thumbnailUrl\(url\)"/, 'The thumbnail rail only requests reduced photos');
  assert.match(source, /retryPhoto\(/, 'Fullscreen gallery must expose per-image retry');
  assert.match(source, /dir="ltr"/, 'Gallery swiper and thumbnail rail stay LTR in RTL locales');
});

test('10 uploaded product images are preserved without 6-photo truncation while legacy placeholders remain compatible', () => {
  const tenPaths = Array.from({ length: 10 }, (_, i) => `/api/v1/product-images/12345678-1234-1234-1234-1234567890${String(i).padStart(2, '0')}.png`);
  const product = normalizeProduct({
    id: 88,
    colors: 'black,beige',
    imageUrls: tenPaths,
    imageColors: {
      [tenPaths[7]]: 'black',
      [tenPaths[9]]: 'black',
      [tenPaths[3]]: 'beige'
    }
  });

  assert.equal(product.images.length, 10, 'All 10 uploaded images must be retained');
  const blackOrdered = uniquePhotos(imagesForColor(product, 'black'));
  assert.equal(blackOrdered.length, 9, 'Black colour photos + all 7 general photos must be kept (excluding beige-only photo)');
  assert.equal(blackOrdered[0], product.images[7]);
  assert.equal(blackOrdered[1], product.images[9]);

  const allGeneral = normalizeProduct({ id: 89, colors: 'black', imageUrls: tenPaths });
  const allTen = uniquePhotos(imagesForColor(allGeneral, 'black'));
  assert.equal(allTen.length, 10, '10 general photos must never be sliced to 6');
  assert.equal(toFullscreenIndex(9, allTen.length), 9, '10th photo maps to index 9 (10 / 10)');
  assert.equal(toStageIndex(9, allTen.length, allTen.length, 0), 9, 'Closing fullscreen on 10th photo restores stage index 9');

  const legacy = normalizeProduct({ id: 90, imgIndex: 6, colors: 'black' });
  assert.equal(legacy.images.length, 1);
  assert.match(legacy.images[0], /\/static\/products\/6\.jpg$/);
});
