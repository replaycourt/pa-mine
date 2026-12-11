// Event-sourced app state. Both adapters feed SPEC events ({type, at, orderId?, data}) into apply().

const STATE_BY_TYPE = {
  'order.claimed': 'claimed',
  'order.locked': 'locked',
  'order.shipped': 'shipped',
  'order.delivered': 'delivered',
  'order.refused': 'refused',
  'order.expired': 'expired',
};
export const ORDER_STATES = ['claimed', 'locked', 'shipped', 'delivered'];
const RANK = { claimed: 0, locked: 1, shipped: 2, delivered: 3, refused: 3, expired: 3 };
export const ACTIVE = new Set(['claimed', 'locked', 'shipped']);
const ROLES = ['buyer', 'seller', 'rider'];

function hexOf(v) {
  const m = String(v || '').match(/(?:0x)?([0-9a-fA-F]{64})/);
  return m ? m[1].toLowerCase() : null;
}

/** Pull an Order snapshot out of event data, tolerant of {order:{…}} or a bare Order. */
function orderSnapshot(data) {
  if (!data || typeof data !== 'object') return {};
  if (data.order && typeof data.order === 'object') return data.order;
  if ('state' in data || 'paymentHash' in data || 'itemId' in data || 'id' in data) return data;
  return {};
}

function preimageOf(data) {
  if (!data) return null;
  const o = data.order || {};
  return hexOf(data.preimage || data.paymentPreimage || data.buyerSecret || data.secret || o.preimage || o.paymentPreimage);
}

