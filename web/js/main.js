// Pa-Mine web app: wires an adapter (Replay or Live) to the store, the four phones,
// the ticker, the state-change motion and the "your turn" cues.

import { createStore } from './core/store.js';
import { ReplayAdapter } from './adapters/replay.js';
import { LiveAdapter } from './adapters/live.js';
import { mountLive } from './ui/live.js';
import { mountBuyer } from './ui/buyer.js';
import { mountSeller } from './ui/seller.js';
import { mountRider } from './ui/rider.js';
import { mountTicker } from './ui/ticker.js';
import { mountControls } from './ui/controls.js';
import { showIntro, introSeen } from './ui/explainer.js';
import { tapRipple, reveal } from './ui/motion.js';
import { icon, STATUS_ICONS } from './ui/art.js';
import { setCatalog, itemById, BUYER, RIDER, buyerInfo } from './catalog.js';
import { php, esc, $, $$, el, toast, sleep } from './core/util.js';

const ROLES = ['live', 'buyer', 'seller', 'rider'];
const CAPTIONS = {
  live: ['Live stream', 'Ate Joy sells on live', 'simulated'],
  buyer: ['Buyer', 'Holds the delivery secret', 'node1 · demo'],
  seller: ['Seller', 'Issues hold invoices', 'node2'],
  rider: ['Rider', 'Checks the code offline', 'node3'],
};
const TAB_ICON = { live: 'live', buyer: 'wallet', seller: 'store', rider: 'scooter' };

const params = new URLSearchParams(location.search);
let saved = {};
try { saved = JSON.parse(localStorage.getItem('pamine.settings') || '{}'); } catch { saved = {}; }
// The hub serves web/ itself on port 8790 or behind a quick tunnel (*.trycloudflare.com); then the page's own origin is the hub.
const sameOriginHub = location.port === '8790' || location.hostname.endsWith('.trycloudflare.com');
const isTunnel = (u) => { try { return new URL(u).hostname.endsWith('.trycloudflare.com'); } catch { return false; } };
// Elsewhere (GitHub Pages) data/live.json names the public testnet hub. A saved tunnel address is stale once the tunnel restarts.
const useHubFile = !params.get('hub') && !sameOriginHub && (!saved.hub || isTunnel(saved.hub));
const settings = {
  mode: params.get('mode') || saved.mode || 'replay',
  hub: params.get('hub') || saved.hub || (sameOriginHub ? location.origin : 'http://127.0.0.1:8790'),
  run: params.get('run') || null,
};
const ROLE = ROLES.includes(params.get('role')) ? params.get('role') : null;
const single = !!ROLE || window.innerWidth < 760;
let activeRole = ROLE || 'live';
let speed = [1, 2, 4].includes(+params.get('speed')) ? +params.get('speed') : 1;
let autopilot = params.get('autopilot') !== '0';

document.body.classList.add(single ? 'layout-single' : 'layout-studio');
if (params.get('motion') === 'off') document.documentElement.classList.add('no-motion');

const store = createStore();
const app = {
  store,
  settings,
  runs: [],
  autopilot,
  single,
  speed: () => speed,
  cueItem: null,
  views: {},
  modeLabel: () => (app.adapter.mode === 'live' ? `Live · ${settings.hub}` : app.meta && app.meta.sample ? 'Replay · sample data' : 'Replay · recorded testnet run'),
};

// ---------- layout ----------
const stage = $('#stage');
stage.innerHTML = `<div class="phones">${ROLES.map((r, i) => `
  <section class="ph" data-role="${r}" aria-label="${CAPTIONS[r][0]} phone">
    <div class="ph-cap"><i>${i + 1}</i><b>${CAPTIONS[r][0]}</b><span>${CAPTIONS[r][1]}</span><em>${CAPTIONS[r][2]}</em></div>
    <div class="phone"><div class="phone-in">
      <div class="statusbar" aria-hidden="true"><b>9:41</b>${STATUS_ICONS}</div>
      <div class="island"></div>
      <div class="mount"></div>
    </div></div>
  </section>`).join('')}</div>`;

