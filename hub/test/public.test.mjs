// Tests of the public-demo hardening: CORS allow-list, per-IP limits, health, malformed requests, catalog reset.
// Needs no channels and moves no CKB: the hub only reads the three nodes (node_info, list_channels), so they must run.
// Usage: node --test test/public.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { startHub } from "../server.mjs";
import { Engine, HttpError } from "../lib/engine.mjs";
import { EventBus } from "../lib/events.mjs";
import { JsonStore } from "../lib/store.mjs";
import { CATALOG } from "../lib/catalog.mjs";
import { OriginPolicy, RateLimiter } from "../lib/guard.mjs";
import { loadConfig } from "../lib/config.mjs";
import { LiveAdapter } from "../../web/js/adapters/live.js";
import { createLogger } from "../lib/log.mjs";

const quiet = createLogger("error");
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), "pamine-public-"));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const GITHUB = "https://replaycourt.github.io";
const start = (over = {}) => startHub({
  port: 0, dataFile: path.join(tmp, `store-${Math.random().toString(36).slice(2)}.json`), public: true,
  corsOrigins: [GITHUB], trustProxy: true, rateApiPerMin: 0, rateOrdersPer10Min: 0, rateStreamsPerMin: 0, maxStreamsPerIp: 0, ...over,
}, { log: quiet });
const ready = async (hub) => { await hub.ready; return hub; };
const get = (hub, p, headers = {}) => fetch(hub.url + p, { headers });

test("RateLimiter: window, retry-after, off", () => {
  const r = new RateLimiter({ max: 2, windowMs: 1000 });
  assert.equal(r.hit("a", 0), 0);
  assert.equal(r.hit("a", 100), 0);
  assert.equal(r.hit("a", 200), 1);
  assert.equal(r.hit("b", 200), 0);
  assert.equal(r.hit("a", 1000), 0); // the first hit left the window
  assert.equal(new RateLimiter({ max: 0, windowMs: 1000 }).hit("a"), 0);
});

test("OriginPolicy: list, loopback, origins file, open", () => {
  const file = path.join(tmp, "origins.txt");
  const p = new OriginPolicy({ origins: [GITHUB], file });
  assert.ok(p.allows(undefined));
  assert.ok(p.allows(GITHUB));
  assert.ok(p.allows("http://127.0.0.1:8790"));
  assert.ok(!p.allows("https://evil.example", 5_000));
  assert.ok(!p.allows("https://abc.trycloudflare.com", 10_000));
  fs.writeFileSync(file, "https://abc.trycloudflare.com\n");
  assert.ok(p.allows("https://abc.trycloudflare.com", 20_000));
  assert.ok(!p.allows("https://abc.trycloudflare.com.evil.example", 20_000));
  assert.equal(p.headers("https://evil.example")["access-control-allow-origin"], undefined);
  assert.equal(new OriginPolicy({ origins: ["*"] }).headers("https://x.example")["access-control-allow-origin"], "*");
});

test("CORS: a foreign origin is refused, a listed one is echoed, the tunnel origin comes from the file", async () => {
  const file = path.join(tmp, "tunnel.txt");
  const hub = await ready(await start({ originsFile: file }));
  try {
    assert.equal((await get(hub, "/api/catalog")).status, 200);
    let r = await get(hub, "/api/catalog", { origin: GITHUB });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("access-control-allow-origin"), GITHUB);
    r = await get(hub, "/api/catalog", { origin: "https://evil.example" });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    r = await fetch(hub.url + "/api/orders", { method: "POST", headers: { origin: "https://evil.example", "content-type": "text/plain" }, body: "{}" });
    assert.equal(r.status, 403);
    r = await fetch(hub.url + "/api/orders", { method: "OPTIONS", headers: { origin: "https://evil.example", "access-control-request-method": "POST" } });
    assert.equal(r.status, 403);
    r = await fetch(hub.url + "/api/orders", { method: "OPTIONS", headers: { origin: GITHUB, "access-control-request-method": "POST" } });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get("access-control-allow-origin"), GITHUB);
    const tunnel = "https://demo-name.trycloudflare.com";
    assert.equal((await get(hub, "/api/catalog", { origin: tunnel })).status, 403);
    fs.writeFileSync(file, tunnel + "\n");
    await new Promise((res) => setTimeout(res, 2100)); // the file is re-read every 2 s
    assert.equal((await get(hub, "/api/catalog", { origin: tunnel })).status, 200);
  } finally { await hub.close(); }
});

