// Live phone: the simulated live-selling stream with comments, the item strip and the Mine button.

import { itemArt, icon, initials, shortTitle as short } from './art.js';
import { frameURL } from './scene.js';
import { catalog, itemById, SELLER, BUYER } from '../catalog.js';
import { php, esc, el, $, reducedMotion } from '../core/util.js';

const CHAT = [
  ['jenjen', 'ganda!'],
  ['rico_m', 'size po ng jacket?'],
  ['ayesha', 'legit seller, got mine last week'],
  ['lyka', 'hi ate! from Davao'],
  ['kuya.jun', 'pa-mine po next item'],
  ['mae', 'how much SF to Cebu?'],
  ['bea', 'shoutout po'],
  ['nina', 'wow ang mura!'],
  ['joel', 'locked pay = no bogus buyers'],
  ['grace', 'pa-reserve po?'],
  ['paolo', 'COD available?'],
  ['ate.rose', 'no more down payment, nice'],
  ['dan', 'is the hat still available?'],
  ['marie', 'salamat ate!'],
];

export function mountLive(root, app) {
  const items = () => catalog();
  let pinned = items()[0].id;
  let manualUntil = 0;
  let chatIdx = 0;
  let viewers = 1180 + Math.floor(Math.random() * 120);
  let btnSig = '';
  let artSig = '';

  root.innerHTML = `
    <div class="screen live-screen">
      <div class="cam" role="img"><img class="cam-img on" alt=""><img class="cam-img" alt=""></div>
      <div class="scrim-top"></div><div class="scrim-bot"></div>
      <div class="lv-top">
        <span class="av av-seller" aria-hidden="true">${esc(initials(SELLER.short))}</span>
        <div class="lv-who"><b>${esc(SELLER.name)}</b><span>${esc(SELLER.place)}</span></div>
        <span class="lv-live viewers"><i></i>LIVE · <b>1.2k</b></span>
      </div>
      <span class="lv-sim">${icon('info')}Simulated stream</span>
      <ol class="comments" aria-label="Live comments"></ol>
      <div class="strip" role="list" aria-label="Items on this live"></div>
      <div class="pinned">
        <div class="pin-art"></div>
        <div class="pin-info"><b class="pin-title"></b><span class="pin-sub"></span></div>
        <span class="pin-price"></span>
        <button class="mine-btn" type="button" data-act="claim"><span>Mine</span></button>
      </div>
    </div>`;

  const scr = $('.live-screen', root);
  const commentsEl = $('.comments', scr);
  const mineBtn = $('.mine-btn', scr);
  const cam = $('.cam', scr);

  function orderForItem(id) {
    return app.store.list().filter((o) => o.itemId === id).pop() || null;
  }

  // The camera frame follows the pinned item; a changed item cross-fades.
  function setCamera(it, animate) {
    const url = frameURL(it.id, it.title);
    cam.setAttribute('aria-label', `Simulated live stream: ${SELLER.short} holds up the ${short(it.title).toLowerCase()}`);
    const [a, b] = cam.querySelectorAll('img');
    const on = a.classList.contains('on') ? a : b;
    const off = on === a ? b : a;
    if (on.dataset.src === url) return;
    if (!animate || reducedMotion() || !on.dataset.src) {
      on.src = url;
      on.dataset.src = url;
      return;
    }
    off.src = url;
    off.dataset.src = url;
    const swap = () => { off.classList.add('on'); on.classList.remove('on'); };
    (off.decode ? off.decode() : Promise.resolve()).then(swap, swap);
  }

  function renderStrip() {
    $('.strip', scr).innerHTML = items().map((it) => {
      const o = orderForItem(it.id);
      const st = o ? o.state : '';
      const sold = st === 'locked' || st === 'shipped' || st === 'delivered' || st === 'claimed';
      return `<button type="button" role="listitem" class="thumb${it.id === pinned ? ' on' : ''}${sold ? ' sold' : ''}" data-item="${esc(it.id)}" aria-label="${esc(it.title)} ${php(it.pricePhp)}${sold ? ', claimed' : ''}" aria-pressed="${it.id === pinned}">
        ${itemArt(it.id, it.title)}${sold ? `<span class="thumb-lock">${icon('lock')}</span>` : ''}</button>`;
    }).join('');
  }

  function buttonHTML(it, o) {
    const st = o ? o.state : null;
    const who = esc(o && o.buyer ? o.buyer : BUYER.handle);
    if (!st || st === 'refused' || st === 'expired') return '<span>Mine</span>';
    if (st === 'claimed') return `<i class="spin"></i><span>Locking ${php(it.pricePhp)}…</span>`;
    if (st === 'delivered') return `${icon('checkCircle')}<span>Sold to <b>@${who}</b></span><b class="amt">Paid at delivery</b>`;
    return `${icon('lock', 'lockanim')}<span>Claimed by <b>@${who}</b></span><b class="amt">${php(it.pricePhp)} locked</b>`;
  }

  function renderPinned(animate = false) {
    const it = itemById(pinned) || items()[0];
    const o = orderForItem(it.id);
    if (artSig !== it.id) {
      artSig = it.id;
      $('.pin-art', scr).innerHTML = itemArt(it.id, it.title);
      $('.pin-title', scr).textContent = short(it.title);
      $('.pin-sub', scr).textContent = it.note || '';
      $('.pin-price', scr).textContent = php(it.pricePhp);
    }
    const st = o ? o.state : null;
    mineBtn.dataset.item = it.id;
    mineBtn.classList.toggle('is-locked', st === 'locked' || st === 'shipped');
    mineBtn.classList.toggle('is-busy', st === 'claimed');
    mineBtn.classList.toggle('is-sold', st === 'delivered');
    mineBtn.disabled = !!st && st !== 'refused' && st !== 'expired';
    const html = buttonHTML(it, o);
    const sig = `${it.id}|${html}`;
    if (sig !== btnSig) {
      const changed = btnSig.startsWith(`${it.id}|`);
      btnSig = sig;
      mineBtn.innerHTML = html;
      mineBtn.classList.toggle('fresh', changed && animate);
    }
    setCamera(it, animate);
  }

  function pin(id, animate = true) {
    if (!itemById(id)) return;
    pinned = id;
    renderPinned(animate);
    renderStrip();
  }

  function trim() {
    while (commentsEl.children.length > 5) commentsEl.firstElementChild.remove();
  }

  function addComment(user, text, cls = '') {
    const li = el(`<li class="c ${cls}"><b>${esc(user)}</b> <span>${esc(text)}</span></li>`);
    commentsEl.append(li);
    trim();
    return li;
  }

  function addSys(ic, title, sub, tone) {
    const li = el(`<li class="c sys ${tone}">${icon(ic)}<span><b>${esc(title)}</b>${esc(sub)}</span></li>`);
    commentsEl.append(li);
    trim();
    return li;
  }

  // Ambient life: comments, viewers, item rotation.
  const timers = [
    setInterval(() => { if (document.hidden) return; const [u, t] = CHAT[chatIdx++ % CHAT.length]; addComment(u, t); }, 2400),
    setInterval(() => {
      viewers += Math.round(Math.random() * 24 - 9);
      const v = $('.viewers b', scr);
      if (v) v.textContent = `${(viewers / 1000).toFixed(1)}k`;
    }, 2600),
    setInterval(() => {
      if (Date.now() < manualUntil || app.cueItem) return;
      const free = items().filter((i) => !orderForItem(i.id) || ['refused', 'expired'].includes(orderForItem(i.id).state));
      if (!free.length) return;
      const cur = free.findIndex((i) => i.id === pinned);
      pin(free[(cur + 1) % free.length].id);
    }, 9000),
  ];
  for (let i = 0; i < 4; i++) { const [u, t] = CHAT[chatIdx++]; addComment(u, t); }

  scr.addEventListener('click', (e) => {
    const th = e.target.closest('.thumb');
    if (th) { manualUntil = Date.now() + 20000; pin(th.dataset.item); return; }
    const mb = e.target.closest('.mine-btn');
    if (mb && !mb.disabled) app.act.claim(mb.dataset.item);
  });

  renderPinned();
  renderStrip();

  return {
    role: 'live',
    root: scr,
    update(info) {
      const { ev, order } = info;
      const who = (o) => `@${o.buyer || BUYER.handle}`;
      if (order && ev.type === 'order.claimed' && !info.same) {
        if (order.itemId && order.itemId !== pinned) pin(order.itemId, !info.instant);
        if (!info.instant) {
          const li = addComment(order.buyer || BUYER.handle, 'Mine po', 'mine');
          li.dataset.order = order.id;
          li.insertAdjacentHTML('beforeend', `<em class="c-tag">${php(order.pricePhp)}</em>`);
        }
      }
      if (order && ev.type === 'order.locked' && !info.same && !info.instant) {
        addSys('lock', `${php(order.pricePhp)} locked for ${who(order)}`, 'Seller gets it at delivery', 'locked');
      }
      if (order && ev.type === 'order.delivered' && !info.instant && !info.same) addSys('checkCircle', `Delivered to ${who(order)}`, `${SELLER.short} received ${php(order.pricePhp)}`, 'paid');
      if (order && ev.type === 'order.refused' && !info.instant && !info.same) addSys('undo', `${who(order)} refused at the door`, `Hold cancelled, ${php(order.pricePhp)} never taken · back in stock`, 'back');
      renderPinned(!info.instant);
      renderStrip();
    },
    reset() {
      pinned = items()[0].id;
      renderPinned();
      renderStrip();
    },
    refreshCatalog() { if (!itemById(pinned)) pinned = items()[0].id; artSig = ''; renderPinned(); renderStrip(); },
    pin,
    /** Element for the current cue, if this phone is where the action happens. */
    cueTarget(c) {
      if (c.action !== 'claim') return null;
      if (c.itemId && pinned !== c.itemId) pin(c.itemId);
      return mineBtn.disabled ? null : mineBtn;
    },
    mineAnchor(orderId) {
      return $(`.c.mine[data-order="${CSS.escape(orderId)}"]`, scr) || mineBtn;
    },
    destroy() { timers.forEach(clearInterval); },
  };
}
