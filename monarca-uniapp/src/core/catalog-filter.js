import { csv, productSource, compareProductRecency, availableVariantStock, matchesDepartment, rankProducts } from './commerce.js';
import { defaultColorOptions } from './product-options.js';

export const SUBCATEGORY_ORDER = {
  clothes: [
    't-shirts',
    'shirts',
    'blouses',
    'shorts',
    'pants-jeans',
    'trousers',
    'jackets-coats',
    'jackets',
    'coats',
    'dresses',
    'sets',
    'knitwear',
    'hoodies'
  ],
  shoes: ['sneakers', 'heels', 'flats', 'boots', 'sandals-slippers'],
  bags: ['handbags', 'shoulder-bags', 'shoulder', 'tophandle', 'crossbody', 'backpacks', 'wallets'],
  accessories: ['earrings', 'jewelry']
};

export const SUBCATEGORY_LABELS = {
  't-shirts': ['تيشيرتات', 'T-shirts'],
  shirts: ['قمصان', 'Shirts'],
  blouses: ['بلوزات', 'Blouses'],
  shorts: ['شورتات', 'Shorts'],
  'pants-jeans': ['بناطيل / جينز', 'Pants / Jeans'],
  trousers: ['بناطيل', 'Trousers'],
  'jackets-coats': ['جاكيتات ومعاطف', 'Jackets / Coats'],
  jackets: ['جاكيتات', 'Jackets'],
  coats: ['معاطف', 'Coats'],
  dresses: ['فساتين', 'Dresses'],
  sets: ['أطقم', 'Sets'],
  knitwear: ['ملابس محبوكة', 'Knitwear'],
  hoodies: ['هوديز', 'Hoodies'],
  sneakers: ['أحذية رياضية', 'Sneakers'],
  heels: ['كعب عالٍ', 'Heels'],
  flats: ['أحذية مسطحة', 'Flats'],
  boots: ['بوت', 'Boots'],
  'sandals-slippers': ['صنادل / شباشب', 'Sandals / Slippers'],
  handbags: ['حقائب يد', 'Handbags'],
  'shoulder-bags': ['حقائب كتف', 'Shoulder bags'],
  shoulder: ['حقائب كتف', 'Shoulder bags'],
  tophandle: ['حقائب بمقبض علوي', 'Top-handle bags'],
  crossbody: ['حقائب كروس', 'Crossbody'],
  backpacks: ['حقائب ظهر', 'Backpacks'],
  wallets: ['محافظ', 'Wallets'],
  earrings: ['أقراط', 'Earrings'],
  jewelry: ['مجوهرات', 'Jewellery']
};

const CATEGORY_LABELS = {
  clothes: ['ملابس', 'Clothing', 'Clothes'],
  shoes: ['أحذية', 'Shoes'],
  bags: ['حقائب', 'Bags'],
  accessories: ['إكسسوارات', 'Accessories']
};

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL', 'XXL', '3XL', '4XL', '5XL', 'One size', 'مقاس موحّد'];

export function normalizeSubcategoryId(value) {
  return String(value || '').trim().toLowerCase();
}

export function formatSubcategoryFallback(id) {
  return normalizeSubcategoryId(id)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

export function normalizeDigits(value) {
  return String(value ?? '')
    .replace(/[٠-٩]/g, ch => String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch)))
    .replace(/[۰-۹]/g, ch => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)))
    .replace(/٫/g, '.')
    .replace(/٬/g, '');
}

export function normalizeSearchText(value) {
  return normalizeDigits(value)
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u0640\u064b-\u065f\u0670]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parsePriceInput(value) {
  if (value === null || value === undefined) return null;
  const cleaned = normalizeDigits(value).trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
}

export function isPriceRangeValid(minValue, maxValue) {
  const min = parsePriceInput(minValue);
  const max = parsePriceInput(maxValue);
  if (Number.isNaN(min) || Number.isNaN(max)) return false;
  if (min !== null && max !== null && min > max) return false;
  return true;
}

export function productHasStock(product, { color = '', size = '' } = {}) {
  if (!product) return false;
  const colors = csv(product.colors);
  const allSizes = csv(product.sizes);
  const sellableSizes = allSizes.filter(item => item !== product.unavailableSize);

  if (product.variantStock && typeof product.variantStock === 'object') {
    const targetColors = color ? colors.filter(item => item === color) : colors;
    const targetSizes = size ? sellableSizes.filter(item => item === size) : sellableSizes;
    if (!targetColors.length || !targetSizes.length) return false;
    return targetColors.some(c => targetSizes.some(s => availableVariantStock(product, c, s) > 0));
  }

  const stock = product.stock == null ? 1 : Number(product.stock);
  if (!(stock > 0)) return false;
  if (color && !colors.includes(color)) return false;
  if (size && (!allSizes.includes(size) || size === product.unavailableSize)) return false;
  if (allSizes.length > 0 && sellableSizes.length === 0) return false;
  return true;
}

function productColorSearchTokens(product) {
  const keys = csv(product?.colors);
  const options = Array.isArray(product?.colorOptions) ? product.colorOptions : [];
  const tokens = [];
  for (const key of keys) {
    tokens.push(key);
    const match = options.find(item => item.key === key) || defaultColorOptions.find(item => item.key === key);
    if (match) {
      tokens.push(match.nameAr, match.nameEn);
    }
  }
  return tokens;
}