test("rate limits per client IP: api, new orders, event streams", async () => {
  const hub = await ready(await start({ rateApiPerMin: 5, rateOrdersPer10Min: 2, rateStreamsPerMin: 20, maxStreamsPerIp: 2 }));
  const as = (ip) => ({ "cf-connecting-ip": ip });
  try {
    for (let i = 0; i < 5; i++) assert.equal((await get(hub, "/api/catalog", as("203.0.113.1"))).status, 200);
    const r = await get(hub, "/api/catalog", as("203.0.113.1"));
    assert.equal(r.status, 429);
    assert.ok(Number(r.headers.get("retry-after")) >= 1);
    assert.equal((await get(hub, "/api/catalog", as("203.0.113.2"))).status, 200, "another client is not affected");
    assert.notEqual((await get(hub, "/api/health", as("203.0.113.1"))).status, 429, "health has its own budget");
    const post = (ip) => fetch(hub.url + "/api/orders", { method: "POST", headers: { ...as(ip), "content-type": "application/json" }, body: "{}" });
    assert.equal((await post("203.0.113.3")).status, 400);
    assert.equal((await post("203.0.113.3")).status, 400);
    assert.equal((await post("203.0.113.3")).status, 429, "third new order in 10 minutes");
    const ctl = [new AbortController(), new AbortController(), new AbortController()];
    const open = ctl.map((c) => fetch(hub.url + "/api/events", { headers: as("203.0.113.4"), signal: c.signal }));
    assert.equal((await open[0]).status, 200);
    assert.equal((await open[1]).status, 200);
    assert.equal((await open[2]).status, 429, "third open stream");
    ctl[0].abort();
    await new Promise((res) => setTimeout(res, 200));
    const again = new AbortController();
    assert.equal((await fetch(hub.url + "/api/events", { headers: as("203.0.113.4"), signal: again.signal })).status, 200, "a closed stream frees its slot");
    ctl.forEach((c) => c.abort()); again.abort();
  } finally { await hub.close(); }
});

test("health: 503 with a reason until both channels are ready; shape has no secrets", async () => {
  const hub = await ready(await start());
  try {
    await hub.engine.refreshBalances(true);
    const r = await get(hub, "/api/health");
    const h = await r.json();
    assert.equal(r.status, h.ok ? 200 : 503);
    assert.deepEqual(Object.keys(h.nodes).sort(), ["buyer", "rider", "seller"]);
    assert.ok("channels" in h && "activeOrders" in h && "uptimeSec" in h);
    assert.doesNotMatch(JSON.stringify(h), /127\.0\.0\.1|password|secret|preimage/i);
  } finally { await hub.close(); }
});

