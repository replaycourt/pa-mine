// Pa-Mine order engine: hold invoices on the seller node, the demo wallet pays, the delivery secret settles.
//
// Fiber legs of one order (all use the buyer's payment_hash H = sha256(preimage)):
//   buyer leg  node1 (demo wallet) -> node2 (seller)  hold invoice on node2, created at claim
//   rider leg  node2 (seller) -> node3 (rider)        hold invoice on node3, paid by node2 at ship ("hold" mode)
// Deliver: verify sha256(preimage) == H, the rider settles first (like the last hop of a route), then the seller.
// Refuse / hold timeout: cancel the seller invoice (buyer refunded) and the rider invoice (seller refunded).
// Fallback "after" mode: no rider hold; after the settle node2 pays a normal invoice from node3.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { FiberRpc, toHex, splitOutpoint } from "./fiber.mjs";
import { CkbRpc } from "./ckb.mjs";
import { CATALOG, findItem } from "./catalog.mjs";
import { short } from "./log.mjs";
import { rebalance } from "./rebalance.mjs";

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

export const ROLES = ["buyer", "seller", "rider"];
const ACTIVE = new Set(["claimed", "locked", "shipped"]);
const TESTNET_GENESIS = "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
const HEX32 = /^0x[0-9a-f]{64}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const clone = (o) => JSON.parse(JSON.stringify(o));
const round8 = (x) => Math.round(x * 1e8) / 1e8;

export const normHex32 = (v) => {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  const h = s.startsWith("0x") ? s : "0x" + s;
  return HEX32.test(h) ? h : null;
};
export const sha256Hex = (hex) => "0x" + crypto.createHash("sha256").update(Buffer.from(hex.slice(2), "hex")).digest("hex");
const cleanName = (v, d) => {
  if (typeof v !== "string") return d;
  const s = v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 40);
  return s || d;
};
const alreadyExists = (e) => /already exist/i.test(e?.rpcMessage || e?.message || "");

export class Engine {
  constructor(cfg, { store, bus, log }) {
    this.cfg = cfg;
    this.store = store;
    this.bus = bus;
    this.log = log;
    this.node = Object.fromEntries(ROLES.map((r) => [r, new FiberRpc(r, cfg.nodes[r].rpc, { timeoutMs: cfg.rpcTimeoutMs })]));
    this.ckb = new CkbRpc(cfg.ckbRpc);
    this.rate = BigInt(Math.round(cfg.ratePhp * 1e8)); // shannons per PHP
    this.riderFee = BigInt(cfg.riderFeePhp) * this.rate;
    this.info = {};
    this.ready = false;
    this.startedAt = nowIso();
    this.balances = Object.fromEntries(ROLES.map((r) => [r, { pubkey: null, onchainCkb: null, channelCkb: null }]));
    this.channels = [];
    this.health = Object.fromEntries(ROLES.map((r) => [r, "unknown"]));
    this.lastOnchain = 0;
    this.locks = new Map();
    this.timers = {};
    this.stopped = false;
    this.rebalancing = false;
    this.rebalanceBackoffUntil = 0;
    this.lastRebalance = null;
    this.lastReset = null;
  }

  // ---------- lifecycle ----------

  async init() {
    for (;;) {
      try {
        for (const r of ROLES) this.info[r] = await this.node[r].call("node_info");
        break;
      } catch (e) {
        this.log.warn("waiting for Fiber nodes", { error: e.message });
        if (this.stopped) return;
        await sleep(3000);
      }
    }
    for (const r of ROLES) {
      const i = this.info[r];
      if (i.chain_hash !== TESTNET_GENESIS) throw new Error(`${r} node is not on CKB testnet (chain_hash ${i.chain_hash}); refusing to run`);
      this.balances[r].pubkey = i.pubkey;
      this.health[r] = "up";
      this.log.info("node ready", { role: r, name: i.node_name, version: i.version, pubkey: short(i.pubkey), channels: Number(BigInt(i.channel_count)) });
    }
    await this.ensurePeers().catch((e) => this.log.warn("peer check failed", { error: e.message }));
    await this.refreshBalances(true).catch((e) => this.log.warn("balance refresh failed", { error: e.message }));
    this.ready = true;
    this.log.info("engine ready", { riderFeeMode: this.cfg.riderFeeMode, rateCkbPerPhp: this.cfg.ratePhp, riderFeePhp: this.cfg.riderFeePhp, activeOrders: this.store.orders.filter((o) => ACTIVE.has(o.state)).length });
    this.loop("poll", this.cfg.pollMs, () => this.pollOrders());
    this.loop("balances", this.cfg.balanceMs, () => this.refreshBalances(false));
    this.loop("peers", this.cfg.peersMs, () => this.ensurePeers());
    if (this.cfg.catalogReset) this.loop("catalog", 5000, () => this.maintainCatalog());
    if (this.cfg.rebalance) this.loop("rebalance", this.cfg.rebalanceMs, () => this.autoRebalance());
  }