function searchText(product, categories) {
  const subId = normalizeSubcategoryId(product.subCategory);
  const subLabels = SUBCATEGORY_LABELS[subId] || [];
  const catMeta = Array.isArray(categories) ? categories.find(item => item.id === product.category) : null;
  const catLabels = [
    product.category,
    catMeta?.nameAr,
    catMeta?.nameEn,
    ...(CATEGORY_LABELS[product.category] || [])
  ];

  return normalizeSearchText(
    [
      product.name,
      product.enName,
      product.keywords,
      product.material,
      product.fabric,
      ...catLabels,
      subId,
      subId ? formatSubcategoryFallback(subId) : '',
      ...subLabels,
      ...productColorSearchTokens(product)
    ]
      .filter(Boolean)
      .join(' ')
  );
}

function searchMatcher(query, categories) {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (!tokens.length) return () => true;
  return product => {
    if (!product) return false;
    const text = searchText(product, categories);
    return tokens.every(token => text.includes(token));
  };
}

export function matchesSearch(product, query, categories = []) {
  return searchMatcher(query, categories)(product);
}

export function searchSuggestions(products, query, categories) {
  const matches = searchMatcher(query, categories);
  const suggestions = [];
  for (const product of products) {
    if (matches(product)) suggestions.push(product);
    if (suggestions.length === 5) break;
  }
  return suggestions;
}

export function availableSubcategories(products, category, { department = '', source = '', offers = false } = {}) {
  if (!Array.isArray(products) || !category || category === 'all') return [];
  const grouped = new Map();

  for (const product of products) {
    if (!product || product.category !== category) continue;
    if (department && !matchesDepartment(product, department)) continue;
    if ((source === 'iraq' || source === 'china') && productSource(product) !== source) continue;
    if (offers && !(Number(product.oldPrice) > Number(product.price))) continue;
    const subId = normalizeSubcategoryId(product.subCategory);
    if (!subId) continue;
    const existing = grouped.get(subId);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.set(subId, { id: subId, count: 1, sample: product });
    }
  }

  const order = SUBCATEGORY_ORDER[category] || [];
  return [...grouped.values()].sort((a, b) => {
    const indexA = order.indexOf(a.id);
    const indexB = order.indexOf(b.id);
    const rankA = indexA === -1 ? 999 : indexA;
    const rankB = indexB === -1 ? 999 : indexB;
    return rankA - rankB || a.id.localeCompare(b.id);
  });
}

export function availableSizes(products) {
  if (!Array.isArray(products)) return [];
  const unique = new Set();
  for (const product of products) {
    for (const size of csv(product?.sizes)) {
      if (size && size !== product?.unavailableSize) unique.add(size);
    }
  }
  return [...unique].sort((a, b) => {
    const idxA = SIZE_ORDER.indexOf(a);
    const idxB = SIZE_ORDER.indexOf(b);
    if (idxA !== -1 || idxB !== -1) return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
    const numA = Number(a);
    const numB = Number(b);
    if (Number.isFinite(numA) && Number.isFinite(numB)) return numA - numB;
    return a.localeCompare(b);
  });
}

export function availableColors(products) {
  if (!Array.isArray(products)) return [];
  const unique = new Set();
  for (const product of products) {
    for (const color of csv(product?.colors)) {
      if (color) unique.add(color);
    }
  }
  return [...unique];
}

export function filterCatalogProducts(products, options = {}) {
  if (!Array.isArray(products)) return [];
  const {
    department = '',
    category = 'all',
    sub = '',
    source = '',
    offers = false,
    query = '',
    size = '',
    color = '',
    minPrice = '',
    maxPrice = '',
    inStockOnly = false,
    sort = 'newest',
    feedSeed = null,
    categories = []
  } = options;

  const min = parsePriceInput(minPrice);
  const max = parsePriceInput(maxPrice);
  if (Number.isNaN(min) || Number.isNaN(max)) return [];
  if (min !== null && max !== null && min > max) return [];

  const normalizedSub = normalizeSubcategoryId(sub);
  const matches = searchMatcher(query, categories);

  const matched = products.filter(product => {
    if (!product) return false;
    if (department && !matchesDepartment(product, department)) return false;
    if (category && category !== 'all' && product.category !== category) return false;
    if (normalizedSub && normalizeSubcategoryId(product.subCategory) !== normalizedSub) return false;
    if ((source === 'iraq' || source === 'china') && productSource(product) !== source) return false;
    if (offers && !(Number(product.oldPrice) > Number(product.price))) return false;
    if (!matches(product)) return false;
    if (size && (!csv(product.sizes).includes(size) || size === product.unavailableSize)) return false;
    if (color && !csv(product.colors).includes(color)) return false;

    const price = Number(product.price);
    if (min !== null && !(price >= min)) return false;
    if (max !== null && !(price <= max)) return false;

    if (inStockOnly && !productHasStock(product, { color, size })) return false;

    return true;
  });

  if (sort === 'price_asc' || sort === 1) {
    return matched.sort((a, b) => Number(a.price) - Number(b.price) || compareProductRecency(a, b));
  }
  if (sort === 'price_desc' || sort === 2) {
    return matched.sort((a, b) => Number(b.price) - Number(a.price) || compareProductRecency(a, b));
  }
  return feedSeed == null ? matched.sort(compareProductRecency) : rankProducts(matched, feedSeed);
}

export function countSheetFilters(options = {}) {
  let count = 0;
  if (normalizeSubcategoryId(options.sub)) count += 1;
  if (options.size) count += 1;
  if (options.color) count += 1;
  if (parsePriceInput(options.minPrice) !== null) count += 1;
  if (parsePriceInput(options.maxPrice) !== null) count += 1;
  if (options.inStockOnly) count += 1;
  if (options.source === 'iraq' || options.source === 'china') count += 1;
  return count;
}