test("malformed requests do not take the hub down; nothing outside web/ is served", async () => {
  const hub = await ready(await start());
  try {
    assert.equal((await get(hub, "/%E0%A4%A")).status, 404);
    assert.equal((await get(hub, "/%00")).status, 404);
    assert.equal((await get(hub, "/..%2f..%2fREADME.md")).status, 404);
    assert.equal((await get(hub, "/%2e%2e/hub/server.mjs")).status, 404);
    assert.equal((await get(hub, "/api/nope")).status, 404);
    assert.equal((await fetch(hub.url + "/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: "{not json" })).status, 400);
    assert.equal((await fetch(hub.url + "/api/orders", { method: "POST", body: "x".repeat(70_000) })).status, 413);
    const r = await get(hub, "/index.html");
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await get(hub, "/api/catalog")).status, 200, "still alive");
  } finally { await hub.close(); }
});

function engineWith(over = {}) {
  const cfg = loadConfig({ dataFile: path.join(tmp, `engine-${Math.random().toString(36).slice(2)}.json`), public: true, oneOrderPerItem: true, catalogReset: true, catalogResetDelaySec: 30, ...over });
  const store = new JsonStore(cfg.dataFile, quiet).load();
  const bus = new EventBus({ log: quiet });
  const events = [];
  bus.onEvent((ev) => events.push(ev));
  const engine = new Engine(cfg, { store, bus, log: quiet });
  engine.ready = true;
  return { cfg, store, bus, engine, events, done: () => { bus.close(); } };
}
const order = (item, state, updatedAt) => ({ id: `PM-${Math.random()}`, itemId: item.id, state, updatedAt, createdAt: updatedAt, fiber: {}, timeline: [] });
const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

test("catalog reset: only when every item is sold, nothing is open and the pause is over", async () => {
  const { store, engine, events, cfg, done } = engineWith();
  try {
    store.orders.push(...CATALOG.slice(0, 5).map((it) => order(it, "delivered", minutesAgo(5))));
    await engine.maintainCatalog();
    assert.equal(store.orders.length, 5, "one item is still for sale");
    store.orders.push(order(CATALOG[5], "locked", minutesAgo(5)));
    await engine.maintainCatalog();
    assert.equal(store.orders.length, 6, "an open order blocks the reset");
    store.orders[5].state = "delivered";
    store.orders[5].updatedAt = new Date().toISOString();
    await engine.maintainCatalog();
    assert.equal(store.orders.length, 6, "the sold-out stall stays visible for a while");
    store.orders[5].updatedAt = minutesAgo(5);
    await engine.maintainCatalog();
    assert.equal(store.orders.length, 0);
    assert.equal(events.at(-1).type, "catalog.reset");
    const dir = path.join(path.dirname(cfg.dataFile), "archive");
    const files = fs.readdirSync(dir).filter((f) => f.startsWith("orders-"));
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, files[0]), "utf8")).orders.length, 6);
  } finally { done(); }
});

test("catalog reset: a refused or expired last order means the item is for sale again, so no reset", async () => {
  const { store, engine, done } = engineWith();
  try {
    store.orders.push(...CATALOG.map((it, i) => order(it, i === 0 ? "refused" : "delivered", minutesAgo(5))));
    await engine.maintainCatalog();
    assert.equal(store.orders.length, 6);
  } finally { done(); }
});

test("one order per item in public mode: claimed and sold items answer 409", async () => {
  const { store, engine, done } = engineWith();
  try {
    store.orders.push(order(CATALOG[0], "locked", minutesAgo(1)), order(CATALOG[1], "delivered", minutesAgo(1)));
    const hash = "0x" + "11".repeat(32);
    await assert.rejects(engine.createOrder({ itemId: CATALOG[0].id, buyer: "x", paymentHash: hash }), (e) => e instanceof HttpError && e.status === 409 && /already claimed/.test(e.message));
    await assert.rejects(engine.createOrder({ itemId: CATALOG[1].id, buyer: "x", paymentHash: hash }), (e) => e instanceof HttpError && e.status === 409 && /already sold/.test(e.message));
  } finally { done(); }
});

test("public mode defaults", () => {
  const keep = process.env.HUB_PUBLIC;
  try {
    process.env.HUB_PUBLIC = "1";
    const c = loadConfig();
    assert.deepEqual([c.maxActiveOrders, c.holdTimeoutSec, c.rateApiPerMin, c.rateOrdersPer10Min], [5, 600, 30, 6]);
    assert.deepEqual(c.corsOrigins, [GITHUB]);
    assert.ok(c.catalogReset && c.rebalance && c.oneOrderPerItem && c.trustProxy);
    delete process.env.HUB_PUBLIC;
    const d = loadConfig();
    assert.deepEqual(d.corsOrigins, ["*"]);
    assert.ok(!d.catalogReset && !d.rebalance && !d.oneOrderPerItem && d.rateApiPerMin === 0);
  } finally { if (keep === undefined) delete process.env.HUB_PUBLIC; else process.env.HUB_PUBLIC = keep; }
});

function fakeNodes(sellerLocalCkb, calls) {
  const info = { buyer: { pubkey: "02" + "b".repeat(64) }, seller: { pubkey: "03" + "5".repeat(64) }, rider: { pubkey: "02" + "7".repeat(64) } };
  const node = (role) => ({
    call: async (method, params) => {
      calls.push({ role, method, params });
      if (method === "node_info") return info[role];
      if (method === "list_channels") return { channels: [{ state: { state_name: "ChannelReady" }, local_balance: "0x" + BigInt(sellerLocalCkb * 1e8).toString(16) }] };
      if (method === "new_invoice") return { invoice_address: "fibt1fake" };
      if (method === "send_payment") return { status: "Success", payment_hash: "0x" + "ab".repeat(32) };
      throw new Error(`unexpected ${method}`);
    },
  });
  return { buyer: node("buyer"), seller: node("seller"), rider: node("rider") };
}