  loop(name, ms, fn) {
    const tick = async () => {
      if (this.stopped) return;
      try { await fn(); } catch (e) { this.log.warn(`${name} loop error`, { error: e.message }); }
      if (!this.stopped) this.timers[name] = setTimeout(tick, ms);
    };
    this.timers[name] = setTimeout(tick, ms);
  }

  stop() {
    this.stopped = true;
    for (const t of Object.values(this.timers)) clearTimeout(t);
  }

  requireReady() {
    if (!this.ready) throw new HttpError(503, "hub is starting: Fiber nodes not reachable yet");
  }

  async ensurePeers() {
    for (const [a, b] of [["buyer", "seller"], ["seller", "rider"]]) {
      const peers = await this.node[a].call("list_peers");
      if (!peers.peers.some((p) => p.pubkey === this.info[b].pubkey)) {
        this.log.info("connecting peers", { from: a, to: b, address: this.cfg.nodes[b].p2p });
        await this.node[a].call("connect_peer", { pubkey: this.info[b].pubkey, address: this.cfg.nodes[b].p2p, save: true });
      }
    }
  }

  async withLock(id, fn) {
    const prev = this.locks.get(id) ?? Promise.resolve();
    let release;
    const mine = new Promise((r) => (release = r));
    const chain = prev.then(() => mine);
    this.locks.set(id, chain);
    await prev;
    try { return await fn(); } finally { release(); if (this.locks.get(id) === chain) this.locks.delete(id); }
  }

  // ---------- balances and channels ----------

  async refreshBalances(force) {
    const onchainDue = force || Date.now() - this.lastOnchain >= this.cfg.onchainMs;
    if (onchainDue) this.lastOnchain = Date.now();
    for (const r of ROLES) {
      const b = this.balances[r];
      const before = JSON.stringify(b);
      let chs;
      try {
        chs = (await this.node[r].call("list_channels", {})).channels.filter((c) => c.state.state_name === "ChannelReady" && !c.funding_udt_type_script);
        if (this.health[r] !== "up") this.log.info("node reachable again", { role: r });
        this.health[r] = "up";
      } catch (e) {
        if (this.health[r] !== "down") this.log.warn("node unreachable", { role: r, error: e.message });
        this.health[r] = "down";
        continue;
      }
      b.channelCkb = round8(chs.reduce((s, c) => s + Number(BigInt(c.local_balance)), 0) / 1e8);
      b.channels = chs.length;
      if (onchainDue && this.info[r]?.default_funding_lock_script) {
        try { b.onchainCkb = round8(await this.ckb.freeCapacityCkb(this.info[r].default_funding_lock_script)); }
        catch (e) { this.log.warn("on-chain balance read failed", { role: r, error: e.message }); }
      }
      if (r === "seller") await this.updateChannels(chs);
      if (JSON.stringify(b) !== before) this.bus.publish("node.balance", null, { role: r, ...b });
    }
  }

  async updateChannels(sellerChannels) {
    const out = [];
    for (const c of sellerChannels) {
      const peer = c.pubkey === this.info.buyer.pubkey ? "buyer" : c.pubkey === this.info.rider.pubkey ? "rider" : "external";
      const [from, to] = c.is_acceptor ? [peer, "seller"] : ["seller", peer];
      const op = splitOutpoint(c.channel_outpoint);
      let capacityCkb = null;
      if (op.txHash) {
        try { capacityCkb = await this.ckb.outputCapacityCkb(op.txHash, op.index); } catch { /* keep null */ }
      }
      const sellerLocal = Number(BigInt(c.local_balance)) / 1e8, sellerRemote = Number(BigInt(c.remote_balance)) / 1e8;
      out.push({ from, to, outpoint: op.outpoint, txHash: op.txHash, index: op.index, capacityCkb,
        balances: { seller: round8(sellerLocal), [peer]: round8(sellerRemote) }, public: c.is_public, channelId: c.channel_id });
    }
    this.channels = out;
  }

  // ---------- read API ----------

  catalog() { return CATALOG; }

  /** Liveness for a watchdog: ok only when the hub is ready, all three nodes answer and both channels are ready. */
  healthReport() {
    const channel = (from, to) => this.channels.some((c) => c.from === from && c.to === to);
    const channels = { buyerSeller: channel("buyer", "seller"), sellerRider: channel("seller", "rider") };
    const nodes = { ...this.health };
    return {
      ok: this.ready && Object.values(nodes).every((v) => v === "up") && channels.buyerSeller && channels.sellerRider,
      ready: this.ready,
      nodes,
      channels,
      channelCkb: Object.fromEntries(ROLES.map((r) => [r, this.balances[r].channelCkb])),
      activeOrders: this.store.orders.filter((o) => ACTIVE.has(o.state)).length,
      orders: this.store.orders.length,
      startedAt: this.startedAt,
      uptimeSec: Math.round((Date.now() - Date.parse(this.startedAt)) / 1000),
      lastRebalance: this.lastRebalance,
      lastCatalogReset: this.lastReset,
    };
  }

