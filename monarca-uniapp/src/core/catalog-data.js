import { api } from '../api.js';
import { HOME_BATCH_SIZE, matchesDepartment, normalizeProduct } from './commerce.js';

export const CATALOG_TTL = 90000;
const BATCH_SIZE = 200;
export const CATALOG_WINDOW = BATCH_SIZE * 2;
const CACHE_TTL = 24 * 60 * 60 * 1000;
const previewKey = department => `monarca-feed-v1-${department}`;
const indexes = new Map();
const pending = new Map();
const briefRows = new WeakMap();

// Only catalogue reads are retried. Payment, order and view requests are never replayed here.
async function readCatalog(fetch) {
  try {
    return await fetch();
  } catch (error) {
    if (error.message !== 'NETWORK_UNAVAILABLE' && ![502, 503, 504].includes(error.status)) throw error;
    await new Promise(resolve => setTimeout(resolve, 500));
    return fetch();
  }
}

function checkRows(rows, indexOnly = false) {
  if (!Array.isArray(rows) || rows.some(row => !Number.isSafeInteger(row?.id) || row.id < 1 ||
      (!indexOnly && (row.price == null || !Number.isFinite(Number(row.price)))))) {
    throw new Error('Invalid catalogue response');
  }
  return rows;
}

export function readPreview(department) {
  try {
    const saved = uni.getStorageSync(previewKey(department));
    const age = Date.now() - saved?.time;
    if (!(age >= 0 && age < CACHE_TTL) || saved.rows.length > HOME_BATCH_SIZE) return [];
    return checkRows(saved.rows).filter(row => matchesDepartment(row, department)).map(normalizeProduct);
  } catch {
    return [];
  }
}

export function savePreview(department, rows) {
  try {
    // Store the server format, so the same URL and variant checks run on every restore.
    uni.setStorageSync(previewKey(department), { time: Date.now(), rows: rows.slice(0, HOME_BATCH_SIZE) });
  } catch {
    // A full storage quota must not prevent browsing.
  }
}

export async function getFeedIndex(department, force = false) {
  if (pending.has(department)) return pending.get(department);
  const saved = indexes.get(department);
  if (!force && saved && Date.now() - saved.time < CATALOG_TTL) return saved;
  const request = (async () => {
    let rows, legacy = false;
    try {
      rows = checkRows(await readCatalog(() => api.feedIndex(department)), true);
    } catch (error) {
      // Support installations where the app was upgraded before the server.
      if (error.status !== 404) throw error;
      rows = checkRows(await readCatalog(() => api.products(department)));
      legacy = true;
    }
    const result = { rows: rows.filter(row => matchesDepartment(row, department)), legacy, time: Date.now() };
    indexes.set(department, result);
    return result;
  })().finally(() => pending.delete(department));
  pending.set(department, request);
  return request;
}

export async function getProductRows(ids, index, brief = false) {
  const unique = [...new Set(ids.map(Number))];
  if (unique.some(id => !Number.isSafeInteger(id) || id < 1)) throw new Error('Invalid product ID');
  if (!unique.length) return [];
  const selected = new Set(unique);
  if (index?.legacy) return index.rows.filter(row => selected.has(row.id));
  // A refreshed index starts a new cache. Detail, cart and checkout always re-read stock.
  let cache;
  if (brief && index) {
    if (!briefRows.has(index)) briefRows.set(index, new Map());
    cache = briefRows.get(index);
  }
  const missing = cache ? unique.filter(id => !cache.has(id)) : unique;
  const result = [];
  // Limit concurrent reads on mobile connections, including large filtered departments.
  for (let start = 0; start < missing.length; start += CATALOG_WINDOW) {
    const batches = [missing.slice(start, start + BATCH_SIZE), missing.slice(start + BATCH_SIZE, start + CATALOG_WINDOW)];
    const pages = await Promise.all(batches.filter(batch => batch.length).map(async batch => {
      try {
        return checkRows(await readCatalog(() => api.catalogItems(batch, brief)));
      } catch (error) {
        if (error.status !== 404) throw error;
        if (batch.length === 1) return checkRows([await api.product(batch[0])]);
        return checkRows(await api.products()).filter(row => batch.includes(row.id));
      }
    }));
    for (const page of pages) result.push(...page);
  }
  const byId = cache || new Map();
  for (const row of result) if (selected.has(row.id)) byId.set(row.id, row);
  return unique.map(id => byId.get(id)).filter(Boolean);
}