export function createStore() {
  const state = {
    rate: 0.1,
    riderFeePhp: 60,
    network: 'testnet',
    nodes: {},
    channels: [],
    orders: new Map(),
    balances: { buyer: null, seller: null, rider: null },
    payments: new Map(),
    log: [],
    seen: new Set(),
    lastOrderId: null,
    focusId: null,
    // Settlements the buyer's channel balance has not shown yet (see settlingPhp).
    settle: { lastCkb: null, dropsCkb: 0, baseCkb: 0 },
  };

  function reset() {
    state.orders.clear();
    state.payments.clear();
    state.log.length = 0;
    state.seen.clear();
    state.balances = { buyer: null, seller: null, rider: null };
    state.lastOrderId = null;
    state.focusId = null;
    state.settle = { lastCkb: null, dropsCkb: 0, baseCkb: 0 };
  }

  function setMeta(meta = {}) {
    if (meta.rate != null) state.rate = +meta.rate;
    if (meta.riderFeePhp != null) state.riderFeePhp = +meta.riderFeePhp;
    if (meta.network) state.network = meta.network;
    if (meta.nodes) state.nodes = meta.nodes;
    if (Array.isArray(meta.channels)) state.channels = meta.channels;
  }

  /** Load orders from GET /api/state (Live mode) without animations. */
  function loadSnapshot(snap = {}) {
    setMeta(snap);
    for (const o of snap.orders || []) {
      if (!o || !o.id) continue;
      state.orders.set(o.id, { timeline: [], fiber: {}, ...o });
    }
    for (const r of ROLES) if (snap.nodes && snap.nodes[r]) state.balances[r] = { ...state.balances[r], ...snap.nodes[r] };
    // The snapshot's balance already includes every order delivered so far.
    state.settle = { lastCkb: state.balances.buyer ? state.balances.buyer.channelCkb ?? null : null, dropsCkb: 0, baseCkb: deliveredCkb() };
    const latest = list().sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt))).pop();
    state.lastOrderId = latest ? latest.id : null;
  }

  /** Apply one event. Returns {ev, order, prevState, dup}. */
  function apply(ev) {
    const key = `${ev.type}|${ev.orderId || ''}|${ev.at}|${JSON.stringify(ev.data || {})}`;
    if (state.seen.has(key)) return { ev, dup: true };
    state.seen.add(key);
    state.log.push(ev);
    const data = ev.data || {};
    const out = { ev };

    if (STATE_BY_TYPE[ev.type]) {
      const snap = orderSnapshot(data);
      const id = ev.orderId || snap.id;
      if (!id) return out;
      const prev = state.orders.get(id);
      const next = {
        timeline: [],
        ...(prev || {}),
        ...snap,
        id,
        fiber: { ...(prev && prev.fiber), ...(snap.fiber || {}) },
      };
      next.state = STATE_BY_TYPE[ev.type];
      // Never move backwards (a late or duplicated SSE event after a local one).
      if (prev && RANK[next.state] < RANK[prev.state]) next.state = prev.state;
      out.same = !!prev && prev.state === next.state;
      next.updatedAt = ev.at;
      if (!next.createdAt) next.createdAt = ev.at;
      const pre = preimageOf(data);
      if (pre) next.preimage = pre;
      if (!out.same && !(snap.timeline && snap.timeline.length)) {
        next.timeline = [...(prev ? prev.timeline || [] : []), { at: ev.at, state: next.state, note: data.note || '' }];
      }
      state.orders.set(id, next);
      if (!out.same) { state.lastOrderId = id; state.focusId = null; }
      out.order = next;
      out.prevState = prev ? prev.state : null;
      return out;
    }

    if (ev.type === 'payment.update') {
      const h = hexOf(data.paymentHash || data.payment_hash);
      if (h) state.payments.set(h, { ...(state.payments.get(h) || {}), ...data, at: ev.at });
      // SPEC: {orderId, leg:"buyer"|"rider", role, paymentHash, status, ...}. In hold mode both legs
      // share one hash, so the leg decides which fields change.
      const leg = data.leg || (data.kind === 'riderFee' ? 'rider' : data.role === 'rider' ? 'rider' : 'buyer');
      const id = data.orderId || ev.orderId;
      for (const o of state.orders.values()) {
        const byId = id && o.id === id;
        const byHash = !id && h && (hexOf(o.paymentHash) === h || hexOf(o.fiber && o.fiber.riderFeePaymentHash) === h);
        if (!byId && !byHash) continue;
        o.fiber = { ...o.fiber };
        if (leg === 'rider') {
          if (data.riderInvoiceStatus) o.fiber.riderInvoiceStatus = data.riderInvoiceStatus;
          o.fiber.riderFeeStatus = data.riderFeeStatus || data.status || o.fiber.riderFeeStatus;
        } else {
          if (data.sellerInvoiceStatus) o.fiber.sellerInvoiceStatus = data.sellerInvoiceStatus;
          o.fiber.payerStatus = data.payerStatus || data.status || o.fiber.payerStatus;
        }
        out.order = o;
        out.leg = leg;
      }
      return out;
    }

    if (ev.type === 'node.balance') {
      if (data.role && ROLES.includes(data.role)) {
        state.balances[data.role] = { ...state.balances[data.role], ...data };
      } else {
        for (const r of ROLES) if (data[r]) state.balances[r] = { ...state.balances[r], ...data[r] };
      }
      // Holds stay inside the buyer's channel balance, so it only drops when a payment settles.
      const now = state.balances.buyer ? state.balances.buyer.channelCkb : null;
      if (now != null) {
        if (state.settle.lastCkb != null && +now < state.settle.lastCkb) state.settle.dropsCkb += state.settle.lastCkb - +now;
        state.settle.lastCkb = +now;
      }
      return out;
    }
    return out;
  }

  // Derived values for the views.
  const list = () => Array.from(state.orders.values()).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  // Locked in open orders; with a buyer handle, only that buyer's orders.
  const lockedPhp = (buyer) => list().filter((o) => (o.state === 'locked' || o.state === 'shipped') && (!buyer || o.buyer === buyer)).reduce((s, o) => s + (+o.pricePhp || 0), 0);
  const paidPhp = () => list().filter((o) => o.state === 'delivered').reduce((s, o) => s + (+o.pricePhp || 0), 0);
  const refundedPhp = () => list().filter((o) => o.state === 'refused' || o.state === 'expired').reduce((s, o) => s + (+o.pricePhp || 0), 0);
  const riderFeesPhp = () => list().filter((o) => o.state === 'delivered').length * state.riderFeePhp;
  const deliveredCkb = () => list().filter((o) => o.state === 'delivered').reduce((s, o) => s + (o.amountCkb != null ? +o.amountCkb : (+o.pricePhp || 0) * state.rate), 0);
  // Delivered, but not yet visible as a drop of the buyer's channel balance: the node reports its
  // new balance a moment after the settle (or, if its report comes first, the drop is already
  // counted). The buyer phone subtracts this, so its balance does not jump up and back down.
  const settlingPhp = () => Math.max(0, deliveredCkb() - state.settle.baseCkb - state.settle.dropsCkb) / state.rate;
  // The buyer phone follows the action: a cue's order first, else the order that changed last.
  const focus = () => state.orders.get(state.focusId) || state.orders.get(state.lastOrderId) || null;

  return { state, reset, setMeta, loadSnapshot, apply, list, lockedPhp, paidPhp, refundedPhp, riderFeesPhp, settlingPhp, focus, hexOf };
}
