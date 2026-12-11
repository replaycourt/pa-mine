// Seller phone: merchant wallet with received and locked totals, incoming claims with the money
// already locked, "Book rider", and the settlement of the latest delivery.

import { itemArt, icon, bottomNav, shortTitle } from './art.js';
import { SELLER, riderName } from '../catalog.js';
import { php, ckb, esc, short, shortId, hhmmss, $, $$, reducedMotion } from '../core/util.js';
import { tweenMoney, flash } from './motion.js';

const CHIP = {
  claimed: ['Locking…', 'neutral', ''],
  locked: ['Buyer paid · locked', 'locked', 'lock'],
  shipped: ['With rider', 'ride', 'scooter'],
  delivered: ['Paid', 'paid', 'check'],
  refused: ['Cancelled', 'neutral', 'undo'],
  expired: ['Expired', 'neutral', 'clock'],
};

const at = (o, state) => {
  const t = (o.timeline || []).filter((x) => x.state === state).pop();
  return t ? hhmmss(t.at) : o.state === state && o.updatedAt ? hhmmss(o.updatedAt) : '';
};

export function mountSeller(root, app) {
  root.innerHTML = `
    <div class="screen app seller-app">
      <div class="app-top">
        <header class="w-head">
          <div class="wh-row"><span class="av sq" aria-hidden="true">${icon('store')}</span>
            <div class="who"><b>${esc(SELLER.name)}</b><span>Merchant · Pa-Mine hub</span></div>
            <span class="wh-ic" aria-hidden="true">${icon('bell')}</span></div>
          <div class="wh-kpis">
            <div class="kpi paid"><span>${icon('checkCircle')}Received today</span><b data-anchor="seller-paid">₱0</b></div>
            <div class="kpi locked"><span>${icon('lock')}Locked for you</span><b class="s-locked">₱0</b></div>
          </div>
        </header>
        <div class="w-strip" title="Fiber channel balance of the seller node (issues the hold invoices)"><span class="dotok"></span><span>Fiber channel · node2</span><b class="s-ckb">—</b></div>
      </div>
      <div class="app-body">
        <section class="s-settle" aria-live="polite"></section>
        <div class="w-sec"><b>Orders from the live</b><span class="badge s-count" hidden></span></div>
        <section class="s-orders"></section>
      </div>
      ${bottomNav()}
    </div>`;
  const scr = $('.seller-app', root);
  const listEl = $('.s-orders', scr);
  const settleEl = $('.s-settle', scr);
  const sigs = new Map();
  let settleSig = '';

  function card(o) {
    const [chip, tone, ic] = CHIP[o.state] || [o.state, 'neutral', ''];
    const price = php(o.pricePhp);
    const fee = php(app.store.state.riderFeePhp);
    const hold = !o.fiber || o.fiber.riderFeeMode !== 'after';
    const chipHTML = `<span class="chip ${tone}">${o.state === 'claimed' ? '<i class="spin"></i>' : ic ? icon(ic) : ''}${chip}</span>`;
    let status = '';
    let extra = '';
    if (o.state === 'claimed') status = `Buyer's wallet is paying ${price}`;
    if (o.state === 'locked') {
      status = 'Releases at delivery';
      extra = `<button type="button" class="btn btn-primary wide book" data-act="ship" data-order="${esc(o.id)}">${icon('scooter')}Book rider</button>
        <p class="o-sub">${hold ? `Booking locks the ${fee} rider fee with the same hash.` : `The ${fee} rider fee is paid on hand-over.`}</p>`;
    }
    if (o.state === 'shipped') status = `${esc(riderName(o.rider))} is delivering · ${price} still locked`;
    if (o.state === 'delivered') status = `+${price} settled to your node`;
    if (o.state === 'refused') status = 'Refused at the door · back in stock';
    if (o.state === 'expired') status = 'Hold expired · cancelled, nothing taken';
    const when = at(o, 'claimed') || hhmmss(o.createdAt);
    return `<article class="card o-card st-${o.state}" data-order="${esc(o.id)}">
      <div class="o-row">${itemArt(o.itemId, o.title)}
        <div class="o-main"><b>${esc(shortTitle(o.title) || o.itemId)}</b><span>@${esc(o.buyer || 'buyer')} · #${esc(shortId(o.id))}${when ? ` · ${when}` : ''}</span></div>
        <b class="o-amt">${price}</b></div>
      <div class="o-status">${chipHTML}<span>${status}</span></div>
      ${extra}
    </article>`;
  }

  // The latest state change was a delivery: show its settlement like a wallet receipt.
  function settlement() {
    const o = app.store.state.orders.get(app.store.state.lastOrderId);
    const sig = o && o.state === 'delivered' ? o.id : '';
    if (sig === settleSig) return;
    settleSig = sig;
    if (!sig) { settleEl.innerHTML = ''; return; }
    // A new settlement is the news: bring it into view.
    const body = $('.app-body', scr);
    if (body.scrollTop) body.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    const fee = app.store.state.riderFeePhp;
    const f = o.fiber || {};
    const same = f.riderFeeMode !== 'after' && (!f.riderFeePaymentHash || f.riderFeePaymentHash === o.paymentHash);
    const t = at(o, 'delivered');
    const tFee = f.riderPaidAt ? hhmmss(f.riderPaidAt) : t;
    settleEl.innerHTML = `<div class="w-sec"><b>Settlement · #${esc(shortId(o.id))}</b><span class="okt">${icon('check')}Settled</span></div>
      <div class="txl">
        <div class="tx"><span class="tx-ic in">${icon('arrowIn')}</span><div class="tx-m"><b>From @${esc(o.buyer || 'buyer')}</b><span>#${esc(shortId(o.id))}${t ? ` · ${t}` : ''}</span></div><div class="tx-r"><b class="pos">+${php(o.pricePhp)}</b></div></div>
        <div class="tx"><span class="tx-ic">${icon('arrowOut')}</span><div class="tx-m"><b>Rider fee · ${esc(riderName(o.rider))}</b><span>${same ? 'Same hash' : 'Paid after settle'}${tFee ? ` · ${tFee}` : ''}</span></div><div class="tx-r"><b>−${php(fee)}</b></div></div>
        <div class="tx total"><div class="tx-m"><b>Net to your node</b><span title="${esc(o.paymentHash || '')}">Ref. ${esc(short(o.paymentHash, 6, 4))}</span></div><div class="tx-r"><b>${php((+o.pricePhp || 0) - fee)}</b></div></div>
      </div>`;
  }

  function render(animate = false) {
    const s = app.store.state;
    const orders = app.store.list().slice().reverse();
    const count = $('.s-count', scr);
    count.hidden = !orders.length;
    count.textContent = `${orders.length} order${orders.length === 1 ? '' : 's'}`;
    const paidEl = $('[data-anchor="seller-paid"]', scr);
    const lockEl = $('.s-locked', scr);
    const paid = app.store.paidPhp();
    const locked = app.store.lockedPhp();
    if (animate && paidEl._amount != null && paid !== paidEl._amount) flash(paidEl.closest('.kpi'), 'light');
    if (animate && lockEl._amount != null && locked > lockEl._amount) flash(lockEl.closest('.kpi'), 'light');
    tweenMoney(paidEl, paid, { animate });
    tweenMoney(lockEl, locked, { animate });
    $('.kpi.locked', scr).classList.toggle('on', locked > 0);
    const b = s.balances.seller;
    $('.s-ckb', scr).textContent = b && b.channelCkb != null ? ckb(b.channelCkb) : '—';
    settlement();
    if (!orders.length) {
      listEl.innerHTML = `<div class="empty">${icon('box')}<b>No claims yet</b><span>Pin an item on your live. When a buyer taps Mine, the order lands here with the money already locked.</span></div>`;
      sigs.clear();
      return;
    }
    $('.empty', listEl)?.remove();
    orders.forEach((o, i) => {
      const sig = `${o.state}|${o.rider || ''}`;
      let node = $(`.o-card[data-order="${CSS.escape(o.id)}"]`, listEl);
      if (!node || sigs.get(o.id) !== sig) {
        const fresh = document.createElement('div');
        fresh.innerHTML = card(o);
        const c = fresh.firstElementChild;
        if (node) node.replaceWith(c); else listEl.insertBefore(c, listEl.children[i] || null);
        if (animate) c.classList.add(node ? 'changed' : 'enter');
        node = c;
        sigs.set(o.id, sig);
      }
      if (listEl.children[i] !== node) listEl.insertBefore(node, listEl.children[i] || null);
    });
  }

  scr.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="ship"]');
    if (b && !b.disabled) {
      const html = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<i class="spin"></i>Booking…';
      app.act.ship(b.dataset.order).catch(() => { b.disabled = false; b.innerHTML = html; });
    }
  });

  render();
  return {
    role: 'seller',
    root: scr,
    update(info = {}) { render(!info.instant && !!info.ev && info.ev.type !== 'meta'); },
    reset() { sigs.clear(); settleSig = ''; listEl.innerHTML = ''; settleEl.innerHTML = ''; render(); },
    cueTarget(c) {
      if (c.action !== 'ship') return null;
      const sel = c.orderId ? `[data-act="ship"][data-order="${CSS.escape(c.orderId)}"]` : '[data-act="ship"]';
      return $(sel, scr);
    },
    paidAnchor() { return $('[data-anchor="seller-paid"]', scr); },
    cardAnchor(orderId) { return $(`.o-card[data-order="${CSS.escape(orderId)}"]`, scr); },
    coinAnchor(orderId) { return $(`.o-card[data-order="${CSS.escape(orderId)}"] .chip`, scr); },
    all() { return $$('.o-card', scr); },
  };
}
