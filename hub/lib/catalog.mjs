// Demo catalog of a Filipino live-selling stall. Prices in PHP; the item ids match the web app's art.
export const SELLER = "Ate Joy's Ukay Live";

export const CATALOG = [
  { id: "denim-jacket", title: "Oversized denim jacket (ukay find)", pricePhp: 890 },
  { id: "floral-dress", title: "Floral sundress, size M", pricePhp: 650 },
  { id: "sneakers", title: "White low-top sneakers, US 8", pricePhp: 1250 },
  { id: "bayong-bag", title: "Handwoven bayong bag", pricePhp: 480 },
  { id: "retro-tee", title: "Retro graphic tee", pricePhp: 350 },
  { id: "bucket-hat", title: "Reversible bucket hat", pricePhp: 220 },
].map((it) => ({ ...it, image: `img/items/${it.id}.svg`, seller: SELLER }));

export const findItem = (id) => CATALOG.find((it) => it.id === id) ?? null;