  get(id) {
    const o = this.store.orders.find((x) => x.id === id);
    if (!o) throw new HttpError(404, `order ${id} not found`);
    return o;
  }

  state() {
    return {
      network: "testnet",
      rate: this.cfg.ratePhp,
      rateLabel: "demo rate",
      riderFeePhp: this.cfg.riderFeePhp,
      riderFeeCkb: Number(this.riderFee) / 1e8,
      riderFeeMode: this.cfg.riderFeeMode,
      orders: this.store.orders,
      nodes: Object.fromEntries(ROLES.map((r) => [r, { ...this.balances[r], status: this.health[r] }])),
      channels: this.channels,
      hub: { ready: this.ready, startedAt: this.startedAt, eventSeq: this.bus.seq },
    };
  }

  // ---------- state changes ----------

  setState(o, state, note) {
    const at = nowIso();
    o.state = state;
    o.updatedAt = at;
    o.timeline.push({ at, state, note });
    this.store.save();
    this.bus.publish(`order.${state}`, o.id, clone(o));
    this.log.info(`order ${state}`, { order: o.id, hash: short(o.paymentHash), note });
  }

  /** Read all Fiber statuses of an order and publish payment.update for every change. */
  async refreshFiber(o) {
    const f = o.fiber;
    const inv = await this.node.seller.maybe("get_invoice", { payment_hash: o.paymentHash });
    const pay = await this.node.buyer.maybe("get_payment", { payment_hash: o.paymentHash }).catch(() => null);
    let riderInv = null, riderPay = null;
    if (f.riderFeePaymentHash) {
      riderInv = await this.node.rider.maybe("get_invoice", { payment_hash: f.riderFeePaymentHash }).catch(() => null);
      riderPay = await this.node.seller.maybe("get_payment", { payment_hash: f.riderFeePaymentHash }).catch(() => null);
    }
    const buyerBefore = `${f.sellerInvoiceStatus}|${f.payerStatus}`;
    const riderBefore = `${f.riderInvoiceStatus}|${f.riderFeeStatus}`;
    if (inv) f.sellerInvoiceStatus = inv.status;
    if (pay) { f.payerStatus = pay.status; if (pay.failed_error) f.payerError = pay.failed_error; }
    if (riderInv) f.riderInvoiceStatus = riderInv.status;
    if (riderPay) { f.riderFeeStatus = riderPay.status; if (riderPay.failed_error) f.riderFeeError = riderPay.failed_error; }
    if (`${f.sellerInvoiceStatus}|${f.payerStatus}` !== buyerBefore) this.paymentUpdate(o, "buyer");
    if (`${f.riderInvoiceStatus}|${f.riderFeeStatus}` !== riderBefore) this.paymentUpdate(o, "rider");
    return { inv, pay, riderInv, riderPay };
  }

  paymentUpdate(o, leg) {
    const f = o.fiber;
    this.store.save();
    const data = leg === "buyer"
      ? { leg, role: "buyer", paymentHash: o.paymentHash, status: f.payerStatus, sellerInvoiceStatus: f.sellerInvoiceStatus, payerStatus: f.payerStatus }
      : { leg, role: "rider", paymentHash: f.riderFeePaymentHash, status: f.riderFeeStatus, riderInvoiceStatus: f.riderInvoiceStatus, riderFeeStatus: f.riderFeeStatus, riderFeeMode: f.riderFeeMode };
    this.bus.publish("payment.update", o.id, { orderId: o.id, ...data });
    this.log.info("payment update", { order: o.id, leg, invoice: leg === "buyer" ? f.sellerInvoiceStatus : f.riderInvoiceStatus, payer: data.status });
  }

  async waitFor(o, pred, label, ms = this.cfg.stepTimeoutMs) {
    const t0 = Date.now();
    for (;;) {
      const s = await this.refreshFiber(o);
      if (pred(s)) return s;
      if (Date.now() - t0 > ms) throw new HttpError(504, `timeout after ${ms} ms waiting for ${label}`, { order: clone(o) });
      await sleep(150);
    }
  }

  /** Find the seller-side channel carrying a pending TLC of this hash; direction "Inbound" or "Outbound". */
  async findTlc(hash, direction) {
    const chs = (await this.node.seller.call("list_channels", {})).channels;
    let best = null;
    for (const c of chs) {
      for (const t of c.pending_tlcs || []) {
        if (t.payment_hash !== hash || !t.status || !(direction in t.status)) continue;
        const live = !/^Remove/.test(String(t.status[direction]));
        if (!best || (live && !best.live)) best = { outpoint: c.channel_outpoint, expiry: Number(BigInt(t.expiry)), live };
      }
    }
    return best;
  }

