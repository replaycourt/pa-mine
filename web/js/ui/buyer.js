// Buyer phone: a wallet with the locked amount, the active order, the delivery QR and receipts.
// It follows the order that is in focus, and shows that order's buyer. All demo buyers pay from one
// demo wallet (node1), so the balance is shared and labelled as such.

import { itemArt, icon, initials, bottomNav, shortTitle } from './art.js';
import { itemById, BUYER, SELLER, DEMO_BUYER_NAMES, buyerInfo, riderName } from '../catalog.js';
import { qrSVG } from '../core/qr.js';
import { deliveryCode, newPreimage } from '../core/crypto.js';
import { php, ckb, esc, short, shortId, hhmmss, $ } from '../core/util.js';
import { tweenMoney, flash } from './motion.js';

const STEPS = ['Claimed', 'Locked', 'With rider', 'Delivered'];
const STEP_OF = { claimed: 1, locked: 2, shipped: 3, delivered: 4 };

function progress(state) {
  const n = STEP_OF[state] || 0;
  return `<div class="prog" role="img" aria-label="Order progress: ${esc(STEPS[n - 1] || '')}">${STEPS.map((l, i) => `<i class="${i < n ? 'on' : ''}${i === n - 1 && n < 4 ? ' cur' : ''}${i === n - 1 ? ' last' : ''}"></i>`).join('')}</div>
    <div class="prog-lbl" aria-hidden="true">${STEPS.map((l, i) => `<span class="${i < n ? 'on' : ''}">${l}</span>`).join('')}</div>`;
}

const listNames = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || '');

const at = (o, state) => {
  const t = (o.timeline || []).filter((x) => x.state === state).pop();
  return t ? hhmmss(t.at) : o.state === state && o.updatedAt ? hhmmss(o.updatedAt) : '';
};

