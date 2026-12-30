import { lineKey, validateVariant, availableVariantStock } from './commerce.js';
import { colorThumbnail } from './product-detail.js';

export const CART_MAX_QTY = 99;

export function cartLineStockLimit(product, line) {
  if (!product || !line) return 0;
  if (!product.colors.includes(line.color) || !product.sizes.includes(line.size) || line.size === product.unavailableSize) return 0;
  const stock = availableVariantStock(product, line.color, line.size);
  return Number.isSafeInteger(stock) ? Math.max(0, Math.min(CART_MAX_QTY, stock)) : 0;
}

export function canIncreaseCartLine(product, line) {
  if (!line) return false;
  const limit = cartLineStockLimit(product, line);
  return limit > 0 && Number(line.qty || 0) < limit;
}

export function updateCartLineQty(cart, targetLine, delta, product) {
  if (!Array.isArray(cart) || !targetLine) return { changed: false, cart: cart || [] };
  const targetKey = lineKey(targetLine);
  let changed = false;
  const nextCart = cart.map(item => {
    if (lineKey(item) !== targetKey) return item;
    const currentQty = Number(item.qty);
    const nextQty = currentQty + delta;
    if (!Number.isSafeInteger(nextQty) || nextQty < 1 || nextQty === currentQty) return item;
    const candidate = { ...item, qty: nextQty };
    if (nextQty > currentQty && !validateVariant(product, candidate)) return item;
    changed = true;
    return candidate;
  });
  return { changed, cart: nextCart };
}

export function toggleCartLineSelected(cart, targetLine, selected) {
  if (!Array.isArray(cart) || !targetLine) return cart || [];
  const targetKey = lineKey(targetLine);
  return cart.map(item => (lineKey(item) === targetKey ? { ...item, selected: !!selected } : item));
}

export function replaceCartLineVariant(cart, targetLine, variant, product) {
  const targetKey = lineKey(targetLine);
  const current = cart.find(item => lineKey(item) === targetKey);
  if (!current) return null;

  const replacement = { ...current, color: variant.color, size: variant.size };
  const nextKey = lineKey(replacement);
  const duplicate = nextKey === targetKey ? null : cart.find(item => lineKey(item) === nextKey);
  if (duplicate) {
    replacement.qty = Number(current.qty) + Number(duplicate.qty);
    replacement.selected = current.selected !== false || duplicate.selected !== false;
  }
  if (!validateVariant(product, replacement)) return null;
  if (nextKey === targetKey) return cart;

  return cart
    .filter(item => item !== duplicate)
    .map(item => item === current ? replacement : item);
}

export function removeCartLine(cart, targetLine) {
  if (!Array.isArray(cart) || !targetLine) return cart || [];
  const targetKey = lineKey(targetLine);
  return cart.filter(item => lineKey(item) !== targetKey);
}

export function cartLineThumbnail(product, line) {
  return colorThumbnail(product, line?.color) || product?.images?.[0] || '/static/product-placeholder.png';
}

export function cartLineSubtotal(product, line) {
  const price = Number(product?.price) || 0;
  const qty = Math.max(0, Number(line?.qty) || 0);
  return Math.round((price * qty + Number.EPSILON) * 100) / 100;
}

export function cartLineInvalid(product, line) {
  return !line || !validateVariant(product, line);
}