  addOutpoint(o, op) {
    if (op && !o.fiber.channelOutpoints.includes(op)) o.fiber.channelOutpoints.push(op);
  }

  // ---------- API actions ----------

  async createOrder(body) {
    this.requireReady();
    const item = findItem(body?.itemId);
    if (!item) throw new HttpError(400, `unknown itemId ${JSON.stringify(body?.itemId)}`);
    const paymentHash = normHex32(body?.paymentHash);
    if (!paymentHash) throw new HttpError(400, "paymentHash must be 32 bytes hex: sha256 of the buyer's secret");
    if (this.store.orders.some((o) => o.paymentHash === paymentHash)) throw new HttpError(409, "an order with this paymentHash already exists; make a new secret");
    if (this.cfg.oneOrderPerItem) {
      const last = this.store.orders.findLast((o) => o.itemId === item.id);
      if (last && (ACTIVE.has(last.state) || last.state === "delivered")) throw new HttpError(409, last.state === "delivered" ? `${item.title} is already sold` : `${item.title} is already claimed`);
    }
    const active = this.store.orders.filter((o) => ACTIVE.has(o.state)).length;
    if (active >= this.cfg.maxActiveOrders) throw new HttpError(429, `too many open orders (${active}); deliver or refuse some first`);
    const buyer = cleanName(body?.buyer, "buyer");
    const amount = BigInt(item.pricePhp) * this.rate;
    const id = this.store.nextId();
    let inv;
    try {
      inv = await this.node.seller.call("new_invoice", {
        amount: toHex(amount), currency: this.cfg.currency, description: `Pa-Mine ${id}: ${item.title}`,
        expiry: toHex(this.cfg.invoiceExpirySec), payment_hash: paymentHash, hash_algorithm: "sha256",
        final_expiry_delta: toHex(this.cfg.sellerFinalExpiryMs),
      });
    } catch (e) {
      if (alreadyExists(e)) throw new HttpError(409, "the seller node already has an invoice for this paymentHash; make a new secret");
      throw new HttpError(502, `seller node could not create the hold invoice: ${e.rpcMessage || e.message}`);
    }
    const at = nowIso();
    const o = {
      id, itemId: item.id, title: item.title, pricePhp: item.pricePhp, amountCkb: Number(amount) / 1e8,
      buyer, rider: null, state: "claimed", paymentHash, invoice: inv.invoice_address, createdAt: at, updatedAt: at,
      fiber: {
        sellerInvoiceStatus: inv.invoice ? "Open" : null, payerStatus: null,
        invoiceExpiresAt: new Date(Date.now() + this.cfg.invoiceExpirySec * 1000).toISOString(),
        sellerPubkey: this.info.seller.pubkey, buyerWalletPubkey: this.info.buyer.pubkey, riderPubkey: this.info.rider.pubkey,
        riderFeeMode: this.cfg.riderFeeMode, riderFeeCkb: Number(this.riderFee) / 1e8,
        riderFeePaymentHash: null, riderInvoice: null, riderInvoiceStatus: null, riderFeeStatus: null,
        channelOutpoints: [],
      },
      timeline: [],
    };
    this.store.orders.push(o);
    this.setState(o, "claimed", `${buyer} claimed it live: hold invoice of ${o.amountCkb} CKB (₱${o.pricePhp}) issued for the buyer's hash`);
    return o;
  }

  async pay(id) {
    this.requireReady();
    return this.withLock(id, async () => {
      const o = this.get(id);
      if (["locked", "shipped", "delivered"].includes(o.state)) return o;
      if (o.state !== "claimed") throw new HttpError(409, `order is ${o.state}`);
      let s = await this.refreshFiber(o);
      if (s.inv?.status === "Expired" || s.inv?.status === "Cancelled") {
        this.setState(o, "expired", "invoice expired before payment; nothing was paid");
        throw new HttpError(409, "invoice expired");
      }
      if (s.inv?.status !== "Received" && !["Created", "Inflight"].includes(s.pay?.status)) {
        try {
          const r = await this.node.buyer.call("send_payment", { invoice: o.invoice });
          this.log.info("demo wallet paying", { order: o.id, status: r.status, amountCkb: o.amountCkb });
        } catch (e) {
          if (e.code === "UNREACHABLE") throw new HttpError(503, `demo wallet node unreachable: ${e.rpcMessage}`);
          if (!alreadyExists(e)) {
            o.fiber.payerStatus = "Failed";
            o.fiber.payerError = e.rpcMessage || e.message;
            this.paymentUpdate(o, "buyer");
            throw new HttpError(502, `demo wallet could not pay: ${o.fiber.payerError}`);
          }
        }
      }
      s = await this.waitFor(o, (x) => x.inv?.status === "Received" || x.inv?.status === "Paid" || x.pay?.status === "Failed", "the seller's hold to accept the payment");
      if (s.inv?.status !== "Received" && s.inv?.status !== "Paid") throw new HttpError(502, `payment failed: ${s.pay?.failed_error || "unknown"}`, { order: clone(o) });
      await this.markLocked(o);
      return o;
    });
  }

