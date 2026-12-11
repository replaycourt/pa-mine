// Slim event ticker with real payment hashes, invoices and channel outpoints, plus a full event log
// drawer (on phones it opens from the top bar, because the ticker is hidden there).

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
// Fiber invoices (fibt... on testnet) are long: show the head and tail, copy the whole string.
const invSpan = (inv, label = 'invoice') => (inv ? `<button type="button" class="hash inv" data-copy="${esc(inv)}" title="${esc(label)}: ${esc(short(inv, 24, 8))} (click to copy the full invoice)">${esc(short(inv, 12, 6))}${icon('copy')}</button>` : '');

// payment.update: name what changed. The first update of a leg is the payment leaving (invoice
// Open); the second is the receiving node holding it (invoice Received), which is the lock itself.
function payment(d) {
  const rider = (d.leg || (d.kind === 'riderFee' ? 'rider' : d.role)) === 'rider';
  const inv = rider ? d.riderInvoiceStatus : d.sellerInvoiceStatus;
  const pay = (rider ? d.riderFeeStatus : d.payerStatus) || d.status || '';
  const leg = rider ? 'rider fee' : 'buyer → seller';
  const invName = rider ? 'rider invoice' : 'seller invoice';
  if (inv === 'Received') return { lab: 'Held', cls: 'c-lock', text: `${leg} · ${invName} <b>Received</b> · ${rider ? 'fee' : 'payment'} held (locked)` };
  if (inv === 'Paid') return { lab: 'Payment', cls: 'c-paid', text: `${leg} · ${invName} <b>Paid</b> · payment <b>${esc(pay)}</b>` };
  if (inv === 'Cancelled') {
    return pay === 'Failed'
      ? { lab: 'Payment', cls: 'c-back', text: `${leg} · payment <b>Failed</b> (invoice cancelled) · nothing taken` }
      : { lab: 'Payment', cls: 'c-pay', text: `${leg} · ${invName} <b>Cancelled</b> · payment still ${esc(pay)}` };
  }
  return { lab: 'Payment', cls: 'c-pay', text: `${leg} · payment <b>${esc(pay)}</b>${inv ? ` · ${invName} ${esc(inv)}` : ''}` };
}

function labelOf(ev) {
  if (ev.type === 'payment.update') { const p = payment(ev.data || {}); return [p.lab, p.cls]; }
  return LABEL[ev.type] || [ev.type, ''];
}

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
    case 'order.claimed': return `${ord} hold invoice${amt} ${invSpan(o.invoice, 'seller hold invoice')} · hash ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'order.locked': return `${ord} seller invoice ${esc(f.sellerInvoiceStatus || 'Received')} · buyer payment ${esc(f.payerStatus || 'Inflight')} ${hashSpan(o.paymentHash, 'payment_hash')} ${extra}`;
    case 'order.shipped': return `${ord} rider ${esc(o.rider || '')} · still locked${f.riderInvoice ? ` · rider hold invoice ${invSpan(f.riderInvoice, 'rider hold invoice')}` : ''} ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'order.delivered': return `${ord} settle_invoice · preimage ${hashSpan(d.preimage || o.preimage, 'preimage')} ${f.riderFeePaymentHash ? `· fee ${hashSpan(f.riderFeePaymentHash, 'rider fee payment_hash')}` : ''}`;
    case 'order.refused': return `${ord} cancel_invoice · hold cancelled, nothing taken ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'order.expired': return `${ord} hold expired · cancelled, nothing taken ${hashSpan(o.paymentHash, 'payment_hash')}`;
    case 'payment.update': {
      const oid = d.orderId || ev.orderId;
      return `${oid ? `<b>#${esc(shortId(oid))}</b> ` : ''}${payment(d).text} ${hashSpan(d.paymentHash || d.payment_hash, 'payment_hash')}`;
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
      <div class="dr-chan"></div>
      <div class="dr-body"></div></aside>`);
  document.body.append(drawer);

  // capacityCkb is the channel's funding cell on CKB: the opener's funding plus the 100 CKB that
  // the accepting node adds.
  function channelsHTML(withCap) {
    const chs = app.store.state.channels || [];
    if (!chs.length) return `<span class="tk-k">${icon('link')}Channels</span><span class="muted">none yet</span>`;
    return `<span class="tk-k">${icon('link')}Channels</span>${chs.map((c) => {
      const tx = c.txHash || txFromOutpoint(c.outpoint);
      const idx = c.index != null ? c.index : outpointIndex(c.outpoint);
      const cap = c.capacityCkb != null ? `${ckb(c.capacityCkb)} funding cell` : 'channel';
      return `<span class="ch" title="${esc(`${c.from} → ${c.to} · ${cap}${c.public === false ? ' · private' : ''}`)}">${esc(ROLE(c.from))} → ${esc(ROLE(c.to))}${withCap && c.capacityCkb != null ? ` · ${esc(ckb(c.capacityCkb))}` : ''} ${txLink(tx, `${short(tx || c.outpoint, 6, 4)}${idx != null ? `:${idx}` : ''}`)}</span>`;
    }).join('')}`;
  }
  function renderChannels() {
    chan.innerHTML = channelsHTML(false);
    $('.dr-chan', drawer).innerHTML = channelsHTML(true);
  }

  function add(ev, instant) {
    const [lab, cls] = labelOf(ev);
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
      const [lab, cls] = labelOf(ev);
      return `<details class="lg ${cls}"><summary><time>${hhmmss(ev.at)}</time><span class="tk-t">${esc(lab)}</span><span class="tk-d">${detail(ev, app.store.state)}</span></summary>
        <pre>${esc(JSON.stringify(ev, null, 2))}</pre></details>`;
    }).join('') || '<p class="muted">No events yet.</p>';
  }

  // Every button that opens the log (the ticker's, and the top bar's on phones) mirrors the drawer
  // state in aria-expanded.
  const btns = () => document.querySelectorAll('.tk-log, [data-log]');
  function setOpen(open) {
    drawer.hidden = !open;
    btns().forEach((b) => b.setAttribute('aria-expanded', String(open)));
    if (open) renderLog();
  }
  const toggle = () => setOpen(drawer.hidden);
  $('.tk-log', root).addEventListener('click', toggle);
  $('.x', drawer).addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) setOpen(false); });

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
    toggle,
    open() { setOpen(true); },
    meta() { renderChannels(); },
    reset() { feed.innerHTML = ''; renderChannels(); if (!drawer.hidden) renderLog(); },
  };
}
