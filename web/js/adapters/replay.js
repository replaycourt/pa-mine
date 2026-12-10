// ReplayAdapter: plays a recorded testnet run (web/data/run-*.json, SPEC format).
//
// Adapter interface (shared with LiveAdapter):
//   mode, start(), stop(), info()                      lifecycle and status
//   on('event'|'status'|'cue'|'reset'|'meta', fn)     subscriptions
//   claim(itemId, buyer) ship(orderId, rider)
//   deliver(orderId, preimageHex) refuse(orderId)      actions, all return Promises
//   secretFor(orderId)                                 the buyer device's preimage, if this device holds it
//
// Replay specifics: events play with their recorded spacing (idle gaps above
// GAP_CAP_MS are shortened and labelled as such) at 1x, 2x or 4x. Events that a
// person causes in the real flow (claim, book rider, hand-over, refusal) become
// "cues": playback waits until the user (or the autopilot) performs that action.

import { strip0x } from '../core/crypto.js';

const CUE = {
  'order.claimed': 'claim',
  'order.shipped': 'ship',
  'order.delivered': 'deliver',
  'order.refused': 'refuse',
};
export const GAP_CAP_MS = 4000;
const GAP_MIN_MS = 350;

export class ReplayAdapter {
  constructor({ url, fallbacks = [], speed = 1, handsOn = true } = {}) {
    this.mode = 'replay';
    this.url = url;
    this.fallbacks = fallbacks.filter((f) => f && f !== url);
    this.speed = speed;
    this.handsOn = handsOn;
    this.run = null;
    this.events = [];
    this.idx = 0;
    this.playing = false;
    this.waiting = null;
    this.ended = false;
    this.timer = null;
    this.subs = {};
    this.dueAt = 0;
    this.remaining = 0;
  }

  on(type, fn) { (this.subs[type] ||= []).push(fn); return this; }
  emit(type, detail) { for (const fn of this.subs[type] || []) fn(detail); }