  async markLocked(o) {
    const tlc = await this.findTlc(o.paymentHash, "Inbound").catch(() => null);
    if (tlc) { this.addOutpoint(o, tlc.outpoint); o.fiber.tlcExpiresAt = new Date(tlc.expiry).toISOString(); }
    o.fiber.lockedAt = nowIso();
    o.fiber.holdExpiresAt = new Date(Date.now() + this.cfg.holdTimeoutSec * 1000).toISOString();
    this.setState(o, "locked", `${o.amountCkb} CKB locked in the seller's hold invoice; the buyer's payment is in flight until delivery`);
  }

  async ship(id, body) {
    this.requireReady();
    return this.withLock(id, async () => {
      const o = this.get(id);
      if (o.state === "shipped" || o.state === "delivered") return o;
      if (o.state !== "locked") throw new HttpError(409, `order is ${o.state}; only locked orders can ship`);
      o.rider = cleanName(body?.rider, "rider");
      let note = `rider ${o.rider} picked up the parcel`;
      if (o.fiber.riderFeeMode === "hold") {
        try {
          await this.lockRiderFee(o);
          note += `; delivery fee ${o.fiber.riderFeeCkb} CKB locked to the rider with the same hash`;
        } catch (e) {
          this.log.warn("rider fee lock failed; falling back to paying after the settle", { order: o.id, error: e.message });
          await this.dropRiderHold(o);
          o.fiber.riderFeeMode = "after";
          note += "; delivery fee will be paid after the settle";
        }
      } else {
        note += "; delivery fee will be paid after the settle";
      }
      this.setState(o, "shipped", note);
      return o;
    });
  }

  async lockRiderFee(o) {
    let inv = await this.node.rider.maybe("get_invoice", { payment_hash: o.paymentHash });
    if (!inv) {
      inv = await this.node.rider.call("new_invoice", {
        amount: toHex(this.riderFee), currency: this.cfg.currency, description: `Pa-Mine ${o.id}: delivery fee for ${o.rider}`,
        expiry: toHex(600), payment_hash: o.paymentHash, hash_algorithm: "sha256", final_expiry_delta: toHex(this.cfg.riderFinalExpiryMs),
      });
    }
    o.fiber.riderInvoice = inv.invoice_address;
    o.fiber.riderFeePaymentHash = o.paymentHash;
    this.store.save();
    if (inv.status !== "Received") {
      // Cap the rider TLC so it always expires before the buyer's TLC into the seller (see config.mjs).
      try { await this.node.seller.call("send_payment", { invoice: inv.invoice_address, tlc_expiry_limit: toHex(this.cfg.riderTlcLimitMs) }); }
      catch (e) { if (!alreadyExists(e)) throw e; }
    }
    const s = await this.waitFor(o, (x) => x.riderInv?.status === "Received" || x.riderPay?.status === "Failed", "the rider's hold to accept the fee");
    if (s.riderInv?.status !== "Received") throw new Error(`rider fee payment failed: ${s.riderPay?.failed_error || "unknown"}`);
    const tlc = await this.findTlc(o.paymentHash, "Outbound").catch(() => null);
    if (tlc) { this.addOutpoint(o, tlc.outpoint); o.fiber.riderTlcExpiresAt = new Date(tlc.expiry).toISOString(); }
    o.fiber.riderFeeLockedAt = nowIso();
  }

  /** Cancel a rider hold (if any) so the seller gets the fee back; used on refusal, timeout and fallback. */
  async dropRiderHold(o) {
    const h = o.fiber.riderFeePaymentHash;
    if (!h || o.fiber.riderFeeMode !== "hold") return;
    const inv = await this.node.rider.maybe("get_invoice", { payment_hash: h }).catch(() => null);
    if (inv && (inv.status === "Open" || inv.status === "Received")) {
      await this.node.rider.call("cancel_invoice", { payment_hash: h });
      if (inv.status === "Received") await this.waitFor(o, (x) => !x.riderPay || x.riderPay.status === "Failed" || x.riderPay.status === "Success", "the rider fee refund to the seller").catch(() => null);
    }
    await this.refreshFiber(o).catch(() => null);
  }

