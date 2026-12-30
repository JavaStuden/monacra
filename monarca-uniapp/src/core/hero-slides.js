// Product photos for the rotating home banner.
// The shop can pick them in the admin config (home.hero.women.productIds = "5446,5451,..."),
// otherwise the newest in-stock products of the department with a real photo are used.

const MAX_SLIDES = 5;

const realPhoto = product => {
  const src = product?.images?.[0];
  return typeof src === 'string' && (/^https?:\/\//.test(src) || src.startsWith('/api/'));
};

const inStock = product => product && Number(product.stock ?? 1) > 0;

export function heroSlides(products, config, department, max = MAX_SLIDES) {
  const list = Array.isArray(products) ? products : [];
  const usable = list.filter(p => realPhoto(p) && inStock(p) && (!department || !p.gender || p.gender === department || p.gender === 'unisex'));
  const picked = String(config?.[`home.hero.${department}.productIds`] || '')
    .split(',').map(id => Number(id.trim())).filter(id => Number.isInteger(id) && id > 0);
  let chosen = [];
  if (picked.length) {
    const byId = new Map(usable.map(p => [Number(p.id), p]));
    chosen = picked.map(id => byId.get(id)).filter(Boolean);
  }
  if (!chosen.length) {
    chosen = [...usable].sort((a, b) => Number(b.id) - Number(a.id));
  }
  return chosen.slice(0, max).map(p => ({ id: Number(p.id), image: p.images[0] }));
}
