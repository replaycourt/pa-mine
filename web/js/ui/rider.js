// Rider phone: parcels with the locked amount, mock map ride, QR scan (camera or simulated),
// offline sha256(preimage) == payment_hash check with WebCrypto, hand-over or refusal.

import { itemArt, icon, initials, bottomNav, shortTitle } from './art.js';
import { RIDER, SELLER, buyerInfo } from '../catalog.js';
import { sha256Hex, parseDeliveryCode, deliveryCode, newPreimage, strip0x, hasWebCrypto } from '../core/crypto.js';
import { php, esc, short, shortId, hhmmss, $, reducedMotion, toast } from '../core/util.js';
import { tweenMoney, flash } from './motion.js';

// Browser timers round to about 0.1 ms, so a faster hash shows as "< 0.1 ms" instead of "0.00 ms".
const fmtMs = (ms) => (ms < 0.1 ? '< 0.1 ms' : `${ms.toFixed(2)} ms`);

const TRIP_MS = 4800;
const RECEIPT_MS = 3200;

const MAP = `<svg class="map-svg" viewBox="0 0 280 132" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="280" height="132" fill="#E8EFEC"/>
  <g fill="#D7E2DE">
    <rect x="6" y="6" width="56" height="36" rx="5"/><rect x="74" y="6" width="62" height="36" rx="5"/><rect x="148" y="6" width="50" height="36" rx="5"/><rect x="210" y="6" width="64" height="36" rx="5"/>
    <rect x="6" y="54" width="56" height="34" rx="5"/><rect x="74" y="54" width="62" height="34" rx="5"/><rect x="148" y="54" width="50" height="34" rx="5"/><rect x="210" y="54" width="64" height="34" rx="5"/>
    <rect x="6" y="100" width="56" height="30" rx="5"/><rect x="74" y="100" width="62" height="30" rx="5"/><rect x="148" y="100" width="50" height="30" rx="5"/><rect x="210" y="100" width="64" height="30" rx="5"/>
  </g>
  <rect x="84" y="62" width="40" height="18" rx="4" fill="#CFE3D6"/>
  <path class="route-bg" d="M30 30 C 40 48, 60 48, 68 48 L142 48 C 150 48, 142 60, 142 70 L142 90 C 142 96, 160 96, 204 92 C 214 90, 230 82, 244 70" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path class="route" d="M30 30 C 40 48, 60 48, 68 48 L142 48 C 150 48, 142 60, 142 70 L142 90 C 142 96, 160 96, 204 92 C 214 90, 230 82, 244 70" stroke="#0B5E57" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-dasharray="1 5"/>
  <g transform="translate(30 30)"><circle r="6" fill="#0B5E57"/><circle r="2.4" fill="#fff"/></g>
  <g transform="translate(244 70)"><circle r="7.5" fill="#fff" stroke="#0B5E57" stroke-width="2"/><path d="M-3.2 1v3h6.4v-3M-4.4 1.4 0-2.2l4.4 3.6" stroke="#0B5E57" stroke-width="1.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/></g>
  <text x="30" y="17" font-size="7.5" font-weight="600" fill="#2F4A45" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif">${SELLER.short}</text>
  <text class="map-to" x="244" y="56" font-size="7.5" font-weight="600" fill="#2F4A45" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif">Buyer</text>
</svg>`;

