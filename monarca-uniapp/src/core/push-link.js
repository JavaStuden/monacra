// Where a store notification takes the customer when tapped.
// Links come from the admin panel: product/<id>, department/<women|men|kids>, search/<words>, home or empty.
export function pushLinkTarget(link) {
  const value = String(link || '').trim();
  let m = /^product\/(\d{1,12})$/.exec(value);
  if (m) return { page: 'product', query: { id: m[1] } };
  m = /^department\/(women|men|kids)$/.exec(value);
  if (m) return { page: 'home', department: m[1] };
  m = /^search\/(.{1,60})$/.exec(value);
  if (m) return { page: 'catalog', query: { q: m[1] } };
  return { page: 'home' };
}