  async deliver(id, body) {
    this.requireReady();
    return this.withLock(id, async () => {
      const o = this.get(id);
      if (o.state === "delivered") return o;
      if (o.state === "locked") throw new HttpError(409, "order is locked but not shipped; ship it first");
      if (o.state !== "shipped") throw new HttpError(409, `order is ${o.state}`);
      const pre = normHex32(body?.preimage);
      if (!pre) throw new HttpError(400, "preimage must be 32 bytes hex");
      if (sha256Hex(pre) !== o.paymentHash) {
        this.log.warn("preimage does not match; nothing settled", { order: o.id });
        throw new HttpError(400, "preimage does not match this order's payment hash; nothing was settled");
      }
      const f = o.fiber;
      // 1) Rider leg first: the rider node settles its hold with the secret and the seller learns it, as in a route.
      if (f.riderFeeMode === "hold" && f.riderFeePaymentHash) {
        try {
          const s = await this.refreshFiber(o);
          if (s.riderInv?.status === "Received") await this.node.rider.call("settle_invoice", { payment_hash: f.riderFeePaymentHash, payment_preimage: pre });
          else if (s.riderInv?.status !== "Paid") throw new Error(`rider invoice is ${s.riderInv?.status ?? "missing"}`);
          const r = await this.waitFor(o, (x) => x.riderPay?.status === "Success" || x.riderPay?.status === "Failed", "the rider fee to settle");
          if (r.riderPay.status !== "Success") throw new Error(`rider fee payment ${r.riderPay.status}: ${r.riderPay.failed_error}`);
          f.riderPaidAt = nowIso();
        } catch (e) {
          this.log.error("rider settle failed; paying the fee after the settle instead", { order: o.id, error: e.message });
          await this.dropRiderHold(o).catch(() => null);
          f.riderFeeMode = "after";
          f.riderFeePaymentHash = null;
          f.riderInvoice = null;
          f.riderInvoiceStatus = null;
          f.riderFeeStatus = null;
        }
      }
      // 2) Seller leg: settle the buyer's payment.
      let s = await this.refreshFiber(o);
      if (s.inv?.status === "Received") {
        await this.settleSeller(o, pre);
      } else if (s.inv?.status !== "Paid") {
        throw new HttpError(409, `seller invoice is ${s.inv?.status ?? "missing"}; cannot settle`, { order: clone(o) });
      }
      s = await this.waitFor(o, (x) => x.inv?.status === "Paid" && (!x.pay || x.pay.status === "Success"), "the buyer's payment to settle");
      f.settleAt = nowIso();
      o.preimage = pre; // revealed by the settle anyway; lets replays render the delivery QR
      // 3) Fallback: pay the rider a normal invoice now.
      if (f.riderFeeMode === "after" && f.riderFeeStatus !== "Success") await this.payRiderFeeAfter(o).catch((e) => this.log.error("rider fee payment failed; will retry", { order: o.id, error: e.message }));
      const riderNote = f.riderFeeStatus === "Success" ? `rider ${o.rider} paid ${f.riderFeeCkb} CKB` : `rider fee pending (${f.riderFeeStatus ?? "not sent"})`;
      this.setState(o, "delivered", `secret scanned at the door and verified; seller paid ${o.amountCkb} CKB; ${riderNote}`);
      return o;
    });
  }

  async payRiderFeeAfter(o) {
    const f = o.fiber;
    f.riderFeeAttempts = (f.riderFeeAttempts ?? 0) + 1;
    f.riderFeeLastAttemptAt = nowIso();
    const inv = await this.node.rider.call("new_invoice", {
      amount: toHex(this.riderFee), currency: this.cfg.currency, description: `Pa-Mine ${o.id}: delivery fee for ${o.rider}`,
      expiry: toHex(600), hash_algorithm: "sha256",
    });
    f.riderInvoice = inv.invoice_address;
    f.riderFeePaymentHash = inv.invoice.data.payment_hash;
    this.store.save();
    await this.node.seller.call("send_payment", { invoice: inv.invoice_address });
    const r = await this.waitFor(o, (x) => x.riderPay?.status === "Success" || x.riderPay?.status === "Failed", "the rider fee payment");
    if (r.riderPay.status !== "Success") throw new Error(`rider fee ${r.riderPay.status}: ${r.riderPay.failed_error}`);
    const ch = this.channels.find((c) => c.from === "seller" && c.to === "rider");
    if (ch) this.addOutpoint(o, ch.outpoint);
    f.riderPaidAt = nowIso();
    if (o.state === "delivered") this.store.save();
  }

  async refuse(id, body) {
    this.requireReady();
    return this.withLock(id, async () => {
      const o = this.get(id);
      if (o.state === "refused") return o;
      if (!ACTIVE.has(o.state)) throw new HttpError(409, `order is ${o.state}`);
      const reason = cleanName(body?.reason, "");
      await this.cancelAll(o, "refused", `buyer refused at the door${reason ? ` (${reason})` : ""}: hold cancelled, buyer refunded`);
      return o;
    });
  }