const dateOf = (at) => {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toUTCString().slice(5, 16)}, ${hhmmss(at)}`;
};

export function mountRider(root, app) {
  root.innerHTML = `
    <div class="screen app rider-app">
      <div class="app-top">
        <header class="w-head short">
          <div class="wh-row"><span class="av" aria-hidden="true">${esc(initials(RIDER.name))}</span>
            <div class="who"><b>${esc(RIDER.name)}</b><span>Rider · Pa-Mine deliveries</span></div>
            <span class="online"><i></i>Online</span></div>
          <div class="wh-earn" title="Delivery fees received"><span>Earned today</span><b data-anchor="rider-earn">₱0</b><em class="r-n">0 deliveries</em></div>
        </header>
        <section class="map" aria-label="Delivery map (mock)">
          ${MAP}
          <div class="map-rider"><span class="map-dot">${icon('scooter')}</span><span class="map-coin" title="Payment locked">${icon('lock')}</span></div>
          <span class="map-tag">Map: mock</span>
          <span class="map-eta"></span>
        </section>
      </div>
      <div class="app-body">
        <div class="r-offline">${icon('offline')}<span>Hand-over check works offline. Your parcel list holds each payment hash.</span></div>
        <div class="w-sec"><b>Parcels</b><span class="muted r-count">0</span></div>
        <section class="r-parcels"></section>
      </div>
      ${bottomNav()}
      <div class="sheet" hidden></div>
    </div>`;
  const scr = $('.rider-app', root);
  const listEl = $('.r-parcels', scr);
  const sheet = $('.sheet', scr);
  const mapRider = $('.map-rider', scr);
  const route = $('.route', scr);
  const trips = new Map(); // orderId -> {start, dur}
  const sigs = new Map();
  const checks = new Map(); // orderId -> {ms, engine} of the last matching offline check
  let scan = null; // {orderId, phase:'scan'|'verifying'|'done'|'paid', result, stream}
  let raf = 0;
  let receiptTimer = 0;

  const parcels = () => app.store.list().filter((o) => o.rider || ['shipped', 'delivered', 'refused'].includes(o.state)).filter((o) => o.state !== 'claimed' && o.state !== 'locked');
  const arrived = (id) => { const t = trips.get(id); return !t || performance.now() - t.start >= t.dur; };

  function placeRider(frac) {
    const svg = $('.map-svg', scr);
    if (!svg || !route.getTotalLength) return;
    const L = route.getTotalLength();
    // A zero-length trip (reduced motion) gives NaN; treat anything non-finite as arrived.
    const f = Number.isFinite(frac) ? Math.max(0, Math.min(1, frac)) : 1;
    const p = route.getPointAtLength(L * f);
    const box = svg.getBoundingClientRect();
    const mapBox = $('.map', scr).getBoundingClientRect();
    if (!box.width) return;
    // The studio scales the phones: work in unscaled CSS pixels.
    const k = svg.clientWidth ? box.width / svg.clientWidth : 1;
    const w = box.width / k;
    const h = box.height / k;
    // viewBox 280x132 with "slice": scale by the larger ratio, centred.
    const s = Math.max(w / 280, h / 132);
    const ox = (w - 280 * s) / 2 + (box.left - mapBox.left) / k;
    const oy = (h - 132 * s) / 2 + (box.top - mapBox.top) / k;
    mapRider.style.transform = `translate(${ox + p.x * s}px, ${oy + p.y * s}px)`;
  }

  function activeTrip() {
    const ship = parcels().filter((o) => o.state === 'shipped').pop();
    return ship ? { o: ship, t: trips.get(ship.id) } : null;
  }

  function tick() {
    cancelAnimationFrame(raf);
    const a = activeTrip();
    const eta = $('.map-eta', scr);
    if (!a) {
      const last = parcels().pop();
      placeRider(last && last.state === 'delivered' ? 1 : 0);
      mapRider.classList.toggle('has-coin', false);
      eta.textContent = last && last.state === 'refused' ? 'Returning to seller' : '';
      return;
    }
    mapRider.classList.toggle('has-coin', true);
    $('.map-to', scr).textContent = buyerInfo(a.o.buyer).name;
    const t = a.t;
    const frac = t && t.dur > 0 ? Math.min(1, (performance.now() - t.start) / t.dur) : 1;
    placeRider(frac);
    eta.textContent = frac >= 1 ? 'Arrived at the door' : `Arriving · ${Math.ceil(((1 - frac) * (t ? t.dur : 0)) / 1000)} s (mock)`;
    if (frac < 1) raf = requestAnimationFrame(tick);
    else renderList();
  }

  function row(o, sub, right) {
    return `<div class="o-row">${itemArt(o.itemId, o.title)}<div class="o-main"><b>${esc(shortTitle(o.title))}</b><span>${sub}</span></div>${right}</div>`;
  }

  function card(o) {
    const fee = php(app.store.state.riderFeePhp);
    if (o.state === 'delivered') {
      return `<article class="card p-card done" data-order="${esc(o.id)}">${row(o, `Delivered to ${esc(buyerInfo(o.buyer).name)}`, `<span class="chip paid" data-fee="${esc(o.id)}">+${fee} fee</span>`)}</article>`;
    }
    if (o.state === 'refused' || o.state === 'expired') {
      return `<article class="card p-card back" data-order="${esc(o.id)}">${row(o, `Refused · back to ${esc(SELLER.short)}`, `<span class="chip neutral">${icon('undo')}Return</span>`)}</article>`;
    }
    const here = arrived(o.id);
    const who = buyerInfo(o.buyer);
    const feeLine = o.fiber && o.fiber.riderFeeMode === 'hold'
      ? `Your ${fee} fee is locked by the same secret · no cash`
      : `You get ${fee} on hand-over · collect no cash`;
    return `<article class="card p-card live" data-order="${esc(o.id)}">
      ${row(o, `to ${esc(who.name)} · ${esc(who.place)}`, `<span class="p-id">#${esc(shortId(o.id))}</span>`)}
      <div class="p-lock"><span class="p-lock-ic" data-coin="rider-${esc(o.id)}">${icon('lock')}</span><div><b>${php(o.pricePhp)} locked for this parcel</b><small>${feeLine}</small></div></div>
      <div class="p-hash" title="${esc(o.paymentHash || '')}">payment_hash <code>${esc(short(o.paymentHash, 10, 8))}</code></div>
      <div class="p-actions">
        <button type="button" class="btn btn-primary" data-act="scan" data-order="${esc(o.id)}" ${here ? '' : 'disabled'}>${icon('scan')}${here ? "Scan buyer's code" : 'On the way…'}</button>
        <button type="button" class="btn btn-ghost" data-act="refuse" data-order="${esc(o.id)}" ${here ? '' : 'disabled'}>Refused</button>
      </div>
    </article>`;
  }

  function renderList(animate = false) {
    const ps = parcels().slice().reverse();
    $('.r-count', scr).textContent = String(ps.length);
    const n = ps.filter((o) => o.state === 'delivered').length;
    const earn = $('[data-anchor="rider-earn"]', scr);
    if (animate && earn._amount != null && app.store.riderFeesPhp() !== earn._amount) flash(earn.closest('.wh-earn'), 'light');
    tweenMoney(earn, app.store.riderFeesPhp(), { animate });
    $('.r-n', scr).textContent = `${n} deliver${n === 1 ? 'y' : 'ies'}`;
    if (!ps.length) {
      listEl.innerHTML = `<div class="empty">${icon('box')}<b>No parcels yet</b><span>When a seller books you, the parcel appears here with the buyer's money already locked.</span></div>`;
      sigs.clear();
      return;
    }
    $('.empty', listEl)?.remove();
    ps.forEach((o, i) => {
      const sig = `${o.state}|${arrived(o.id)}`;
      let node = $(`.p-card[data-order="${CSS.escape(o.id)}"]`, listEl);
      if (!node || sigs.get(o.id) !== sig) {
        const d = document.createElement('div');
        d.innerHTML = card(o);
        const c = d.firstElementChild;
        if (node) node.replaceWith(c); else { listEl.insertBefore(c, listEl.children[i] || null); if (animate) c.classList.add('enter'); }
        node = c;
        sigs.set(o.id, sig);
      }
      if (listEl.children[i] !== node) listEl.insertBefore(node, listEl.children[i] || null);
    });
  }

  // ---- scanner sheet ----
  function openScanner(orderId) {
    scan = { orderId, phase: 'scan', result: null };
    renderSheet();
    sheet.hidden = false;
    sheet.classList.remove('enter');
    void sheet.offsetWidth;
    sheet.classList.add('enter');
  }

  function closeScanner() {
    stopCamera();
    clearTimeout(receiptTimer);
    scan = null;
    sheet.hidden = true;
    sheet.innerHTML = '';
  }

  const hashChip = (h) => (h ? `<code title="${esc(h)}">${esc(short(`0x${strip0x(h)}`, 10, 10))}</code>` : '<code class="none">no hash</code>');

  function vRow(state, title, sub, code) {
    const ic = state === 'ok' ? icon('check') : state === 'bad' ? icon('x') : state === 'busy' ? '<i class="spin"></i>' : '';
    return `<div class="vr ${state}"><span class="vr-ic">${ic}</span><div><b>${title}</b><span>${sub}</span>${code || ''}</div></div>`;
  }

  function renderSheet() {
    if (!scan) return;
    const o = app.store.state.orders.get(scan.orderId);
    if (!o) return closeScanner();
    const r = scan.result;
    const who = buyerInfo(o.buyer);
    const fee = app.store.state.riderFeePhp;
    const sum = `<div class="m-sum"><div><span>${icon('lock')}Locked for the seller</span><b>${php(o.pricePhp)}</b></div><div><span>${icon('scooter')}Your delivery fee</span><b>${php(fee)}</b></div></div>`;
    let title = 'Scan at the door';
    let body = '';
    let actions = '';
    if (scan.phase === 'scan') {
      body = `<div class="viewfinder">
          <video playsinline muted></video>
          <div class="vf-art">${icon('qr')}<span>Point at the code on ${esc(who.name)}'s phone</span></div>
          <i class="vf-c tl"></i><i class="vf-c tr"></i><i class="vf-c bl"></i><i class="vf-c br"></i><i class="vf-line"></i>
        </div>
        <div class="scan-alt">
          <button type="button" class="linkbtn" data-act="fake">Try a fake code</button>
          <span aria-hidden="true">·</span>
          <button type="button" class="linkbtn" data-act="paste">Paste code</button>
        </div>
        ${sum}`;
      actions = `<button type="button" class="btn btn-primary" data-act="simulate">${icon('qr')}Simulate scan</button>
        <button type="button" class="btn btn-ghost" data-act="camera">${icon('camera')}Camera</button>`;
    } else if (scan.phase === 'paid') {
      title = 'Delivered';
      const c = checks.get(o.id);
      const t = (o.timeline || []).filter((x) => x.state === 'delivered').pop();
      const when = dateOf(t ? t.at : o.updatedAt);
      body = `<div class="rcpt">
          <span class="rc-ic">${icon('check')}</span>
          <b class="rc-t">Hand-over verified</b>
          <span class="rc-s">Delivery fee received</span>
          <b class="rc-amt">+<span class="rc-n">${php(0)}</span></b>
          <dl>
            <div><dt>Parcel</dt><dd>#${esc(shortId(o.id))} · to ${esc(who.name)}</dd></div>
            <div><dt>Released to seller</dt><dd>${php(o.pricePhp)}</dd></div>
            <div><dt>Secret check</dt><dd>Match · offline${c ? ` · ${fmtMs(c.ms)}` : ''}</dd></div>
            ${when ? `<div><dt>Date</dt><dd>${esc(when)} UTC</dd></div>` : ''}
            <div><dt>Ref. no.</dt><dd class="mono" title="${esc(o.paymentHash || '')}">${esc(short(o.paymentHash, 8, 6))}</dd></div>
          </dl>
        </div>`;
      actions = `<button type="button" class="btn btn-soft" data-act="close">${icon('list')}Next parcel</button>`;
    } else {
      const busy = scan.phase === 'verifying';
      const ok = !busy && r && r.match;
      const engine = esc(r && r.engine ? r.engine : hasWebCrypto ? 'WebCrypto' : 'JS');
      const readOk = !!(r && r.preimage && !/^0+$/.test(r.preimage));
      const head = busy
        ? `<div class="m-ok busy"><i class="spin"></i><div><b>Checking the code…</b><span>sha256 on this phone, no network.</span></div></div>`
        : ok
          ? `<div class="m-ok ok">${icon('checkCircle')}<div><b>Code matches</b><span>This is the buyer's real secret. Checked on this phone, no network.</span></div></div>`
          : `<div class="m-ok bad">${icon('xCircle')}<div><b>No match</b><span>${esc(r && r.reason ? r.reason : 'Fake or wrong code. Do not hand over.')}</span></div></div>`;
      const calc = busy ? vRow('busy', 'SHA-256 computed here', `${engine} · computing…`)
        : r && r.hash ? vRow(ok ? 'ok' : 'bad', 'SHA-256 computed here', `${engine} · ${fmtMs(r.ms)}`, hashChip(r.hash))
          : vRow('bad', 'SHA-256 computed here', 'Not a delivery code, nothing to hash');
      // Reading 32 bytes proves nothing by itself: only a matching hash shows that they are the
      // buyer's secret. So a code that does not match gets a neutral row, not a green tick.
      const read = !readOk ? vRow(busy ? 'busy' : 'bad', 'Secret read from the QR', 'No secret in this code')
        : ok ? vRow('ok', 'Secret read from the QR', '32 bytes from the buyer\'s phone', hashChip(r.preimage))
          : vRow('wait', 'Code read from the QR', '32 bytes read from the code', hashChip(r.preimage));
      body = `${head}
        <div class="card vlist">
          ${read}
          ${calc}
          ${vRow(busy ? 'wait' : ok ? 'ok' : 'wait', ok ? 'Same as your parcel list' : 'Your parcel list expects', `payment_hash for #${esc(shortId(o.id))}`, hashChip(o.paymentHash))}
        </div>
        ${sum}`;
      actions = `${ok ? `<button type="button" class="btn btn-primary" data-act="handover">${icon('hand')}Hand over · get paid</button>` : `<button type="button" class="btn btn-primary" data-act="rescan" ${busy ? 'disabled' : ''}>${icon('scan')}Scan again</button>`}
        <button type="button" class="btn btn-ghost" data-act="refuse" data-order="${esc(o.id)}">Buyer refused</button>`;
    }
    const mode = app.adapter.mode === 'live' ? 'Live' : 'Replay';
    sheet.innerHTML = `<div class="sheet-card" role="dialog" aria-label="Scan the buyer's delivery code" data-phase="${scan.phase}">
      <header class="sh-head">
        <div class="sh-bar"><button type="button" class="sh-back" data-act="close" aria-label="Close">${icon('back')}</button><b>${title}</b><span class="mode-pill sm" data-mode="${mode.toLowerCase()}"><i class="dot"></i>${mode}</span></div>
        <div class="sh-parcel">${itemArt(o.itemId, o.title)}<div><b>${esc(shortTitle(o.title))}</b><span>To ${esc(who.name)} · #${esc(shortId(o.id))}</span></div><b class="amt">${php(o.pricePhp)}</b></div>
      </header>
      <div class="sheet-body">${body}</div>
      <div class="sh-actions">${actions}</div>
    </div>`;
    if (scan.phase === 'paid') tweenMoney($('.rc-n', sheet), fee, { animate: true, duration: 700 });
  }

  function showReceipt() {
    if (!scan) return;
    scan.phase = 'paid';
    stopCamera();
    renderSheet();
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => { if (scan && scan.phase === 'paid') closeScanner(); }, RECEIPT_MS / Math.sqrt(app.speed()));
  }

  async function verify(code, { fake = false } = {}) {
    if (!scan) return;
    const o = app.store.state.orders.get(scan.orderId);
    const parsed = parseDeliveryCode(code);
    scan.phase = 'verifying';
    scan.result = parsed ? { preimage: parsed.preimage } : { preimage: '0'.repeat(64) };
    renderSheet();
    const wait = reducedMotion() ? 120 : 650 / Math.max(1, Math.sqrt(app.speed()));
    if (!parsed) {
      await new Promise((r) => setTimeout(r, wait));
      if (!scan) return;
      scan.phase = 'done';
      scan.result = { preimage: '0'.repeat(64), hash: '', match: false, reason: 'That is not a Pa-Mine delivery code.' };
      return renderSheet();
    }
    const { hex, engine, ms } = await sha256Hex(parsed.preimage);
    await new Promise((r) => setTimeout(r, wait));
    if (!scan) return;
    // The hash is the only thing that counts; it binds the code to this parcel's locked payment.
    const match = hex === strip0x(o.paymentHash);
    let reason = '';
    if (!match) {
      reason = fake ? 'Fake code: its hash is not the one locked for this parcel. Keep the parcel.'
        : parsed.orderId !== o.id ? `This code belongs to order #${shortId(parsed.orderId)}, not this parcel.`
          : 'Hash differs from the locked payment. Keep the parcel.';
    }
    if (match) checks.set(o.id, { ms, engine });
    scan.phase = 'done';
    scan.result = { preimage: parsed.preimage, hash: hex, engine, ms, match, reason };
    renderSheet();
    flash($('.m-ok', sheet), match ? 'green' : 'red');
  }

  async function simulate() {
    if (!scan) return;
    const secret = app.adapter.secretFor(scan.orderId);
    if (!secret) {
      toast("The secret is on the buyer's own phone. Scan it with the camera or paste the code.", 'warn');
      return;
    }
    await app.beamQR(scan.orderId, $('.viewfinder', sheet));
    verify(deliveryCode(scan.orderId, secret));
  }

  async function startCamera() {
    const vf = $('.viewfinder', sheet);
    const video = $('video', sheet);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast('No camera access here (needs https or localhost). Use Simulate scan.', 'warn');
      return;
    }
    if (!('BarcodeDetector' in window)) {
      toast("This browser can't read QR codes from the camera. Use Simulate scan or Paste code.", 'warn');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      scan.stream = stream;
      video.srcObject = stream;
      await video.play();
      vf.classList.add('cam');
      if (!('BarcodeDetector' in window)) return;
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      const loop = async () => {
        if (!scan || scan.phase !== 'scan' || !scan.stream) return;
        try {
          const codes = await det.detect(video);
          const hit = codes.find((c) => /^pamine:/.test(c.rawValue));
          if (hit) { stopCamera(); verify(hit.rawValue); return; }
        } catch { /* frame not ready */ }
        setTimeout(loop, 180);
      };
      loop();
    } catch (e) {
      toast(`Camera unavailable: ${e.message || e.name}. Use Simulate scan.`, 'warn');
    }
  }

  function stopCamera() {
    if (scan && scan.stream) { scan.stream.getTracks().forEach((t) => t.stop()); scan.stream = null; }
  }

  scr.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    const id = b.dataset.order || (scan && scan.orderId);
    if (act === 'scan') openScanner(b.dataset.order);
    else if (act === 'close') closeScanner();
    else if (act === 'simulate') simulate();
    else if (act === 'camera') startCamera();
    else if (act === 'fake') { const pre = newPreimage(); verify(deliveryCode(scan.orderId, pre), { fake: true }); }
    else if (act === 'paste') { const v = window.prompt('Paste the delivery code (pamine:<order>:<secret>)'); if (v) verify(v); }
    else if (act === 'rescan') { scan.phase = 'scan'; scan.result = null; renderSheet(); }
    else if (act === 'handover' && scan && scan.result && scan.result.match) {
      const html = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<i class="spin"></i>Settling on Fiber…';
      app.act.deliver(scan.orderId, scan.result.preimage).catch(() => { b.disabled = false; b.innerHTML = html; });
    } else if (act === 'refuse' && id) {
      const html = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<i class="spin"></i>Cancelling…';
      app.act.refuse(id).catch(() => { b.disabled = false; b.innerHTML = html; });
    }
  });

  function render(animate = false) {
    renderList(animate);
    tick();
    if (scan) {
      const o = app.store.state.orders.get(scan.orderId);
      // A settled hand-over shows its receipt for a moment; any other end closes the scanner.
      if (o && o.state === 'delivered' && scan.phase === 'done' && scan.result && scan.result.match && animate) showReceipt();
      else if (!o || (o.state !== 'shipped' && scan.phase !== 'paid')) closeScanner();
    }
  }

  render();
  window.addEventListener('resize', () => tick());
  return {
    role: 'rider',
    root: scr,
    update(info) {
      const { ev, order } = info;
      if (order && ev.type === 'order.shipped' && !info.same) {
        const dur = info.instant || reducedMotion() ? 0 : TRIP_MS / app.speed();
        trips.set(order.id, { start: performance.now(), dur });
      }
      render(!info.instant && !!ev && ev.type !== 'meta');
    },
    reset() { closeScanner(); trips.clear(); sigs.clear(); checks.clear(); listEl.innerHTML = ''; render(); },
    cueTarget(c) {
      // Let the receipt of the last hand-over stand until it closes by itself.
      if (scan && scan.phase === 'paid') return null;
      if (c.action === 'deliver') {
        if (!scan || scan.orderId !== c.orderId) {
          if (scan) closeScanner();
          const b = $(`[data-act="scan"][data-order="${CSS.escape(c.orderId || '')}"]`, listEl) || $('[data-act="scan"]', listEl);
          return b && !b.disabled ? b : null;
        }
        if (scan.phase === 'scan') return $('[data-act="simulate"]', sheet);
        if (scan.phase === 'done' && scan.result && scan.result.match) return $('[data-act="handover"]', sheet);
        if (scan.phase === 'done') return $('[data-act="rescan"]', sheet);
        return null;
      }
      if (c.action === 'refuse') {
        if (scan) return $('[data-act="refuse"]', sheet);
        const b = $(`[data-act="refuse"][data-order="${CSS.escape(c.orderId || '')}"]`, listEl);
        return b && !b.disabled ? b : null;
      }
      return null;
    },
    parcelCoin(orderId) { return $(`[data-coin="rider-${CSS.escape(orderId)}"]`, scr) || $('.map-coin', scr); },
    mapCoin() { return $('.map-coin', scr); },
    earnAnchor() { return $('[data-anchor="rider-earn"]', scr); },
    feeAnchor(orderId) { return $(`[data-fee="${CSS.escape(orderId)}"]`, scr); },
    scannerEl() { return $('.viewfinder', sheet) || $('.verify', sheet) || $('.vlist', sheet); },
    isOpen: () => !!scan,
  };
}
