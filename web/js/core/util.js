// Small shared helpers: DOM, formatting, timing.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Create an element from an HTML string (first element child). */
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0, minimumFractionDigits: 0 });
export const php = (n) => (n == null || Number.isNaN(+n) ? '₱—' : peso.format(Math.round(+n)));
export const ckb = (n, digits = 0) => (n == null || Number.isNaN(+n) ? '— CKB' : `${(+n).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 })} CKB`);

/** 0x1234…abcd style shortening for hashes and outpoints. */
export function short(h, head = 6, tail = 4) {
  const s = String(h || '');
  if (s.length <= head + tail + 3) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

/** Order ids: short ones (PM-1001) stay whole, long ones keep their tail. */
export const shortId = (id) => { const s = String(id || ''); return s.length <= 10 ? s : s.slice(-6); };

export function hhmmss(at) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  return d.toISOString().slice(11, 19);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('no-motion');

/** Testnet explorer link for a tx hash or a channel outpoint (tx hash = first 32 bytes). */
export const EXPLORER = 'https://testnet.explorer.nervos.org';
export function txFromOutpoint(op) {
  const m = String(op || '').match(/^(0x)?([0-9a-fA-F]{64})/);
  return m ? `0x${m[2].toLowerCase()}` : null;
}
export function outpointIndex(op) {
  const s = String(op || '');
  const colon = s.match(/:(\d+)$/);
  if (colon) return +colon[1];
  const m = s.match(/^(?:0x)?[0-9a-fA-F]{64}([0-9a-fA-F]{8})$/);
  if (!m) return null;
  // Molecule OutPoint: index is a little-endian u32 after the tx hash.
  const b = m[1].match(/../g).map((x) => parseInt(x, 16));
  return b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24);
}
export const txUrl = (tx) => `${EXPLORER}/transaction/${tx}`;

export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => true, () => false);
  return Promise.resolve(false);
}

let toastTimer;
export function toast(msg, kind = 'info') {
  let t = document.getElementById('toast');
  if (!t) {
    t = el('<div id="toast" class="toast" role="status" aria-live="polite"></div>');
    document.body.append(t);
  }
  t.textContent = msg;
  t.dataset.kind = kind;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 3600);
}
