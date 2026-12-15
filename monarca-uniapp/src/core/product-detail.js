import { csv, availableVariantStock } from './commerce.js';
import { productHasStock } from './catalog-filter.js';

export const LOW_STOCK_THRESHOLD = 3;

export function discountPercent(price, oldPrice) {
  const current = Number(price);
  const previous = Number(oldPrice);
  if (!Number.isFinite(current) || !Number.isFinite(previous) || current <= 0 || previous <= current) return 0;
  return Math.max(1, Math.min(99, Math.round(((previous - current) / previous) * 100)));
}

export function colorThumbnail(product, colorKey) {
  if (!product || !colorKey) return '';
  const images = Array.isArray(product.images) ? product.images : [];
  const assignments = product.imageColors || {};
  return images.find(url => assignments[url] === colorKey) || '';
}

export function colorHasAvailableStock(product, colorKey) {
  if (!product) return false;
  if (!colorKey) return productHasStock(product);
  return productHasStock(product, { color: colorKey });
}

export function sizeAvailableStock(product, colorKey, sizeKey) {
  if (!product || !sizeKey || !csv(product.colors).includes(colorKey)) return 0;
  if (sizeKey === product.unavailableSize) return 0;
  if (!csv(product.sizes).includes(sizeKey)) return 0;
  return Math.max(0, availableVariantStock(product, colorKey, sizeKey));
}

export function colorTotalStock(product, colorKey) {
  if (!product) return 0;
  const sellableSizes = csv(product.sizes).filter(item => item !== product.unavailableSize);
  if (product.variantStock && typeof product.variantStock === 'object') {
    if (!colorKey) {
      return csv(product.colors).reduce(
        (sum, c) => sum + sellableSizes.reduce((inner, s) => inner + Math.max(0, availableVariantStock(product, c, s)), 0),
        0
      );
    }
    return sellableSizes.reduce((sum, s) => sum + Math.max(0, availableVariantStock(product, colorKey, s)), 0);
  }
  if (csv(product.sizes).length > 0 && !sellableSizes.length) return 0;
  return product.stock == null ? 99 : Math.max(0, Number(product.stock) || 0);
}

export function pickInitialColor(product, currentColor = '') {
  const colors = csv(product?.colors);
  if (!colors.length) return '';
  if (colors.includes(currentColor)) {
    return currentColor;
  }
  return colors.find(c => colorHasAvailableStock(product, c)) || colors[0];
}

export function pickValidSize(product, colorKey, currentSize = '') {
  const sizes = csv(product?.sizes);
  if (!sizes.length) return '';
  const available = sizes.filter(s => sizeAvailableStock(product, colorKey, s) > 0);
  if (currentSize && available.includes(currentSize)) return currentSize;
  if (available.length === 1) return available[0];
  return '';
}

export function variantStockStatus(product, colorKey, sizeKey) {
  if (!product || !productHasStock(product)) {
    return { kind: 'sold_out', count: 0, lowStock: false };
  }
  if (colorKey && !colorHasAvailableStock(product, colorKey)) {
    return { kind: 'color_sold_out', count: 0, lowStock: false };
  }
  const hasSizes = csv(product.sizes).length > 0;
  if (hasSizes && !sizeKey) {
    const total = colorTotalStock(product, colorKey);
    return { kind: 'choose_size', count: total, lowStock: total > 0 && total <= LOW_STOCK_THRESHOLD };
  }
  const count = sizeKey ? sizeAvailableStock(product, colorKey, sizeKey) : colorTotalStock(product, colorKey);
  if (count < 1) {
    return { kind: 'variant_sold_out', count: 0, lowStock: false };
  }
  if (count <= LOW_STOCK_THRESHOLD) {
    return { kind: 'low_stock', count, lowStock: true };
  }
  return { kind: 'in_stock', count, lowStock: false };
}

export function resolvePrimaryStageSize(gallery = [], imageSizes = {}, failedMap = {}) {
  if (!Array.isArray(gallery) || !gallery.length) return null;
  const primaryUrl = gallery[0]?.url || '';
  if (primaryUrl && !failedMap?.[primaryUrl]) {
    const primarySize = imageSizes?.[primaryUrl];
    if (primarySize?.width > 0 && primarySize?.height > 0) return primarySize;
    return null;
  }
  for (const item of gallery) {
    const url = item?.url || '';
    if (!url || failedMap?.[url]) continue;
    const size = imageSizes?.[url];
    if (size?.width > 0 && size?.height > 0) return size;
  }
  return null;
}

export function detailStageHeight({
  stageWidth,
  windowHeight = 812,
  imageWidth = 0,
  imageHeight = 0,
  hasVideo = false
} = {}) {
  const width = Number.isFinite(Number(stageWidth)) && Number(stageWidth) > 0
    ? Number(stageWidth)
    : 390;
  const vh = Number.isFinite(Number(windowHeight)) && Number(windowHeight) > 0
    ? Number(windowHeight)
    : 812;

  const minHeight = hasVideo
    ? Math.min(300, Math.max(240, Math.round(width * 0.64)))
    : Math.min(280, Math.max(210, Math.round(width * 0.58)));
  const maxHeight = Math.max(
    minHeight,
    Math.min(
      Math.round(width * 1.25),
      Math.round(vh * 0.54),
      480
    )
  );

  const iw = Number(imageWidth);
  const ih = Number(imageHeight);
  if (!(iw > 0) || !(ih > 0)) {
    const fallback = Math.round(width * 0.94);
    return Math.max(minHeight, Math.min(maxHeight, fallback));
  }

  const naturalHeight = Math.round(width * (ih / iw));
  return Math.max(minHeight, Math.min(maxHeight, naturalHeight));
}
