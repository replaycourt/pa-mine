// Slim event ticker with real payment hashes and channel outpoints, plus a full event log drawer.

import { icon } from './art.js';
import { esc, short, shortId, hhmmss, ckb, txFromOutpoint, outpointIndex, txUrl, copyText, toast, $, el } from '../core/util.js';

const LABEL = {
  'order.claimed': ['Claimed', 'c-claim'],
  'order.locked': ['Locked', 'c-lock'],
  'order.shipped': ['Shipped', 'c-ship'],
  'order.delivered': ['Delivered', 'c-paid'],
  'order.refused': ['Refused', 'c-back'],
  'order.expired': ['Expired', 'c-back'],
  'payment.update': ['Payment', 'c-pay'],
  'node.balance': ['Balance', 'c-bal'],
};
const ROLE = (r) => String(r || '').replace(/^\w/, (c) => c.toUpperCase());

const hashSpan = (h, label = '') => (h ? `<button type="button" class="hash" data-copy="${esc(h)}" title="${esc(label ? `${label}: ` : '')}${esc(h)} (click to copy)">${esc(short(h, 8, 6))}</button>` : '');

function txLink(h, text) {
  const tx = txFromOutpoint(h);
  return tx ? `<a class="hash ext" href="${txUrl(tx)}" target="_blank" rel="noopener" title="Open ${esc(tx)} in the CKB testnet explorer">${esc(text || short(tx, 8, 6))}${icon('ext')}</a>` : '';
}

function detail(ev, state) {
  const d = ev.data || {};
  const o = d.order || d;
  const id = ev.orderId || o.id;
  const ord = id ? `<b>#${esc(shortId(id))}</b>` : '';
  const amt = o.amountCkb != null ? ` · ${esc(ckb(o.amountCkb))}` : '';
  const f = o.fiber || {};
  const extra = (f.channelOutpoints || []).slice(0, 1).map((op) => txLink(op, 'channel')).join('');
  switch (ev.type) {
    case 'order.claimed': return `${ord} hold invoice${amt} · hash ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'order.locked': return `${ord} payer ${esc(f.payerStatus || 'Inflight')} · invoice ${esc(f.sellerInvoiceStatus || 'Received')} ${hashSpan(o.paymentHash, 'payment_hash')} ${extra}`;
    case 'order.shipped': return `${ord} rider ${esc(o.rider || '')} · still locked ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'order.delivered': return `${ord} settle_invoice · preimage ${hashSpan(d.preimage || o.preimage, 'preimage')} ${f.riderFeePaymentHash ? `· fee ${hashSpan(f.riderFeePaymentHash, 'rider fee payment_hash')}` : ''}`;
    case 'order.refused': return `${ord} cancel_invoice · refund ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'order.expired': return `${ord} hold expired · refund ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'payment.update': {
      const leg = d.leg || (d.kind === 'riderFee' ? 'rider' : d.role) || '';
      const oid = d.orderId || ev.orderId;
      return `${oid ? `<b>#${esc(shortId(oid))}</b> ` : ''}${esc(leg)} leg ${hashSpan(d.paymentHash || d.payment_hash, 'payment_hash')} → <b>${esc(d.status || d.payerStatus || d.sellerInvoiceStatus || '')}</b>`;
    }
    case 'node.balance': {
      const parts = (d.role ? [[d.role, d]] : Object.entries(d).filter(([, v]) => v && typeof v === 'object'))
        .map(([r, v]) => `${esc(r)} ${v.channelCkb != null ? esc(ckb(v.channelCkb)) : ''}`);
      return parts.join(' · ');
    }
    default: return esc(JSON.stringify(d).slice(0, 80));
  }
}

export function mountTicker(root, app) {
  root.innerHTML = `
    <div class="tk-chan" aria-label="Fiber channels"></div>
    <span class="tk-sep" aria-hidden="true"></span>
    <div class="tk-feed" aria-label="Fiber events" role="log"></div>
    <button type="button" class="tk-log" aria-expanded="false">${icon('list')}<span>Event log</span></button>`;
  const feed = $('.tk-feed', root);
  const chan = $('.tk-chan', root);
  const drawer = el(`<aside class="drawer" hidden aria-label="Event log">
      <div class="dr-head"><span class="dr-ic">${icon('list')}</span><b>Fiber event log</b><span class="dr-sub"></span><button type="button" class="x" aria-label="Close">${icon('x')}</button></div>
      <div class="dr-body"></div></aside>`);
  document.body.append(drawer);

  function renderChannels() {
    const chs = app.store.state.channels || [];
    if (!chs.length) { chan.innerHTML = `<span class="tk-k">${icon('link')}Channels</span><span class="muted">none yet</span>`; return; }
    chan.innerHTML = `<span class="tk-k">${icon('link')}Channels</span>${chs.map((c) => {
      const tx = c.txHash || txFromOutpoint(c.outpoint);
      const idx = c.index != null ? c.index : outpointIndex(c.outpoint);
      const cap = c.capacityCkb != null ? `${ckb(c.capacityCkb)} channel` : 'channel';
      return `<span class="ch" title="${esc(`${c.from} → ${c.to} · ${cap}${c.public === false ? ' · private' : ''}`)}">${esc(ROLE(c.from))} → ${esc(ROLE(c.to))} ${txLink(tx, `${short(tx || c.outpoint, 6, 4)}${idx != null ? `:${idx}` : ''}`)}</span>`;
    }).join('')}`;
  }

  function add(ev, instant) {
    const [lab, cls] = LABEL[ev.type] || [ev.type, ''];
    const chip = el(`<div class="tk-ev ${cls}"><time>${hhmmss(ev.at)}</time><span class="tk-t">${esc(lab)}</span><span class="tk-d">${detail(ev, app.store.state)}</span></div>`);
    feed.prepend(chip);
    if (!instant) chip.classList.add('enter');
    while (feed.children.length > 30) feed.lastElementChild.remove();
    if (!drawer.hidden) renderLog();
  }

  function renderLog() {
    const log = app.store.state.log;
    $('.dr-sub', drawer).textContent = `${log.length} events · ${app.modeLabel()}`;
    $('.dr-body', drawer).innerHTML = log.slice().reverse().map((ev) => {
      const [lab, cls] = LABEL[ev.type] || [ev.type, ''];
      return `<details class="lg ${cls}"><summary><time>${hhmmss(ev.at)}</time><span class="tk-t">${esc(lab)}</span><span class="tk-d">${detail(ev, app.store.state)}</span></summary>
        <pre>${esc(JSON.stringify(ev, null, 2))}</pre></details>`;
    }).join('') || '<p class="muted">No events yet.</p>';
  }

  const btn = $('.tk-log', root);
  btn.addEventListener('click', () => {
    drawer.hidden = !drawer.hidden;
    btn.setAttribute('aria-expanded', String(!drawer.hidden));
    if (!drawer.hidden) renderLog();
  });
  $('.x', drawer).addEventListener('click', () => { drawer.hidden = true; btn.setAttribute('aria-expanded', 'false'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) { drawer.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });

  const onCopy = (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    copyText(b.dataset.copy).then((ok) => toast(ok ? 'Copied to clipboard' : b.dataset.copy));
  };
  root.addEventListener('click', onCopy);
  drawer.addEventListener('click', onCopy);

  renderChannels();
  return {
    add,
    meta() { renderChannels(); },
    reset() { feed.innerHTML = ''; renderChannels(); if (!drawer.hidden) renderLog(); },
  };
}