if (single) {
  const tabs = el(`<nav class="tabs" aria-label="Roles">${ROLES.map((r) => `<button type="button" data-role="${r}" aria-pressed="${r === activeRole}">${icon(TAB_ICON[r])}<span>${CAPTIONS[r][0]}</span></button>`).join('')}</nav>`);
  document.body.append(tabs);
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-role]');
    if (b) showRole(b.dataset.role);
  });
}

function showRole(r) {
  activeRole = r;
  $$('.ph', stage).forEach((p) => p.classList.toggle('on', p.dataset.role === r));
  $$('.tabs [data-role]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === r)));
  if (single) {
    const u = new URL(location.href);
    u.searchParams.set('role', r);
    history.replaceState(null, '', u);
  }
  if (controls) renderHint();
  window.dispatchEvent(new Event('resize'));
}

const shown = (role) => (single ? activeRole === role : true);

// Studio: scale the fixed-size phones to fit the window, in one row or, when that lets them be at
// least as large (portrait tablets), in a 2x2 grid that fills the height.
function fit() {
  if (single) return;
  const phones = $('.phones', stage);
  const availW = stage.clientWidth - 24;
  const availH = stage.clientHeight - 16; // 12 px padding on top, a little air below
  const scaleFor = (grid) => {
    phones.classList.toggle('grid2', grid);
    phones.style.transform = 'none';
    return Math.min(1.25, availW / phones.scrollWidth, availH / phones.scrollHeight);
  };
  const row = scaleFor(false);
  const grid = scaleFor(true);
  let s = grid >= row ? grid : scaleFor(false);
  // Just above 1: keep the phones at their native size, so text stays pixel-sharp.
  if (s > 1 && s < 1.08) s = 1;
  phones.style.transform = `scale(${s})`;
  phones.style.setProperty('--s', s);
  // Shrink the layout box to the scaled size, so the stage has no hidden overflow that focus or
  // scrollIntoView could scroll.
  phones.style.margin = `0 ${((s - 1) * phones.offsetWidth) / 2}px ${(s - 1) * phones.offsetHeight}px`;
}
window.addEventListener('resize', fit);

// ---------- adapter ----------
async function loadRuns() {
  try {
    const r = await fetch('data/runs.json', { cache: 'no-cache' });
    if (r.ok) {
      const j = await r.json();
      app.runs = Array.isArray(j.runs) ? j.runs : [];
      return settings.run || j.default || (app.runs.find((x) => !x.sample) || app.runs[0] || {}).file || 'run-sample.json';
    }
  } catch { /* fall through */ }
  app.runs = [{ file: 'run-sample.json', label: 'Sample run', sample: true }];
  return settings.run || 'run-sample.json';
}

/** The public testnet hub from data/live.json (https only), or null. */
async function loadPublicHub() {
  try {
    const r = await fetch('data/live.json', { cache: 'no-cache' });
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j.hub === 'string' && /^https:\/\/[^/\s]+$/.test(j.hub) ? j.hub : null;
  } catch { return null; }
}

app.applySettings = (next) => {
  const s = { ...settings, ...next };
  // The public hub is neither saved nor put in the link: data/live.json always names its current address.
  const pub = !!app.publicHub && s.hub === app.publicHub;
  try { localStorage.setItem('pamine.settings', JSON.stringify({ mode: s.mode, hub: pub ? undefined : s.hub })); } catch { /* ignore */ }
  const u = new URL(location.href);
  u.searchParams.set('mode', s.mode);
  u.searchParams.delete('intro'); // switching the data source does not show the intro again
  if (s.mode === 'live') { if (pub) u.searchParams.delete('hub'); else u.searchParams.set('hub', s.hub); u.searchParams.delete('run'); } else { u.searchParams.delete('hub'); if (s.run) u.searchParams.set('run', s.run); }
  location.href = u.toString();
};
app.goLive = () => app.applySettings({ mode: 'live', hub: app.publicHub });

app.setSpeed = (s) => {
  speed = s;
  if (app.adapter.setSpeed) app.adapter.setSpeed(s);
  document.documentElement.style.setProperty('--speed', s);
};
app.setAutopilot = (v) => {
  app.autopilot = autopilot = v;
  controls.setAutopilot(v);
  cue.deadline = performance.now() + delayFor(true);
  renderHint();
};

// ---------- actions (same path for user taps and the autopilot) ----------
function describe(w) {
  if (!w) return '';
  const o = store.state.orders.get(w.orderId) || {};
  const d = w.event && w.event.data ? (w.event.data.order || w.event.data) : {};
  const title = o.title || d.title || (itemById(d.itemId) || {}).title || 'the item';
  return { claim: `claim of the ${title}`, ship: 'rider booking', deliver: `hand-over of the ${title}`, refuse: `refusal of the ${title}` }[w.action];
}

function actError(e) {
  if (app.adapter.mode === 'replay') {
    if (e.message === 'other-item') {
      const d = e.expected.event.data || {};
      const it = itemById((d.order || d).itemId) || {};
      toast(`This replay claims the ${it.title || 'recorded item'}. Switch to Live to claim anything.`);
      if (app.views.live && it.id) app.views.live.pin(it.id);
      return;
    }
    if (e.expected) { toast(`This recording continues with the ${describe(e.expected)}. Live mode lets you choose.`); return; }
    toast('One moment, the recording is still playing.');
    return;
  }
  toast(e.message || String(e), 'error');
}

app.act = {
  claim: (itemId) => app.adapter.claim(itemId, BUYER.handle).catch((e) => { actError(e); throw e; }),
  ship: (orderId) => app.adapter.ship(orderId, RIDER.handle).catch((e) => { actError(e); throw e; }),
  deliver: (orderId, pre) => app.adapter.deliver(orderId, pre).catch((e) => { actError(e); throw e; }),
  refuse: (orderId) => app.adapter.refuse(orderId).catch((e) => { actError(e); throw e; }),
};
// Swallow the re-thrown errors for fire-and-forget callers.
for (const k of Object.keys(app.act)) { const f = app.act[k]; app.act[k] = (...a) => { const p = f(...a); p.catch(() => {}); return p; }; }

// The simulated scan: the buyer's QR and the rider's viewfinder light up while the code is read.
app.beamQR = async (orderId, toEl) => {
  const qr = app.views.buyer && shown('buyer') ? app.views.buyer.qrEl(orderId) : null;
  if (qr) qr.classList.add('glow');
  if (toEl) toEl.classList.add('reading');
  await sleep(qr ? 650 / Math.sqrt(speed) : 350 / speed);
  if (toEl) toEl.classList.remove('reading');
  if (qr) setTimeout(() => qr.classList.remove('glow'), 400);
};

// ---------- state-change motion ----------
// Each phone animates its own changes (a lock closing, a chip changing, a balance counting).
// A refund also marks the buyer's balance.
function choreograph(info) {
  const { ev, order } = info;
  if (!order || info.same) return;
  if ((ev.type === 'order.refused' || ev.type === 'order.expired') && shown('buyer')) app.views.buyer.popWallet();
}

function onEvent(ev) {
  const instant = !!app.adapter.instant;
  const info = store.apply(ev);
  if (info.dup) return;
  info.instant = instant;
  for (const r of ROLES) app.views[r].update(info);
  ticker.add(ev, instant);
  if (!instant) choreograph(info);
}

// ---------- cues ("your turn") ----------
const cue = { c: null, target: null, deadline: 0, timer: 0, directAt: 0, bubble: null, steps: 0 };
const ROLE_OF = { claim: 'live', ship: 'seller', deliver: 'rider', refuse: 'rider' };
const delayFor = (first) => (first ? 3000 : 1500) / speed;

function cueText(c, t) {
  if (!c) return '';
  if (c.action === 'claim') return 'Tap <b>Mine</b>';
  if (c.action === 'ship') return 'Book a rider';
  if (c.action === 'refuse') return 'Buyer refuses';
  const a = t && t.dataset.act;
  return a === 'simulate' ? 'Scan the code' : a === 'handover' ? 'Hand over' : 'At the door: scan';
}

function renderHint() {
  const c = cue.c;
  if (!c) { controls.hint(''); return; }
  const where = { claim: 'on the live stream', ship: 'on the seller phone', deliver: 'on the rider phone', refuse: 'on the rider phone' }[c.action];
  const what = { claim: 'tap <b>Mine</b>', ship: 'tap <b>Book rider</b>', deliver: '<b>scan</b> the buyer’s code', refuse: 'the buyer <b>refuses</b> the parcel' }[c.action];
  const role = ROLE_OF[c.action];
  const go = single && !shown(role) ? `<button type="button" class="hint-go" data-go="${role}">${icon(TAB_ICON[role])}${CAPTIONS[role][0]}</button>` : '';
  controls.hint(`<span class="hand">${icon('hand')}</span><span>Your turn: ${what}${single ? '' : ` <span class="hint-where">${where}</span>`}${autopilot ? ' <em>· autopilot on</em>' : ''}</span>${go}`);
}

// "Let me tap" on a phone: when the next step belongs to another phone, go there (once per step),
// so the person reaches the seller's booking and the rider's door check.
const GO_TEXT = {
  claim: 'Your turn on the live stream: tap Mine',
  ship: 'Now on Ate Joy’s phone: book a rider',
  deliver: 'Now at the door: Kuya Ben’s phone',
  refuse: 'Now at the door: Kuya Ben’s phone',
};
function goToTurn(role, c) {
  showRole(role);
  toast(GO_TEXT[c.action] || 'Your turn');
}

function clearCueUI() {
  if (cue.target) cue.target.classList.remove('cue-on');
  cue.target = null;
  if (cue.bubble) cue.bubble.hidden = true;
}

function setCue(c) {
  clearCueUI();
  clearTimeout(cue.timer);
  if (c && c.action === 'claim') {
    const d = (c.event && c.event.data) || {};
    c.itemId = (d.order || d).itemId;
  }
  cue.c = c;
  cue.steps = 0;
  cue.switched = false;
  // Point the buyer phone at the order this step is about (e.g. Mika's QR when the rider is at her door).
  if (c && c.orderId && store.state.orders.has(c.orderId) && store.state.focusId !== c.orderId) {
    store.state.focusId = c.orderId;
    app.views.buyer.update({ ev: { type: 'focus' } });
  }
  cue.directAt = 0;
  app.cueItem = c && c.action === 'claim' ? c.itemId : null;
  renderHint();
  if (c) cueLoop();
}

function bubbleAt(t, text, frac) {
  if (!cue.bubble) {
    cue.bubble = el('<div class="cue-bubble" aria-hidden="true"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg><span></span></div>');
    document.body.append(cue.bubble);
  }
  const b = cue.bubble;
  const r = t.getBoundingClientRect();
  b.hidden = false;
  $('span', b).innerHTML = text;
  b.style.left = `${r.left + r.width / 2}px`;
  b.style.top = `${r.top}px`;
  b.classList.toggle('auto', frac != null);
  const circ = $('circle', b);
  circ.style.strokeDashoffset = frac != null ? String(50.3 * (1 - frac)) : '0';
}

function cueLoop() {
  clearTimeout(cue.timer);
  const c = cue.c;
  if (!c) return;
  const role = ROLE_OF[c.action];
  const view = app.views[role];
  const visible = shown(role);
  const t = visible && view ? view.cueTarget(c) : null;
  const now = performance.now();
  if (t !== cue.target) {
    if (cue.target) cue.target.classList.remove('cue-on');
    cue.target = t;
    if (t) { t.classList.add('cue-on'); reveal(t); cue.deadline = now + delayFor(cue.steps === 0); cue.steps++; }
  }
  const running = app.adapter.mode === 'replay' ? app.adapter.playing : true;
  if (t) {
    const total = delayFor(cue.steps <= 1);
    const frac = autopilot && running ? Math.min(1, 1 - (cue.deadline - now) / total) : null;
    bubbleAt(t, cueText(c, t), frac);
    if (autopilot && running && now >= cue.deadline) {
      tapRipple(t);
      t.classList.remove('cue-on');
      cue.target = null;
      if (cue.bubble) cue.bubble.hidden = true;
      t.click();
    }
  } else {
    if (cue.bubble) cue.bubble.hidden = true;
    if (!visible && running && single && !autopilot) {
      // "Let me tap" on a phone: switch to the phone whose turn it is, once per step. If the person
      // goes elsewhere afterwards, the hint's button brings them back.
      if (!cue.switched) {
        if (!cue.directAt) cue.directAt = now + 900 / speed;
        if (now >= cue.directAt) { cue.switched = true; cue.directAt = 0; goToTurn(role, c); }
      }
    } else if (!visible && running) {
      // The phone for this action is not on screen: the other person acts by themselves.
      if (!cue.directAt) cue.directAt = now + 1600 / speed;
      if (now >= cue.directAt) {
        cue.directAt = now + 5000;
        const id = c.orderId;
        const p = c.action === 'claim' ? app.act.claim(c.itemId)
          : c.action === 'ship' ? app.act.ship(id)
            : c.action === 'deliver' ? app.act.deliver(id, app.adapter.secretFor(id) || '')
              : app.act.refuse(id);
        const d = (c.event && c.event.data) || {};
        const who = { claim: `${buyerInfo((d.order || d).buyer).name} tapped Mine on the live`, ship: 'The seller booked a rider', deliver: 'The rider scanned the code at the door', refuse: 'The buyer refused the parcel' }[c.action];
        p.then(() => toast(who), () => {});
      }
    }
  }
  cue.timer = setTimeout(cueLoop, 100);
}

// ---------- end of replay ----------
let finaleEl = null;
function finale(show) {
  if (!show) { if (finaleEl) { finaleEl.remove(); finaleEl = null; } return; }
  if (finaleEl) return;
  const list = store.list();
  const delivered = list.filter((o) => o.state === 'delivered').length;
  const refused = list.filter((o) => o.state === 'refused' || o.state === 'expired').length;
  const sample = app.meta && app.meta.sample;
  finaleEl = el(`<div class="finale" role="dialog" aria-label="Replay finished">
    <div class="fin-card">
      <button type="button" class="x" data-fin="close" aria-label="Close">${icon('x')}</button>
      <span class="fin-ic">${icon(sample ? 'info' : 'checkCircle')}</span>
      <b class="fin-h">${sample ? 'That was sample data in the recording format.' : 'That was a real Fiber testnet run.'}</b>
      <div class="fin-stats">
        <div class="paid"><span class="fs-k">${icon('checkCircle')}Delivered</span><b>${delivered}</b><span>seller paid ${php(store.paidPhp())}</span></div>
        <div class="back"><span class="fs-k">${icon('undo')}Refused</span><b>${refused}</b><span>${php(store.refundedPhp())} hold cancelled</span></div>
        <div><span class="fs-k">${icon('scooter')}Rider fees</span><b>${php(store.riderFeesPhp())}</b><span>no cash</span></div>
      </div>
      <p>${sample ? 'Hashes in this sample are random.' : 'Every lock, release and cancellation above was a Fiber hold invoice; payment hashes and channel outpoints are in the event log.'}</p>
      <div class="fin-cta">
        <button type="button" class="btn btn-primary" data-fin="again">${icon('restart')}Play again</button>
        <button type="button" class="btn btn-ghost" data-fin="tap">${icon('hand')}Replay, I tap</button>
        <button type="button" class="btn btn-ghost" data-fin="log">${icon('list')}Event log</button>
        ${app.publicHub ? `<button type="button" class="btn btn-ghost" data-fin="live">${icon('live')}Try it live</button>` : ''}
      </div>
    </div></div>`);
  stage.append(finaleEl);
  finaleEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fin]');
    if (!b) return;
    const a = b.dataset.fin;
    if (a === 'close') finale(false);
    if (a === 'again') { app.setAutopilot(true); app.adapter.restart(); }
    if (a === 'tap') { app.setAutopilot(false); app.adapter.restart(); }
    if (a === 'log') { finale(false); ticker.open(); }
    if (a === 'live') app.goLive();
  });
  setTimeout(() => finaleEl && $('[data-fin="again"]', finaleEl)?.focus(), 50);
}

