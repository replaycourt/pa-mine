// First-visit explainer: three steps, then "watch" (autopilot) or "let me tap" (hands-on).

import { logoSVG, icon, itemArt } from './art.js';
import { qrSVG } from '../core/qr.js';
import { el, $ } from '../core/util.js';

const SEEN = 'pamine.introSeen.v1';

export function introSeen() {
  try { return localStorage.getItem(SEEN) === '1'; } catch { return false; }
}

export function showIntro({ onWatch, onTap, onLive, live = false, publicHub = false } = {}) {
  const prevFocus = document.activeElement;
  const node = el(`<div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
    <div class="intro-card">
      <div class="intro-top">${logoSVG(40)}<div>
        <h1 id="intro-title">Claim on live. <span>Pay at the door.</span></h1>
        <p>Live sellers lose stock to "joy miners", buyers fear down-payment scams, and riders get fake payment screenshots. Pa-Mine locks the money on the <b>Fiber Network</b> until the parcel is in the buyer's hands.</p>
      </div></div>
      <ol class="intro-steps">
        <li>
          <div class="ill" aria-hidden="true">
            <span class="ill-chat"><b>mika</b>Mine po</span>
            <span class="ill-chip gold">${icon('lock')}₱890 locked</span>
          </div>
          <b><i>1</i>Tap “Mine” on the live</b>
          <p>Your phone makes a secret and locks the price in a hold invoice. <em>Locked, not paid</em>: no down payment, no bogus buyers.</p>
        </li>
        <li>
          <div class="ill" aria-hidden="true">
            <span class="ill-card">${itemArt('denim-jacket')}<span><b>Denim jacket</b><small>To Mika · with rider</small></span></span>
            <span class="ill-chip gold">${icon('lock')}Still locked</span>
          </div>
          <b><i>2</i>The money rides with the parcel</b>
          <p>The seller books a rider. Everyone can see the money is there, nobody can take it yet.</p>
        </li>
        <li>
          <div class="ill" aria-hidden="true">
            <span class="ill-qr">${qrSVG('pamine:demo:' + 'a1'.repeat(32), { label: 'example code', fg: '#0F1F1D' })}</span>
            <span class="ill-chip green">${icon('checkCircle')}Code matches</span>
          </div>
          <b><i>3</i>Scan at the door</b>
          <p>The rider's phone checks your code offline. Match: the seller is paid in seconds. Refused: the hold is cancelled and nothing is taken.</p>
        </li>
      </ol>
      <div class="intro-cta">
        <button type="button" class="btn btn-primary btn-lg watch">${icon('play')}${live ? 'Open the studio' : 'Watch it play'}</button>
        ${live ? '' : `<button type="button" class="btn btn-ghost btn-lg tap">${icon('hand')}Let me tap</button>`}
      </div>
      ${publicHub ? '<p class="intro-live">Or <button type="button" class="linkish go-live">try it live</button>: a public hub with three Fiber testnet nodes runs until judging ends.</p>' : ''}
      <p class="intro-foot">${live ? 'Live mode: your taps go to a Pa-Mine hub and real Fiber testnet nodes.' : 'Replays a recorded Fiber testnet run.'} Testnet CKB stands in for a peso stablecoin at a demo rate (1 CKB = ₱10, not the market price); the stream, map and personas are simulated.</p>
    </div>
  </div>`);
  document.body.append(node);
  document.body.classList.add('modal-open');
  const close = (fn) => {
    try { localStorage.setItem(SEEN, '1'); } catch { /* ignore */ }
    node.classList.add('leaving');
    document.body.classList.remove('modal-open');
    setTimeout(() => node.remove(), 220);
    if (prevFocus && prevFocus.focus) prevFocus.focus();
    if (fn) fn();
  };
  $('.watch', node).addEventListener('click', () => close(onWatch));
  $('.tap', node)?.addEventListener('click', () => close(onTap));
  $('.go-live', node)?.addEventListener('click', () => close(onLive));
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(onWatch);
    if (e.key === 'Tab') {
      const f = Array.from(node.querySelectorAll('button'));
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  node.addEventListener('click', (e) => { if (e.target === node) close(onWatch); });
  setTimeout(() => $('.watch', node).focus(), 30);
}
