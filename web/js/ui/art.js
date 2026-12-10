// Own line icons, item glyphs and the brand mark (no external assets).
// One stroke style everywhere: 24px grid, round caps, currentColor.

const I = {
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path class="shackle" d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/><path d="M12 14.5v2.2"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.3-1.5"/><path d="M12 14.5v2.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="8.6"/><path d="M8.3 12.3l2.6 2.6 5-5.2"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  xCircle: '<circle cx="12" cy="12" r="8.6"/><path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"/>',
  alert: '<path d="M12 4.2l8.6 15H3.4z"/><path d="M12 10v4.2M12 16.8v.01"/>',
  shield: '<path d="M12 3.2l7 2.8v5.6c0 4.3-2.9 7.6-7 9.2-4.1-1.6-7-4.9-7-9.2V6z"/><path d="M9 12.2l2.2 2.2 4.1-4.3"/>',
  scan: '<path d="M4 8.5V5.5A1.5 1.5 0 0 1 5.5 4h3M15.5 4h3A1.5 1.5 0 0 1 20 5.5v3M20 15.5v3a1.5 1.5 0 0 1-1.5 1.5h-3M8.5 20h-3A1.5 1.5 0 0 1 4 18.5v-3"/><path d="M7.5 12h9"/>',
  qr: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><path d="M13.5 13.5h2.5v2.5M20 13.5v.01M13.5 20h2.5M18.5 17.5H20V20h-1.5"/>',
  scooter: '<circle cx="6" cy="17" r="2.6"/><circle cx="18" cy="17" r="2.6"/><path d="M8.6 17h6.2l1.6-6.5"/><path d="M14.2 6.5h2.2l1.6 7.9"/><path d="M4.5 12.5h5.5l1.2 4.5"/>',
  box: '<path d="M12 3.2l8 4.4v8.8L12 20.8l-8-4.4V7.6z"/><path d="M4 7.6l8 4.4 8-4.4M12 12v8.8M8 5.4l8 4.4"/>',
  store: '<path d="M4 9.5L5.5 4.5h13L20 9.5"/><path d="M5 10.5v9.5h14v-9.5"/><path d="M4 9.5h16"/><path d="M10 20v-5h4v5"/>',
  wallet: '<rect x="3.5" y="6.5" width="17" height="13" rx="2.5"/><path d="M15.5 13h5"/><path d="M6.5 6.5l8.5-2.8.9 2.8"/>',
  live: '<circle cx="12" cy="12" r="1.8"/><path d="M8.6 8.6a4.8 4.8 0 0 0 0 6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M5.8 5.8a8.8 8.8 0 0 0 0 12.4M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>',
  user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c1.2-3.6 3.8-5.6 7-5.6s5.8 2 7 5.6"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.5V12l3 2"/>',
  arrowIn: '<path d="M17 7L7 17M7 9.5V17h7.5"/>',
  arrowOut: '<path d="M7 17L17 7M9.5 7H17v7.5"/>',
  chevron: '<path d="M9.5 6l6 6-6 6"/>',
  back: '<path d="M14.5 6l-6 6 6 6"/>',
  pause: '<path d="M9 6.5v11M15 6.5v11"/>',
  play: '<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>',
  restart: '<path d="M4.8 12.5a7.3 7.3 0 1 0 2.1-5.6"/><path d="M5 4.5v3.8h3.8"/>',
  ext: '<path d="M14 4h6v6M20 4l-8.5 8.5"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  offline: '<path d="M3.5 3.5l17 17"/><path d="M9 16.3a4.6 4.6 0 0 1 6 0"/><path d="M5.6 12.6a9.4 9.4 0 0 1 3.6-2.2M18.4 12.6a9.4 9.4 0 0 0-4.2-2.4"/><path d="M2.5 9a14 14 0 0 1 3.8-2.6M21.5 9A14 14 0 0 0 11 5.6"/><path d="M12 19.6v.01"/>',
  hash: '<path d="M5 9h14M5 15h14M10.2 4.5L8.6 19.5M15.4 4.5l-1.6 15"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.2M12 7.8v.01"/>',
  receipt: '<path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  home: '<path d="M4 10.8L12 4l8 6.8V20H4z"/><path d="M9.8 20v-5.5h4.4V20"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  bell: '<path d="M6.2 16.2V11a5.8 5.8 0 0 1 11.6 0v5.2l1.6 2H4.6z"/><path d="M10 20.5a2.1 2.1 0 0 0 4 0"/>',
  plusCircle: '<circle cx="12" cy="12" r="8.6"/><path d="M12 8.2v7.6M8.2 12h7.6"/>',
  eye: '<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.9"/>',
  key: '<circle cx="8" cy="15.5" r="3.8"/><path d="M10.8 12.8l8.2-8.2M16.3 7.3l2.2 2.2M14 9.6l1.9 1.9"/>',
  help: '<circle cx="12" cy="12" r="8.6"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 16.8v.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  hand: '<path d="M8 12.5V6.8a1.4 1.4 0 0 1 2.8 0v4.7M10.8 11V5.4a1.4 1.4 0 0 1 2.8 0V11M13.6 11V6.6a1.4 1.4 0 0 1 2.8 0v6.2"/><path d="M16.4 10.2a1.4 1.4 0 0 1 2.8 0v4.3a6.3 6.3 0 0 1-6.3 6.3h-.6a6 6 0 0 1-4.5-2l-3.1-3.6a1.5 1.5 0 0 1 2.2-2L8 14.5"/>',
  undo: '<path d="M9 14.5L4.5 10 9 5.5"/><path d="M4.5 10h10a5 5 0 0 1 0 10H11"/>',
  node: '<circle cx="12" cy="5.5" r="2"/><circle cx="5.5" cy="18" r="2"/><circle cx="18.5" cy="18" r="2"/><path d="M11 7.3l-4.5 8.9M13 7.3l4.5 8.9M7.5 18h9"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="1.8"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  camera: '<path d="M4 8.5h3.2l1.6-2.5h6.4l1.6 2.5H20v10.5H4z"/><circle cx="12" cy="13.4" r="3.2"/>',
  paste: '<rect x="5.5" y="5" width="13" height="15.5" rx="2"/><path d="M9 5V3.8h6V5M9 10.5h6M9 14h6"/>',
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16"/>',
  cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
};