// ---------- boot ----------
let controls;
let ticker;

async function boot() {
  let adapter;
  app.publicHub = sameOriginHub ? null : await Promise.race([loadPublicHub(), new Promise((r) => setTimeout(() => r(null), 2500))]);
  if (app.publicHub && useHubFile) settings.hub = app.publicHub;
  if (settings.mode === 'live') {
    adapter = new LiveAdapter({ hub: settings.hub, buyer: BUYER.handle, rider: RIDER.handle, poll: params.get('poll') === '1' ? true : params.get('poll') === '0' ? false : undefined });
  } else {
    const file = await loadRuns();
    settings.run = file;
    // Fallbacks: the other listed runs. The hand-made sample is only used when runs.json itself is missing.
    const others = app.runs.map((r) => `data/${r.file}`);
    adapter = new ReplayAdapter({ url: `data/${file}`, fallbacks: others, speed, handsOn: true });
  }
  app.adapter = adapter;
  document.body.dataset.mode = adapter.mode;

  controls = mountControls($('#topbar'), app);
  for (const [r, mount] of [['live', mountLive], ['buyer', mountBuyer], ['seller', mountSeller], ['rider', mountRider]]) {
    app.views[r] = mount($(`.ph[data-role="${r}"] .mount`, stage), app);
  }
  ticker = mountTicker($('#ticker'), app);
  $$('[data-log]').forEach((b) => b.addEventListener('click', () => ticker.toggle()));
  $('#topbar').addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) showRole(g.dataset.go);
  });
  if (single) showRole(activeRole);
  fit();
  requestAnimationFrame(fit);

  adapter.on('meta', (m) => {
    app.meta = m;
    if (adapter.fellBackFrom) toast(`${adapter.fellBackFrom} is missing, playing ${m.file} instead.`, 'warn');
    store.setMeta(m);
    if (m.catalog) { setCatalog(m.catalog); app.views.live.refreshCatalog(); }
    if (m.snapshot) store.loadSnapshot(m.snapshot);
    controls.meta(m);
    ticker.meta(m);
    if (adapter.chapters) controls.chapters(adapter.chapters());
    for (const r of ROLES) app.views[r].update({ ev: { type: 'meta' }, instant: true });
    document.body.classList.toggle('is-sample', !!m.sample);
  });
  adapter.on('reset', () => {
    setCue(null);
    store.reset();
    for (const r of ROLES) app.views[r].reset();
    ticker.reset();
  });
  adapter.on('event', onEvent);
  adapter.on('cue', (c) => setCue(c));
  adapter.on('status', (s) => {
    controls.status(s);
    if (s.mode === 'live') controls.meta({});
    if (s.mode === 'replay') finale(!!s.ended);
  });

  const begin = async () => {
    try {
      await adapter.start();
      if (adapter.mode === 'replay' && params.get('seek')) adapter.seek(+params.get('seek'));
    } catch (e) {
      toast(e.message || String(e), 'error');
    }
  };
  const forceIntro = params.get('intro');
  if ((forceIntro === '1' || (!introSeen() && forceIntro !== '0'))) {
    showIntroThen(begin);
  } else begin();
}

function showIntroThen(after) {
  const live = app.adapter.mode === 'live';
  showIntro({
    live,
    publicHub: !live && !!app.publicHub,
    onLive: () => app.goLive(),
    onWatch: () => { app.setAutopilot(true); after && after(); },
    onTap: () => { app.setAutopilot(false); after && after(); },
  });
}
app.showIntro = () => {
  const wasPlaying = app.adapter.mode === 'replay' && app.adapter.playing;
  if (wasPlaying) app.adapter.pause();
  showIntroThen(() => { if (wasPlaying) app.adapter.play(); });
};

boot();
