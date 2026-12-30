import { computed, ref, shallowRef } from 'vue';
import { state, loadProductsById, refreshCategories } from './store.js';
import { CATALOG_TTL, getFeedIndex, readPreview, savePreview } from './core/catalog-data.js';
import { HOME_BATCH_SIZE, filterHomeProducts, matchesDepartment, productSource } from './core/commerce.js';

export function useHomeFeed() {
  const homeSource = ref('all');
  const loading = ref(false);
  const failed = ref(false);
  const visibleProducts = shallowRef([]);
  const allDepartmentProducts = shallowRef([]);
  const filteredProducts = computed(() => homeSource.value === 'all' ? allDepartmentProducts.value :
    allDepartmentProducts.value.filter(p => productSource(p) === homeSource.value));
  const iraqCount = computed(() => allDepartmentProducts.value.filter(p => productSource(p) === 'iraq').length);
  const chinaCount = computed(() => allDepartmentProducts.value.length - iraqCount.value);
  const cursor = ref(0);
  const remainingCount = computed(() => Math.max(0, filteredProducts.value.length - cursor.value));
  let generation = 0, index, currentDepartment, currentSeed, activeSource, retryPage = false;

  async function refresh(force = false, more = false) {
    const department = state.department;
    const seed = state.feedSeed;
    const source = homeSource.value;
    const sameList = department === currentDepartment && source === activeSource && seed === currentSeed;
    if (sameList && !force && !more && !failed.value && (loading.value || (index && Date.now() - index.time < CATALOG_TTL))) return;
    if (more && (loading.value || !remainingCount.value || !sameList)) return;
    const token = ++generation;
    if (department !== currentDepartment || source !== activeSource) {
      index = null;
      const known = state.products.filter(p => matchesDepartment(p, department));
      const preview = known.length ? known : readPreview(department);
      allDepartmentProducts.value = preview;
      visibleProducts.value = filteredProducts.value.slice(0, HOME_BATCH_SIZE);
      cursor.value = visibleProducts.value.length;
    }
    currentDepartment = department;
    currentSeed = seed;
    activeSource = source;
    loading.value = true;
    failed.value = false;
    refreshCategories();
    try {
      const nextIndex = more && index ? index : await getFeedIndex(department, force);
      if (token !== generation) return;
      const ranked = more && index ? allDepartmentProducts.value :
        filterHomeProducts(nextIndex.rows, department, 'all', seed);
      const eligible = source === 'all' ? ranked : ranked.filter(row => productSource(row) === source);
      let position = more && index ? cursor.value : 0;
      let rows = [];
      // A product can be removed after the index was read. Advance past missing IDs.
      do {
        const ids = eligible.slice(position, position + HOME_BATCH_SIZE).map(row => row.id);
        position += ids.length;
        if (!ids.length) break;
        const result = await loadProductsById(ids, nextIndex);
        if (token !== generation) return;
        rows = result.rows.filter(row => matchesDepartment(row, department) &&
          (source === 'all' || productSource(row) === source));
      } while (!rows.length && position < eligible.length);
      const byId = new Map(state.products.map(p => [p.id, p]));
      const page = rows.map(row => byId.get(row.id)).filter(Boolean);
      visibleProducts.value = more && index ? [...visibleProducts.value, ...page] : page;
      if (!more && source === 'all') savePreview(department, rows);
      index = nextIndex;
      allDepartmentProducts.value = ranked;
      cursor.value = position;
    } catch {
      if (token === generation) {
        retryPage = more;
        failed.value = true;
      }
    } finally {
      if (token === generation) loading.value = false;
    }
  }

  return { homeSource, loading, failed, visibleProducts, allDepartmentProducts, filteredProducts,
    iraqCount, chinaCount, remainingCount, refresh, loadMore: () => !failed.value && refresh(false, true),
    retry: () => refresh(!retryPage, retryPage) };
}