export function icon(name, cls = '') {
  return `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || ''}</svg>`;
}

// ---------- item glyphs (line art, same stroke as the icons) ----------
const G = {
  jacket: '<path d="M8.6 3.6L12 6l3.4-2.4 3.9 2 1.6 4.6-.4 9.8h-3l-.3-7.6v7.9H6.8V12.4l-.3 7.6h-3L3.1 10.2l1.6-4.6z"/><path d="M12 6v14.3M8.4 10.2h2.2M13.4 10.2h2.2M8.6 3.6L10 7.4M15.4 3.6L14 7.4"/>',
  dress: '<path d="M9.2 3.2v3.4L7.4 10l-3 10.5h15.2L16.6 10l-1.8-3.4V3.2"/><path d="M9.2 6.6c1.6 1 4 1 5.6 0M7.4 10h9.2"/>',
  sneaker: '<path d="M3.2 16.4V9.8l3.6-1.2 2.9 3.4 6 1.6 4.4 1.3c.9.3 1.6 1 1.6 2v1.5H3.2z"/><path d="M3.2 16.4h18.5M9 11.4l1.5-1.4M11 12.8l1.5-1.4"/>',
  bag: '<path d="M4.8 9.2h14.4l-1.6 11H6.4z"/><path d="M8.6 9.2V7.4a3.4 3.4 0 0 1 6.8 0v1.8M5.6 13h12.8M6.1 16.6h11.8"/>',
  tee: '<path d="M8.6 4L12 5.6 15.4 4l5.6 3.1-2 3.9-2.5-1.1V20h-9V9.9L5 11 3 7.1z"/><path d="M9.6 4.6c.6 1.2 1.4 1.7 2.4 1.7s1.8-.5 2.4-1.7"/>',
  hat: '<path d="M3.6 16.4c0-1.1 2-1.6 3.2-1.6l1.5-6.4C8.6 7.1 9.8 6.4 12 6.4s3.4.7 3.7 2l1.5 6.4c1.2 0 3.2.5 3.2 1.6S16.5 18 12 18s-8.4-.5-8.4-1.6z"/><path d="M6.8 14.8c3.4.8 7 .8 10.4 0"/>',
};