test("rebalance: the seller pays half of its balance back when the buyer channel is low, and only then", async () => {
  const { engine, done } = engineWith({ rebalance: true });
  try {
    const calls = [];
    engine.node = fakeNodes(800, calls);
    engine.channels = [{ from: "buyer", to: "seller", balances: { seller: 800, buyer: 1500 } }, { from: "seller", to: "rider", balances: { seller: 900, rider: 0 } }];
    await engine.autoRebalance();
    assert.equal(calls.length, 0, "buyer has 1500 CKB: nothing to do");
    engine.channels[0].balances = { seller: 800, buyer: 500 };
    await engine.autoRebalance();
    const inv = calls.find((c) => c.method === "new_invoice");
    assert.equal(inv.role, "buyer");
    assert.equal(BigInt(inv.params.amount), 400n * 100_000_000n);
    assert.equal(calls.find((c) => c.method === "send_payment").role, "seller");
    assert.equal(engine.lastRebalance.status, "Success");
  } finally { done(); }
});

test("rebalance: nothing to move (seller has no balance) does nothing", async () => {
  const { engine, done } = engineWith({ rebalance: true });
  try {
    const calls = [];
    engine.node = fakeNodes(0, calls);
    engine.channels = [{ from: "buyer", to: "seller", balances: { seller: 0, buyer: 100 } }];
    await engine.autoRebalance();
    assert.equal(calls.length, 0);
  } finally { done(); }
});

test("event polling: the same events as the stream, from the number that /api/state reports; rate limited", async () => {
  const hub = await ready(await start({ ratePollPerMin: 4 }));
  try {
    const state = await (await get(hub, "/api/state")).json();
    assert.equal(typeof state.hub.eventSeq, "number");
    const idle = await (await get(hub, `/api/events/poll?since=${state.hub.eventSeq}`)).json();
    assert.deepEqual(idle.events, []);
    hub.engine.bus.publish("order.locked", "PM-9", { id: "PM-9" });
    hub.engine.bus.publish("order.shipped", "PM-9", { id: "PM-9" });
    const r = await (await get(hub, `/api/events/poll?since=${idle.seq}`)).json();
    assert.deepEqual(r.events.map((e) => e.ev.type), ["order.locked", "order.shipped"]);
    assert.equal(r.seq, idle.seq + 2);
    const first = await (await get(hub, "/api/events/poll")).json();
    assert.deepEqual(first.events, [], "without since a client only learns the current number");
    assert.equal((await get(hub, "/api/events/poll")).status, 200, "fourth call");
    assert.equal((await get(hub, "/api/events/poll")).status, 429, "fifth call within a minute");
  } finally { await hub.close(); }
});

test("LiveAdapter in polling mode gets events and restarts on catalog.reset", async () => {
  const hub = await ready(await start());
  const adapter = new LiveAdapter({ hub: hub.url, poll: true });
  const seen = [];
  adapter.on("event", (ev) => seen.push(ev.type));
  let resets = 0;
  adapter.on("reset", () => { resets++; });
  try {
    await adapter.start();
    assert.equal(resets, 1);
    hub.engine.bus.publish("order.locked", "PM-9", { id: "PM-9", state: "locked" });
    for (let i = 0; i < 40 && !seen.includes("order.locked"); i++) await new Promise((res) => setTimeout(res, 100));
    assert.deepEqual(seen, ["order.locked"]);
    hub.engine.bus.publish("catalog.reset", null, { archived: 1 });
    for (let i = 0; i < 50 && resets < 2; i++) await new Promise((res) => setTimeout(res, 100));
    assert.equal(resets, 2, "the adapter loaded the state again");
    assert.deepEqual(seen, ["order.locked"], "catalog.reset is not passed on as an order event");
  } finally { adapter.stop(); await hub.close(); }
});
