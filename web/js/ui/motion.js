// Calm motion for state changes only: balances count to their new value, a changed status or
// tile gets a short soft highlight, the autopilot's tap shows a quiet ring. With reduced motion
// every value is set at once and nothing moves.

import { reducedMotion, el, php } from '../core/util.js';

let layer;
function fx() {
  if (!layer) {
    layer = el('<div class="fx" aria-hidden="true"></div>');
    document.body.append(layer);
  }
  return layer;
}

const rectOf = (t) => (t && t.getBoundingClientRect ? t.getBoundingClientRect() : t);
const visible = (r) => r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
const easeOut = (t) => 1 - (1 - t) ** 3;

/**
 * Show an amount, counting from the shown value to the new one when `animate` is set.
 * The element remembers its value, so repeated renders with the same amount do nothing.
 * `hold` waits that long for the value to settle first: two quick changes that cancel out
 * (a settle, then the channel balance that follows it) leave the amount still.
 */
export function tweenMoney(node, value, { animate = true, fmt = php, duration = 650, hold = 0 } = {}) {
  if (!node) return;
  const to = value == null || Number.isNaN(+value) ? null : +value;
  if (hold && animate && to != null && node._amount != null && !reducedMotion()) {
    if (node._holdT ? node._pending === to : to === node._amount) return;
    clearTimeout(node._holdT);
    node._pending = to;
    node._holdT = setTimeout(() => { node._holdT = 0; tweenMoney(node, to, { animate: true, fmt, duration }); }, hold);
    return;
  }
  clearTimeout(node._holdT);
  node._holdT = 0;
  const from = node._amount;
  if (to === from && node._fmt === fmt) return;
  cancelAnimationFrame(node._raf || 0);
  node._amount = to;
  node._fmt = fmt;
  if (to == null || from == null || !animate || reducedMotion() || document.hidden) {
    node.textContent = fmt(to);
    return;
  }
  const t0 = performance.now();
  node.classList.add('counting');
  const step = (now) => {
    const k = Math.min(1, (now - t0) / duration);
    node.textContent = fmt(from + (to - from) * easeOut(k));
    if (k < 1) node._raf = requestAnimationFrame(step);
    else { node.textContent = fmt(to); node.classList.remove('counting'); }
  };
  node._raf = requestAnimationFrame(step);
}

/** A short soft highlight behind an element whose state just changed. */
export function flash(node, tone = 'teal') {
  if (!node || reducedMotion()) return;
  const clear = () => node.classList.remove(...[...node.classList].filter((c) => c.startsWith('flash')));
  clear();
  void node.offsetWidth;
  node.classList.add('flash', `flash-${tone}`);
  clearTimeout(node._flashT);
  node._flashT = setTimeout(clear, 1100);
}

/** Quiet tap feedback, used when the autopilot presses a button. */
export function tapRipple(target) {
  const r = rectOf(target);
  if (!visible(r) || reducedMotion()) return;
  const dot = el('<div class="tap-ring"></div>');
  dot.style.left = `${r.left + r.width / 2}px`;
  dot.style.top = `${r.top + r.height / 2}px`;
  fx().append(dot);
  dot.animate([{ transform: 'translate(-50%,-50%) scale(.6)', opacity: 0.55 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 0 }], { duration: 420, easing: 'ease-out' }).finished.then(() => dot.remove());
}

/**
 * Scroll the phone screen that holds `node` so the element is fully in view, clear of the
 * bottom bar and with room for the cue bubble above it (never scrolls the page).
 */
export function reveal(node) {
  const box = node && node.closest('.app-body, .sheet-body');
  if (!box) return;
  const r = node.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const s = b.height / box.clientHeight || 1; // the studio scales the phones
  const nav = box.parentElement && box.parentElement.querySelector(':scope > .bnav');
  const nr = nav ? nav.getBoundingClientRect() : null;
  const bottom = (nr && nr.height ? Math.min(b.bottom, nr.top) : b.bottom) - 12 * s;
  const top = b.top + 50 * s;
  let dy = 0;
  if (r.bottom > bottom) dy = r.bottom - bottom;
  if (r.top - dy < top) dy = r.top - top;
  if (Math.abs(dy) < 1) return;
  box.scrollTo({ top: box.scrollTop + dy / s, behavior: reducedMotion() ? 'auto' : 'smooth' });
}
