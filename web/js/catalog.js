// Built-in demo catalog, identical to the hub's (hub/lib/catalog.mjs). Recorded runs and the
// hub's GET /api/catalog override it; art is matched by id (or by keyword for unknown ids).

export const SELLER = { name: "Ate Joy's Ukay Live", short: 'Ate Joy', place: 'Quezon City' };
export const RIDER = { name: 'Kuya Ben', handle: 'kuya-ben' };

// Demo buyers. The Live mode claims as "mika"; recordings may contain others.
const BUYERS = {
  mika: { name: 'Mika', place: 'Marikina' },
  rhea: { name: 'Rhea', place: 'Pasig' },
  paolo: { name: 'Paolo', place: 'Cubao' },
};
export const BUYER = { handle: 'mika', ...BUYERS.mika };
// The demo buyers all pay from one demo wallet (node1); the buyer phone says so.
export const DEMO_BUYER_NAMES = Object.values(BUYERS).map((b) => b.name);
export function buyerInfo(handle) {
  const h = String(handle || 'mika').toLowerCase();
  if (BUYERS[h]) return { handle: h, ...BUYERS[h] };
  const name = h.replace(/[^a-z0-9]+/gi, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase()) || 'Buyer';
  return { handle: h, name, place: 'Metro Manila' };
}
export function riderName(handle) {
  if (!handle || handle === RIDER.handle) return RIDER.name;
  return String(handle).replace(/[-_.]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const CATALOG = [
  { id: 'denim-jacket', title: 'Oversized denim jacket (ukay find)', pricePhp: 890, note: 'Size L · 9/10 condition' },
  { id: 'floral-dress', title: 'Floral sundress, size M', pricePhp: 650, note: 'Like new · cotton' },
  { id: 'sneakers', title: 'White low-top sneakers, US 8', pricePhp: 1250, note: 'Light wear · cleaned' },
  { id: 'bayong-bag', title: 'Handwoven bayong bag', pricePhp: 480, note: 'Rattan · made in Bohol' },
  { id: 'retro-tee', title: 'Retro graphic tee', pricePhp: 350, note: 'Size L · soft cotton' },
  { id: 'bucket-hat', title: 'Reversible bucket hat', pricePhp: 220, note: 'One size · teal / check' },
].map((it) => ({ ...it, seller: SELLER.name }));

let items = CATALOG.slice();

/** Merge a hub or recording catalog over the built-in one. */
export function setCatalog(list) {
  if (!Array.isArray(list) || !list.length) { items = CATALOG.slice(); return; }
  items = list.map((it) => {
    const base = CATALOG.find((c) => c.id === it.id) || {};
    return { ...base, ...it, note: it.note || base.note || '' };
  });
}

export const catalog = () => items;
export const itemById = (id) => items.find((i) => i.id === id) || CATALOG.find((i) => i.id === id) || null;