/** Glyph key for a catalog item, with keyword fallback for hub catalogs that use other ids. */
export function itemKind(id, title = '') {
  const t = `${id || ''} ${title || ''}`.toLowerCase();
  return /jacket|denim|coat/.test(t) ? 'jacket' : /dress|floral|skirt/.test(t) ? 'dress' : /sneak|shoe/.test(t) ? 'sneaker'
    : /bag|bayong|rattan|tote/.test(t) ? 'bag' : /hat|cap/.test(t) ? 'hat' : 'tee';
}

/** Item thumbnail: a calm line glyph on a tinted tile (the tile is styled by the container). */
export function itemArt(id, title = '') {
  return `<span class="art" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${G[itemKind(id, title)]}</svg></span>`;
}

/** Display title of an item: without a trailing note in parentheses ("Denim jacket (ukay find)"). */
export const shortTitle = (title) => String(title || '').replace(/\s*\([^)]*\)\s*$/, '');

/** The brand mark: a "P" with a small check. `onDark` uses a translucent tile for the teal header. */
export function logoSVG(size = 30, { onDark = false } = {}) {
  const bg = onDark ? 'rgba(255,255,255,.16)' : '#0B5E57';
  return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" rx="9" fill="${bg}"/><path d="M9.5 22V8.5h6a4.2 4.2 0 0 1 0 8.4h-6" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 20.5l2 2 3.6-3.8" fill="none" stroke="#F2C063" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** Initials for a person or shop name ("Kuya Ben" -> "KB", "Mika" -> "M"). */
export function initials(name) {
  const parts = String(name || '?').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0][0]).toUpperCase();
}

/** Status bar glyphs (signal, wifi, battery), filled with currentColor. */
export const STATUS_ICONS = `<svg class="sb-ic" width="60" height="11" viewBox="0 0 66 12" fill="currentColor" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx=".8"/><rect x="4.5" y="6" width="3" height="6" rx=".8"/><rect x="9" y="3.5" width="3" height="8.5" rx=".8"/><rect x="13.5" y="1" width="3" height="11" rx=".8"/><path d="M29 3.2a9.5 9.5 0 0 1 12.6 0l-1.3 1.4a7.6 7.6 0 0 0-10 0zM31.4 5.8a6 6 0 0 1 7.8 0l-1.3 1.4a4.1 4.1 0 0 0-5.2 0zM33.8 8.4a2.4 2.4 0 0 1 3 0l-1.5 1.7z"/><rect x="44.5" y=".8" width="19" height="10.4" rx="3" fill="none" stroke="currentColor" stroke-opacity=".45"/><rect x="46.3" y="2.6" width="13.5" height="6.8" rx="1.6"/><path d="M64.8 4.2v3.6c.8-.3 1.2-1 1.2-1.8s-.4-1.5-1.2-1.8z" fill-opacity=".45"/></svg>`;

/** The decorative bottom bar of the wallet-style phones (inert: the role tabs do the navigation). */
export function bottomNav() {
  const it = (ic, t, on) => `<span class="${on ? 'on' : ''}">${icon(ic)}${t}</span>`;
  return `<nav class="bnav" aria-hidden="true">${it('home', 'Home', true)}${it('receipt', 'Orders')}<span class="fab">${icon('scan')}</span>${it('bell', 'Inbox')}${it('user', 'Me')}</nav>`;
}