  async cancelAll(o, finalState, note) {
    const wasLocked = o.state !== "claimed";
    let s = await this.refreshFiber(o);
    if (s.inv?.status === "Paid") throw new HttpError(409, "the seller invoice is already settled; cannot refund", { order: clone(o) });
    // Rider hold first: once the seller gives up its incoming payment, a still-open rider hold is the seller's risk.
    await this.dropRiderHold(o).catch((e) => this.log.warn("rider hold cancel failed; refunding the buyer anyway", { order: o.id, error: e.message }));
    if (s.inv && (s.inv.status === "Open" || s.inv.status === "Received")) await this.node.seller.call("cancel_invoice", { payment_hash: o.paymentHash });
    if (wasLocked) s = await this.waitFor(o, (x) => !x.pay || x.pay.status === "Failed" || x.pay.status === "Success", "the buyer refund");
    if (s.pay?.status === "Success") throw new HttpError(409, "the buyer payment succeeded; cannot refund", { order: clone(o) });
    o.fiber.refundedAt = wasLocked ? nowIso() : null;
    this.setState(o, finalState, note);
  }

  // ---------- upkeep of a public demo ----------

  /** A delivered order whose rider fee is still being retried (after mode). */
  feePending(o) {
    return o.state === "delivered" && o.fiber.riderFeeMode === "after" && o.fiber.riderFeeStatus !== "Success" && (o.fiber.riderFeeAttempts ?? 0) < 5;
  }

  /** Starts the stall over once every item is sold (or the order list got long) and nothing is open. */
  async maintainCatalog() {
    const orders = this.store.orders;
    if (!this.ready || !orders.length || orders.some((o) => ACTIVE.has(o.state) || this.feePending(o))) return;
    const soldOut = CATALOG.every((it) => orders.findLast((o) => o.itemId === it.id)?.state === "delivered");
    const newest = Math.max(...orders.map((o) => Date.parse(o.updatedAt) || 0));
    if (soldOut && Date.now() - newest >= this.cfg.catalogResetDelaySec * 1000) this.resetCatalog("every item is sold");
    else if (orders.length > this.cfg.maxStoredOrders) this.resetCatalog(`more than ${this.cfg.maxStoredOrders} stored orders`);
  }