export function mountBuyer(root, app) {
  root.innerHTML = `
    <div class="screen app buyer-app">
      <div class="app-top">
        <header class="w-head">
          <div class="wh-row"><span class="av b-av" aria-hidden="true">${esc(initials(BUYER.name))}</span>
            <div class="who"><b class="b-hi">Hi, ${esc(BUYER.name)}</b><span>Shared demo wallet · node1</span></div>
            <span class="wh-ic" aria-hidden="true">${icon('bell')}</span></div>
          <div class="wh-bal">
            <span class="lbl">Available balance ${icon('eye')}</span>
            <b class="amt w-bal">₱—</b>
            <span class="sub w-ckb"></span>
            <span class="cashin" aria-hidden="true">${icon('plusCircle')}Cash in</span>
          </div>
        </header>
        <div class="w-actions" aria-hidden="true">${[['scan', 'Scan'], ['qr', 'My code'], ['receipt', 'Orders'], ['clock', 'History']].map(([i, t]) => `<span><i>${icon(i)}</i>${t}</span>`).join('')}</div>
      </div>
      <div class="app-body">
        <section class="b-focus" aria-live="polite"></section>
        <section class="b-history"></section>
      </div>
      ${bottomNav()}
    </div>`;
  const scr = $('.buyer-app', root);
  const focusEl = $('.b-focus', scr);
  let shown = '';
  let persona = '';

  function header(o, animate) {
    const who = buyerInfo(o ? o.buyer : BUYER.handle);
    if (who.handle === persona) return;
    persona = who.handle;
    $('.b-av', scr).textContent = initials(who.name);
    $('.b-hi', scr).textContent = `Hi, ${who.name}`;
    if (animate) flash($('.wh-row', scr), 'teal');
  }

  function wallet(animate) {
    const s = app.store.state;
    const b = s.balances.buyer;
    // All personas share the demo wallet (node1), and Fiber reports its channel balance including
    // every payment that is still held, so the spendable part is the balance minus everything
    // locked in open orders of all demo buyers. The sub line says that the wallet is shared.
    const chan = b && b.channelCkb != null ? +b.channelCkb : null;
    // A delivery settles a moment before the node reports its new balance: until then, count the
    // settled price as spent, so the balance does not jump up and back down.
    const since = b && b.at ? Date.parse(b.at) : Infinity;
    const settling = app.store.list().filter((o) => o.state === 'delivered' && Date.parse(o.updatedAt) > since).reduce((n, o) => n + (+o.pricePhp || 0), 0);
    tweenMoney($('.w-bal', scr), chan != null ? Math.max(0, chan / s.rate - app.store.lockedPhp() - settling) : null, { animate, hold: 1600 / app.speed() });
    $('.w-ckb', scr).innerHTML = `Shared by ${esc(listNames(DEMO_BUYER_NAMES))}${chan != null ? ` · ${esc(ckb(chan, 2))}` : ''}<span class="rate-m"> · 1 CKB = ₱${esc(+(1 / s.rate).toFixed(2))} (demo rate)</span>`;
    $('.w-ckb', scr).title = chan != null ? `${ckb(chan, 2)} in the demo wallet's Fiber channels (node1), including money locked in open orders` : '';
  }

  function txRow(ic, title, sub, amt, chip, cls = '') {
    return `<div class="tx"><span class="tx-ic ${cls}">${icon(ic)}</span><div class="tx-m"><b>${title}</b><span>${sub}</span></div><div class="tx-r">${amt}${chip}</div></div>`;
  }

  function focusHTML(o) {
    if (!o) {
      return `<div class="w-sec"><b>Active order</b></div>
        <div class="card b-empty"><span class="e-ic">${icon('lock')}</span><b>Tap Mine on a live</b>
        <p>Your money gets locked, not sent. The seller only gets it when the parcel is in your hands.</p></div>`;
    }
    const it = itemById(o.itemId) || {};
    const title = shortTitle(o.title || it.title || 'Item');
    const seller = it.seller || SELLER.name;
    const sellerShort = SELLER.short;
    const rider = riderName(o.rider);
    const price = php(o.pricePhp);
    const id = `#${esc(shortId(o.id))}`;
    const row = `<div class="o-row">${itemArt(o.itemId, title)}<div class="o-main"><b>${esc(title)}</b><span>${id} · ${esc(sellerShort)}</span></div><b class="o-amt">${price}</b></div>`;
    const hash = o.paymentHash ? `<code title="${esc(o.paymentHash)}">${esc(short(o.paymentHash, 10, 6))}</code>` : '';
    const locked = app.store.lockedPhp(o.buyer || BUYER.handle);

    if (o.state === 'claimed') {
      return `<div class="banner neutral"><i class="spin"></i><span><b>Locking ${price}</b> in a Fiber hold invoice…</span></div>
        <div class="w-sec"><b>Active order</b><span class="muted">${id}</span></div>
        <div class="card order">${row}${progress('claimed')}
          <ul class="b-steps">
            <li class="ok">${icon('key')}<span>Secret made on this phone<small>It stays here until the door.</small></span></li>
            <li class="ok">${icon('shield')}<span>Only its fingerprint was sent<small>sha256 ${hash}</small></span></li>
            <li class="busy"><i class="spin"></i><span>Locking ${price} in a hold invoice…</span></li>
          </ul></div>`;
    }
    if (o.state === 'locked') {
      return `<div class="banner gold">${icon('lock', 'lockanim')}<span><b>${php(locked || o.pricePhp)} locked</b> · paid only at delivery</span>${icon('chevron')}</div>
        <div class="w-sec"><b>Active order</b><span class="muted">${id}</span></div>
        <div class="card order">${row}${progress('locked')}
          <p class="o-note">Not paid yet. The seller gets it only when the rider scans your code at the door.</p>
          <p class="o-hash">Fiber hold invoice · payment <b>${esc(o.fiber?.payerStatus || 'Inflight')}</b> · ${hash}</p></div>`;
    }
    if (o.state === 'shipped') {
      const secret = app.adapter.secretFor(o.id);
      const who = buyerInfo(o.buyer);
      const qr = secret
        ? `<div class="qr" data-qr="${esc(o.id)}">${qrSVG(deliveryCode(o.id, secret), { label: 'Delivery code QR', fg: '#0F1F1D' })}</div>`
        : `<div class="qr qr-hidden" data-qr="${esc(o.id)}"><div class="qr-blur">${qrSVG(`pamine:hidden:${newPreimage()}`, { label: 'hidden code' })}</div>
            <span>${icon('lock')}The secret stays on ${esc(who.name)}'s phone. A recording only reveals it once an order is delivered.</span></div>`;
      return `<div class="banner gold">${icon('lock')}<span><b>${php(locked || o.pricePhp)} locked</b> · rides with ${esc(rider)}</span>${icon('scooter')}</div>
        <div class="card qrcard">
          <div class="qr-head"><b>Your delivery code</b><span>${id} · ${esc(title)}</span></div>
          ${qr}
          <p class="qr-foot">Show it at the door. Scanning it releases the ${price} to the seller.</p>
          ${progress('shipped')}
        </div>`;
    }
    if (o.state === 'delivered') {
      const t = at(o, 'delivered');
      return `<div class="banner green">${icon('checkCircle')}<div><b>Delivered. ${price} paid to ${esc(sellerShort)}.</b><span>Released${t ? ` at ${t}` : ''} when ${esc(rider)} scanned your code.</span></div></div>
        <div class="w-sec"><b>Recent</b><span class="muted">${id}</span></div>
        <div class="txl">
          ${txRow('store', esc(seller), `Paid at delivery${t ? ` · ${t}` : ''}`, `<b>−${price}</b>`, `<span class="chip paid">${icon('check')}Paid</span>`)}
          ${txRow('lock', `Locked for ${id}`, `Hold released${t ? ` · ${t}` : ''}`, `<b class="dim">${price}</b>`, '<span class="chip neutral">Released</span>')}
        </div>`;
    }
    // A refusal or a timeout cancels the hold: no money moved, so nothing is "refunded" either.
    const expired = o.state === 'expired';
    const t = at(o, o.state);
    const when = t ? ` at ${t}` : '';
    const neverPaid = expired && !(o.fiber && o.fiber.lockedAt);
    const head = neverPaid ? 'Claim expired. Nothing was paid.' : 'Hold cancelled. Nothing was taken.';
    const why = neverPaid
      ? `The claim was never paid, so its invoice expired${when}.`
      : `${expired ? 'The hold timed out' : 'You refused the parcel at the door'}, so the hold was cancelled${when}. Your ${price} never left your wallet.`;
    return `<div class="banner back">${icon('undo')}<div><b>${head}</b><span>${why}</span></div></div>
      <div class="w-sec"><b>Recent</b><span class="muted">${id}</span></div>
      <div class="txl">
        ${txRow('lock', `${neverPaid ? 'Claim' : 'Hold'} for ${id}`, esc(title), `<b class="dim">${price}</b>`, `<span class="chip back">${expired ? 'Expired' : 'Cancelled'}</span>`, 'in')}
        ${txRow('store', esc(seller), 'Nothing paid, no fees', '<b class="dim">₱0</b>', '<span class="chip neutral">Not paid</span>')}
      </div>`;
  }

  const LABEL = { claimed: ['Claimed', 'neutral'], locked: ['Locked', 'locked'], shipped: ['With rider', 'ride'], delivered: ['Received', 'paid'], refused: ['Cancelled', 'back'], expired: ['Expired', 'back'] };
  function history(f) {
    const who = f ? f.buyer : null;
    const rest = app.store.list().filter((o) => (!f || o.id !== f.id) && (!who || o.buyer === who)).reverse();
    $('.b-history', scr).innerHTML = rest.length ? `<div class="w-sec"><b>Your other orders</b></div><div class="txl">${rest.map((o) => {
      const [lab, tone] = LABEL[o.state] || [o.state, 'neutral'];
      return `<div class="tx h-row">${itemArt(o.itemId, o.title)}<div class="tx-m"><b>${esc(shortTitle(o.title))}</b><span>#${esc(shortId(o.id))}</span></div><div class="tx-r"><b>${php(o.pricePhp)}</b><span class="chip ${tone}">${lab}</span></div></div>`;
    }).join('')}</div>` : '';
  }

  // In the studio the phone follows whichever buyer acts. On its own (?role=buyer, phones) it
  // stays the phone of one person: Mika's orders, latest change first.
  function pickFocus() {
    const f = app.store.focus();
    if (!app.single) return f;
    if (f && f.buyer === BUYER.handle) return f;
    const mine = app.store.list().filter((o) => o.buyer === BUYER.handle);
    if (!mine.length) return f;
    return mine.sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt))).pop();
  }

  function render(animate = false) {
    const f = pickFocus();
    header(f, animate);
    wallet(animate);
    const sig = f ? `${f.id}:${f.state}:${!!app.adapter.secretFor(f.id)}` : 'none';
    if (sig !== shown) {
      const sameOrder = shown.split(':')[0] === (f ? f.id : 'none');
      shown = sig;
      focusEl.innerHTML = focusHTML(f);
      focusEl.dataset.state = f ? f.state : 'none';
      focusEl.classList.remove('enter', 'fresh');
      if (animate) {
        void focusEl.offsetWidth;
        focusEl.classList.add(sameOrder ? 'fresh' : 'enter');
      }
      $('.app-body', scr).scrollTop = 0;
    }
    history(f);
  }

  render();
  return {
    role: 'buyer',
    root: scr,
    update(info = {}) { render(!info.instant && info.ev && info.ev.type !== 'meta'); },
    reset() { shown = ''; persona = ''; render(); },
    cueTarget() { return null; },
    coinSlot() { return $('.banner .ic', scr); },
    ghostSlot() { return null; },
    walletAnchor() { return $('.w-bal', scr); },
    qrEl(orderId) { return $(`.qr[data-qr="${CSS.escape(orderId)}"]`, scr); },
    popWallet() { flash($('.wh-bal', scr), 'teal'); },
  };
}
