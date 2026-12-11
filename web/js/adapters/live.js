// LiveAdapter: talks to the Pa-Mine hub (REST + Server-Sent Events) at a configurable URL.
// Same interface as ReplayAdapter (see replay.js).

import { newPreimage, sha256Hex, strip0x } from '../core/crypto.js';

const SECRET_KEY = 'pamine.secret.';

export class LiveAdapter {
  constructor({ hub = 'http://127.0.0.1:8790', buyer = 'mika', rider = 'kuya-ben', poll } = {}) {
    this.mode = 'live';
    this.hub = hub.replace(/\/+$/, '');
    this.buyer = buyer;
    this.rider = rider;
    this.subs = {};
    this.es = null;
    this.connected = false;
    this.error = null;
    this.catalog = null;
    // A quick tunnel (*.trycloudflare.com) does not pass Server-Sent Events: poll /api/events/poll there (?poll=1 or ?poll=0 decides).
    this.poll = poll ?? /.trycloudflare.com$/.test((() => { try { return new URL(this.hub).hostname; } catch { return ''; } })());
    this.since = null;
    this.pollRun = 0;
    this.pollTimer = null;
  }

  on(type, fn) { (this.subs[type] ||= []).push(fn); return this; }
  emit(type, detail) { for (const fn of this.subs[type] || []) fn(detail); }

  info() {
    return { mode: 'live', hub: this.hub, connected: this.connected, error: this.error };
  }
  status() { this.emit('status', this.info()); }

  async req(path, body) {
    const opt = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    let res;
    try {
      res = await fetch(this.hub + path, opt);
    } catch (e) {
      throw new Error(`Hub not reachable at ${this.hub}`);
    }
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* keep text */ }
    if (!res.ok) throw new Error((json && (json.error || json.message)) || `${res.status} ${text.slice(0, 120)}`);
    return json;
  }

  async start() {
    this.emit('reset');
    try {
      const [catalog, state] = await Promise.all([this.req('/api/catalog'), this.req('/api/state')]);
      this.catalog = Array.isArray(catalog) ? catalog : null;
      this.since = state && state.hub && Number.isFinite(state.hub.eventSeq) ? state.hub.eventSeq : null;
      this.emit('meta', { sample: false, network: 'testnet', catalog: this.catalog, ...state, snapshot: state });
      this.error = null;
    } catch (e) {
      this.error = e.message;
      this.connected = false;
      this.status();
      this.retry = setTimeout(() => this.start(), 5000);
      return;
    }
    this.openStream();
  }

  handle(msg) {
    let ev;
    try { ev = JSON.parse(msg.data); } catch { return; }
    if (!ev || !ev.type) return;
    if (!ev.at) ev.at = new Date().toISOString();
    // The hub archived the orders (every item sold): load the empty stall again.
    if (ev.type === 'catalog.reset') { this.start(); return; }
    this.emit('event', ev);
  }

  /** Short polls of /api/events/poll every 2 s, from the event number that GET /api/state reported. */
  openPoll() {
    clearTimeout(this.pollTimer);
    const run = ++this.pollRun; // a restart (start()) ends the previous loop
    const tick = async () => {
      if (run !== this.pollRun) return;
      try {
        const r = await this.req(`/api/events/poll${this.since === null ? '' : `?since=${this.since}`}`);
        this.since = r.seq;
        if (run !== this.pollRun) return;
        if (!this.connected || this.error) { this.connected = true; this.error = null; this.status(); }
        for (const item of r.events || []) { this.handle({ data: JSON.stringify(item.ev) }); if (run !== this.pollRun) return; }
      } catch (e) {
        if (this.connected || this.error !== e.message) { this.connected = false; this.error = e.message; this.status(); }
      }
      if (run === this.pollRun) this.pollTimer = setTimeout(tick, 2000);
    };
    tick();
  }

  openStream() {
    if (this.es) this.es.close();
    if (this.poll) { this.es = null; this.openPoll(); return; }
    const es = new EventSource(`${this.hub}/api/events`);
    this.es = es;
    es.onopen = () => { this.connected = true; this.error = null; this.status(); };
    es.onerror = () => {
      this.connected = false;
      this.error = 'Event stream interrupted, reconnecting…';
      this.status();
    };
    const handle = (msg) => this.handle(msg);
    es.onmessage = handle;
    // Hubs may also send named SSE events ("event: order.locked").
    for (const t of ['catalog.reset', 'order.claimed', 'order.locked', 'order.shipped', 'order.delivered', 'order.refused', 'order.expired', 'payment.update', 'node.balance']) {
      es.addEventListener(t, handle);
    }
    this.status();
  }

  stop() {
    clearTimeout(this.retry);
    clearTimeout(this.pollTimer);
    this.pollRun++;
    if (this.es) this.es.close();
    this.es = null;
    this.connected = false;
  }

  /** The buyer device makes the secret; only its sha256 goes to the hub. */
  async claim(itemId, buyer = this.buyer) {
    const preimage = newPreimage();
    const { hex } = await sha256Hex(preimage);
    const order = await this.req('/api/orders', { itemId, buyer, paymentHash: `0x${hex}` });
    if (!order || !order.id) throw new Error('Hub returned no order');
    try { localStorage.setItem(SECRET_KEY + order.id, preimage); } catch { /* private mode */ }
    this.mem = this.mem || new Map();
    this.mem.set(order.id, preimage);
    this.emit('event', { type: 'order.claimed', at: order.createdAt || new Date().toISOString(), orderId: order.id, data: order, local: true });
    await this.req(`/api/orders/${encodeURIComponent(order.id)}/pay`, {});
    return order;
  }

  ship(orderId, rider = this.rider) { return this.req(`/api/orders/${encodeURIComponent(orderId)}/ship`, { rider }); }

  deliver(orderId, preimage) {
    return this.req(`/api/orders/${encodeURIComponent(orderId)}/deliver`, { preimage: `0x${strip0x(preimage)}` });
  }

  refuse(orderId) { return this.req(`/api/orders/${encodeURIComponent(orderId)}/refuse`, {}); }

  secretFor(orderId) {
    if (this.mem && this.mem.has(orderId)) return this.mem.get(orderId);
    try { return localStorage.getItem(SECRET_KEY + orderId); } catch { return null; }
  }
}