  /** Archives all orders next to the store (data/archive/) and empties the order list; order ids keep counting. */
  resetCatalog(reason) {
    const orders = this.store.data.orders;
    const dir = path.join(path.dirname(this.cfg.dataFile), "archive");
    const file = path.join(dir, `orders-${nowIso().replace(/[:.]/g, "-")}.json`);
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ reason, at: nowIso(), orders }, null, 1));
    } catch (e) {
      this.log.error("catalog reset skipped: archive not written", { error: e.message });
      return;
    }
    this.store.data.orders = [];
    this.store.save();
    this.lastReset = { at: nowIso(), reason, archived: orders.length };
    this.log.info("catalog reset", { reason, archived: orders.length, file: path.basename(file) });
    this.bus.publish("catalog.reset", null, this.lastReset);
  }

  /** Moves liquidity back when the buyer's channel (or the seller's balance on the rider channel) runs low. */
  async autoRebalance() {
    if (!this.ready || this.rebalancing || Date.now() < this.rebalanceBackoffUntil) return;
    // Channel balances as the seller sees them: balances.seller is its own, balances.<peer> the peer's.
    const buyerLeg = this.channels.find((c) => c.from === "buyer" && c.to === "seller");
    const riderLeg = this.channels.find((c) => c.from === "seller" && c.to === "rider");
    let to = null;
    if (buyerLeg && buyerLeg.balances.buyer < this.cfg.rebalanceBuyerLowCkb && buyerLeg.balances.seller >= 2) to = "buyer";
    else if (riderLeg && riderLeg.balances.seller < this.cfg.rebalanceRiderLowCkb && riderLeg.balances.rider >= 2) to = "seller";
    if (!to) return;
    this.rebalancing = true;
    try {
      const r = await rebalance(this.node, { to, share: 0.5, currency: this.cfg.currency });
      if (r.status === "Success") {
        this.lastRebalance = { at: nowIso(), ...r };
        this.log.info("rebalanced", { from: r.from, to: r.to, ckb: r.ckb });
      } else {
        this.rebalanceBackoffUntil = Date.now() + 5 * 60_000;
        if (r.status !== "skipped") this.lastRebalance = { at: nowIso(), ...r };
        this.log.warn("rebalance did not move CKB; retry in 5 min", { from: r.from, to: r.to, status: r.status, error: r.error });
      }
    } catch (e) {
      this.rebalanceBackoffUntil = Date.now() + 5 * 60_000;
      this.lastRebalance = { at: nowIso(), to, status: "error", error: e.message };
      this.log.warn("rebalance failed; retry in 5 min", { to, error: e.message });
    } finally {
      this.rebalancing = false;
    }
  }

  // ---------- background poller ----------

  async pollOrders() {
    if (!this.ready) return;
    const now = Date.now();
    for (const o of this.store.orders) {
      const f = o.fiber;
      const riderFeeDue = o.state === "delivered" && f.riderFeeMode === "after" && f.riderFeeStatus !== "Success"
        && (f.riderFeeAttempts ?? 0) < 5 && now - Date.parse(f.riderFeeLastAttemptAt ?? 0) > 30000;
      if (!ACTIVE.has(o.state) && !riderFeeDue) continue;
      if (this.locks.has(o.id)) continue; // an API call is working on it
      await this.withLock(o.id, async () => {
        if (riderFeeDue) {
          this.log.info("retrying rider fee", { order: o.id, attempt: (f.riderFeeAttempts ?? 0) + 1 });
          await this.payRiderFeeAfter(o).catch((e) => this.log.warn("rider fee retry failed", { order: o.id, error: e.message }));
          return;
        }
        const s = await this.refreshFiber(o);
        const inv = s.inv?.status;
        if (o.state === "claimed") {
          if (inv === "Received") await this.markLocked(o); // paid by the demo wallet or by any outside Fiber wallet
          else if (inv === "Expired" || inv === "Cancelled") this.setState(o, "expired", "claim not paid before the invoice expired");
          return;
        }
        // locked / shipped
        if (inv === "Cancelled" || inv === "Expired") {
          await this.dropRiderHold(o).catch(() => null);
          o.fiber.refundedAt = nowIso();
          this.setState(o, "expired", `seller invoice is ${inv} on the node; buyer refunded`);
          return;
        }
        if (inv === "Paid") {
          // The seller node settled the hold by itself: it learned the secret from its own payment to the rider
          // (same hash), like a hop of a route. Happens when the rider settles while the hub is not looking.
          this.log.warn("recovering: seller invoice already settled on the node", { order: o.id });
          await this.finishRecovered(o, s);
          return;
        }
        if (o.state === "shipped" && f.riderFeeMode === "hold" && s.riderPay?.status === "Success" && inv === "Received" && s.riderPay.payment_preimage) {
          // Recovery: the rider settled but the seller did not (e.g. a hub restart in between). The seller knows the secret now.
          this.log.warn("recovering: rider settled, settling the seller invoice", { order: o.id });
          const pre = normHex32(s.riderPay.payment_preimage);
          if (pre && sha256Hex(pre) === o.paymentHash) {
            await this.settleSeller(o, pre);
            await this.finishRecovered(o, await this.waitFor(o, (x) => x.inv?.status === "Paid", "recovery settle"));
          }
          return;
        }
        if (f.holdExpiresAt && now > Date.parse(f.holdExpiresAt)) {
          await this.cancelAll(o, "expired", `not delivered within ${Math.round(this.cfg.holdTimeoutSec / 60)} min: hold cancelled, buyer refunded`);
        }
      }).catch((e) => this.log.warn("poll failed", { order: o.id, error: e.message }));
    }
  }

  /** Mark an order delivered whose seller invoice is already Paid on the node (found by the poller). */
  async finishRecovered(o, s) {
    const f = o.fiber;
    const pre = [s.riderPay?.payment_preimage, s.pay?.payment_preimage].map(normHex32).find((p) => p && sha256Hex(p) === o.paymentHash);
    if (pre) o.preimage = pre;
    if (s.pay && s.pay.status !== "Success") await this.waitFor(o, (x) => !x.pay || x.pay.status === "Success", "the buyer's payment to settle", 5000).catch(() => null);
    f.settleAt ??= nowIso();
    if (f.riderFeeStatus === "Success") f.riderPaidAt ??= nowIso();
    const riderNote = f.riderFeeStatus === "Success" ? `rider ${o.rider} paid ${f.riderFeeCkb} CKB` : `rider fee pending (${f.riderFeeStatus ?? "not sent"})`;
    this.setState(o, "delivered", `settled while the hub was away; seller paid ${o.amountCkb} CKB; ${riderNote}`);
  }

  /** settle_invoice on the seller node. The node may have settled it already (it learns the secret from the rider leg). */
  async settleSeller(o, pre) {
    try {
      await this.node.seller.call("settle_invoice", { payment_hash: o.paymentHash, payment_preimage: pre });
    } catch (e) {
      const inv = await this.node.seller.maybe("get_invoice", { payment_hash: o.paymentHash }).catch(() => null);
      if (inv?.status !== "Paid") throw e;
      this.log.info("seller invoice was already settled by the node", { order: o.id });
    }
  }
}