  async start() {
    // Try the chosen recording, then the fallbacks (e.g. the sample) if it is missing or broken.
    let lastErr = null;
    for (const url of [this.url, ...this.fallbacks]) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`Cannot load ${url} (${res.status})`);
        this.run = await res.json();
        if (url !== this.url) this.fellBackFrom = this.url;
        this.url = url;
        lastErr = null;
        break;
      } catch (e) { lastErr = e; }
    }
    if (lastErr) throw lastErr;
    const evs = Array.isArray(this.run.events) ? this.run.events.slice() : [];
    evs.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    this.events = evs;
    this.cueAt = cueAnchors(evs);
    this.secrets = new Map();
    for (const ev of evs) {
      const d = ev.data || {};
      const o = d.order || {};
      const p = d.preimage || d.paymentPreimage || d.buyerSecret || d.secret || o.preimage || o.paymentPreimage;
      const id = ev.orderId || o.id || d.id;
      if (p && id && /^(0x)?[0-9a-fA-F]{64}$/.test(String(p))) this.secrets.set(id, strip0x(p));
    }
    this.emit('meta', this.meta());
    this.restart();
  }

  meta() {
    const r = this.run || {};
    const sample = !!r.sample || /sample/i.test(this.url || '');
    return {
      sample,
      note: r.note || '',
      recordedAt: r.recordedAt,
      network: r.network || 'testnet',
      rate: r.rate,
      riderFeePhp: r.riderFeePhp,
      nodes: r.nodes || {},
      channels: r.channels || [],
      catalog: Array.isArray(r.catalog) ? r.catalog : null,
      riderFeeMode: r.riderFeeMode || null,
      summary: r.summary || null,
      file: (this.url || '').split('/').pop(),
      count: this.events.length,
    };
  }

  info() {
    return {
      mode: 'replay',
      playing: this.playing,
      speed: this.speed,
      idx: this.idx,
      total: this.events.length,
      waiting: this.waiting,
      ended: this.ended,
      handsOn: this.handsOn,
    };
  }

  status() { this.emit('status', this.info()); }

  restart() {
    clearTimeout(this.timer);
    this.idx = 0;
    this.waiting = null;
    this.released = false;
    this.ended = false;
    this.playing = true;
    this.remaining = 900;
    this.emit('reset');
    this.schedule();
    this.status();
  }

  stop() { clearTimeout(this.timer); this.playing = false; }

  /** Jump to event index i: replays everything before it instantly (no animations), then continues. */
  seek(i) {
    clearTimeout(this.timer);
    this.waiting = null;
    this.released = false;
    this.ended = false;
    this.emit('reset');
    this.emit('cue', null);
    this.instant = true;
    for (let j = 0; j < i && j < this.events.length; j++) this.emit('event', this.events[j]);
    this.instant = false;
    this.idx = Math.min(i, this.events.length);
    this.playing = true;
    this.remaining = 600;
    this.schedule();
    this.status();
  }

  /** Chapter marks for the progress bar: the order state changes. */
  chapters() {
    const n = this.events.length || 1;
    const names = {};
    const out = [];
    this.events.forEach((ev, idx) => {
      if (!/^order\./.test(ev.type)) return;
      const d = ev.data || {};
      const o = d.order || d;
      const id = ev.orderId || o.id;
      if (!(id in names)) names[id] = Object.keys(names).length + 1;
      const kind = ev.type.slice(6);
      out.push({ idx, pct: (idx / n) * 100, kind, label: `Order ${names[id]}${o.title ? ` (${o.title})` : ''}: ${kind}` });
    });
    return out;
  }

  play() {
    if (this.ended) return this.restart();
    if (this.playing) return;
    this.playing = true;
    this.schedule();
    this.status();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    clearTimeout(this.timer);
    this.remaining = Math.max(0, this.dueAt - performance.now()) * this.speed;
    this.status();
  }

  toggle() { this.playing ? this.pause() : this.play(); }

  setSpeed(s) {
    if (this.playing && !this.waiting) {
      clearTimeout(this.timer);
      this.remaining = Math.max(0, this.dueAt - performance.now()) * this.speed;
      this.speed = s;
      this.schedule();
    } else this.speed = s;
    this.status();
  }

  gapBefore(i) {
    if (i === 0) return 900;
    const g = Date.parse(this.events[i].at) - Date.parse(this.events[i - 1].at);
    if (!Number.isFinite(g)) return 800;
    return Math.min(GAP_CAP_MS, Math.max(GAP_MIN_MS, g));
  }

  // `remaining` is in recorded milliseconds (speed-independent).
  schedule() {
    clearTimeout(this.timer);
    if (!this.playing || this.waiting) return;
    if (this.idx >= this.events.length) {
      this.ended = true;
      this.playing = false;
      this.status();
      return;
    }
    const wait = this.remaining / this.speed;
    this.dueAt = performance.now() + wait;
    this.timer = setTimeout(() => this.step(), wait);
  }

  step() {
    const ev = this.events[this.idx];
    if (!ev) return this.schedule();
    const k = this.cueAt.get(this.idx);
    if (k != null && this.handsOn && !this.released) {
      const cue = this.events[k];
      this.waiting = { action: CUE[cue.type], orderId: orderIdOf(cue), event: cue };
      this.emit('cue', this.waiting);
      this.status();
      return;
    }
    this.released = false;
    this.fire();
  }

  fire() {
    const ev = this.events[this.idx++];
    this.emit('event', ev);
    this.remaining = this.idx < this.events.length ? this.gapBefore(this.idx) : 0;
    this.schedule();
    this.status();
  }

  /** The recorded claim (item and order) that the next cue expects, if any. */
  expected() { return this.waiting; }

  act(action, orderId) {
    const w = this.waiting;
    if (!w || w.action !== action || (orderId && w.orderId && orderId !== w.orderId)) {
      return Promise.reject(Object.assign(new Error('not-next'), { expected: w }));
    }
    this.waiting = null;
    this.emit('cue', null);
    if (!this.playing) this.playing = true;
    this.released = true;
    this.step();
    return Promise.resolve(w.event);
  }

  claim(itemId) {
    const w = this.waiting;
    if (w && w.action === 'claim') {
      const d = w.event.data || {};
      const recItem = (d.order && d.order.itemId) || d.itemId;
      if (itemId && recItem && itemId !== recItem) {
        return Promise.reject(Object.assign(new Error('other-item'), { expected: w }));
      }
    }
    return this.act('claim');
  }
  ship(orderId) { return this.act('ship', orderId); }
  deliver(orderId) { return this.act('deliver', orderId); }
  refuse(orderId) { return this.act('refuse', orderId); }

  secretFor(orderId) { return (this.secrets && this.secrets.get(orderId)) || null; }
}

function orderIdOf(ev) {
  const d = ev.data || {};
  return ev.orderId || d.orderId || d.id || (d.order && d.order.id) || null;
}

/**
 * Map "index where playback waits" -> "index of the cue event". A person's action shows up in a
 * recording as a short burst: e.g. payment.update (rider leg), payment.update (buyer leg), then
 * order.delivered. The wait must come before the whole burst, or the payments would settle
 * before the rider has scanned anything.
 */
function cueAnchors(evs) {
  const map = new Map();
  evs.forEach((ev, k) => {
    if (!CUE[ev.type]) return;
    const id = orderIdOf(ev);
    const tk = Date.parse(ev.at);
    let j = k;
    while (j > 0) {
      const p = evs[j - 1];
      if (p.type !== 'payment.update' || orderIdOf(p) !== id) break;
      if (!(tk - Date.parse(p.at) <= 15000)) break;
      j--;
    }
    map.set(j, k);
  });
  return map;
}
