export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
export const DOUBLE_TAP_SCALE = 2.5;
export const ZOOM_ACTIVE_THRESHOLD = 1.02;

export function uniquePhotos(images) {
  if (!Array.isArray(images)) return [];
  const seen = new Set();
  const result = [];
  for (const item of images) {
    if (typeof item !== 'string' || !item || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
  }
  return result;
}

export function clampIndex(index, length) {
  const total = Number(length) || 0;
  if (total <= 0) return 0;
  const parsed = Number.isFinite(Number(index)) ? Math.trunc(Number(index)) : 0;
  return Math.max(0, Math.min(total - 1, parsed));
}

export function toFullscreenIndex(stageIndex, fullscreenCount) {
  return clampIndex(stageIndex, fullscreenCount);
}

export function toStageIndex(fullscreenIndex, uniqueCount, stageCount, currentStageIndex = 0) {
  if (stageCount <= 0) return 0;
  if (uniqueCount === 1 && stageCount === 2 && currentStageIndex === 1 && fullscreenIndex === 0) {
    return 1;
  }
  return clampIndex(fullscreenIndex, stageCount);
}

export function resetZoomState() {
  return { scale: MIN_SCALE, x: 0, y: 0 };
}

export function isZoomedScale(scale) {
  return Number(scale) > ZOOM_ACTIVE_THRESHOLD;
}

export function clampScale(scale, min = MIN_SCALE, max = MAX_SCALE) {
  const value = Number(scale);
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function rubberBandScale(scale, min = MIN_SCALE, max = MAX_SCALE) {
  const value = Number(scale);
  if (!Number.isFinite(value)) return min;
  if (value < min) return Math.max(0.85, min - (min - value) * 0.35);
  if (value > max) return Math.min(max + 0.5, max + (value - max) * 0.25);
  return value;
}

export function touchDistance(a, b) {
  if (!a || !b) return 0;
  return Math.hypot((Number(b.x) || 0) - (Number(a.x) || 0), (Number(b.y) || 0) - (Number(a.y) || 0));
}

export function touchMidpoint(a, b) {
  return {
    x: ((Number(a?.x) || 0) + (Number(b?.x) || 0)) / 2,
    y: ((Number(a?.y) || 0) + (Number(b?.y) || 0)) / 2
  };
}

export function panBounds(scale, viewport, imageSize = null) {
  const s = Math.max(MIN_SCALE, Number(scale) || MIN_SCALE);
  const vpW = Math.max(0, Number(viewport?.width) || 0);
  const vpH = Math.max(0, Number(viewport?.height) || 0);
  if (s <= MIN_SCALE || vpW === 0 || vpH === 0) return { maxX: 0, maxY: 0 };

  let renderedW = vpW;
  let renderedH = vpH;
  const imgW = Number(imageSize?.width) || 0;
  const imgH = Number(imageSize?.height) || 0;
  if (imgW > 0 && imgH > 0) {
    const imgRatio = imgW / imgH;
    const vpRatio = vpW / vpH;
    if (imgRatio > vpRatio) {
      renderedW = vpW;
      renderedH = vpW / imgRatio;
    } else {
      renderedH = vpH;
      renderedW = vpH * imgRatio;
    }
  }

  return {
    maxX: Math.max(0, (renderedW * s - vpW) / 2),
    maxY: Math.max(0, (renderedH * s - vpH) / 2)
  };
}

export function clampOffset(x, y, scale, viewport, imageSize = null) {
  const { maxX, maxY } = panBounds(scale, viewport, imageSize);
  const nextX = Number.isFinite(Number(x)) ? Number(x) : 0;
  const nextY = Number.isFinite(Number(y)) ? Number(y) : 0;
  return {
    x: Math.max(-maxX, Math.min(maxX, nextX)),
    y: Math.max(-maxY, Math.min(maxY, nextY))
  };
}

export function zoomAtPoint(current, nextScale, point, viewport, imageSize = null) {
  const s0 = Math.max(0.01, Number(current?.scale) || MIN_SCALE);
  const x0 = Number(current?.x) || 0;
  const y0 = Number(current?.y) || 0;
  const s1 = clampScale(nextScale, 0.85, MAX_SCALE + 0.5);

  if (s1 <= ZOOM_ACTIVE_THRESHOLD && nextScale <= ZOOM_ACTIVE_THRESHOLD) {
    return resetZoomState();
  }

  const vpW = Number(viewport?.width) || 0;
  const vpH = Number(viewport?.height) || 0;
  const px = (Number(point?.x) ?? vpW / 2) - vpW / 2;
  const py = (Number(point?.y) ?? vpH / 2) - vpH / 2;
  const ratio = s1 / s0;
  const rawX = px - (px - x0) * ratio;
  const rawY = py - (py - y0) * ratio;
  const clamped = clampOffset(rawX, rawY, Math.max(MIN_SCALE, s1), viewport, imageSize);

  return {
    scale: s1,
    x: clamped.x,
    y: clamped.y
  };
}

export function toggleDoubleTapZoom(current, point, viewport, imageSize = null) {
  if (isZoomedScale(current?.scale)) return resetZoomState();
  return zoomAtPoint(resetZoomState(), DOUBLE_TAP_SCALE, point, viewport, imageSize);
}

export function isDoubleTap(previousTap, nextTap, maxDelayMs = 280, maxDistancePx = 32) {
  if (!previousTap || !nextTap) return false;
  const dt = (Number(nextTap.time) || 0) - (Number(previousTap.time) || 0);
  if (dt <= 0 || dt > maxDelayMs) return false;
  return touchDistance(previousTap, nextTap) <= maxDistancePx;
}
