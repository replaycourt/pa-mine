// End-to-end test of the hub against the live Fiber testnet nodes, driven only through the HTTP API.
//   A: claim -> pay -> ship -> deliver (wrong secret first, then the right one)
//   B: claim -> pay -> refuse
//   C: claim -> pay -> ship -> refuse (the rider's fee hold is cancelled too)
//   E: claim -> pay -> ship -> hold timeout -> expired (second in-process hub with a 4 s hold timeout)
//   F: hub restart with three shipped orders; one is delivered through the restarted hub. The rider settles the other
//      two directly while the hub is down: for one the seller node settles the buyer's hold by itself (it learned the
//      secret from the rider leg), for the other the restarted hub's poller settles the seller. Both end delivered.
//   plus input validation and idempotency checks.
// Asserts the final Fiber states on all three nodes (direct RPC) and the exact channel balance changes.
// Usage: node test/e2e.mjs            (starts a hub in-process on a free port with a fresh store in data/)
//        HUB_URL=http://127.0.0.1:8790 node test/e2e.mjs   (tests an already running hub)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { startHub } from "../server.mjs";
import { FiberRpc } from "../lib/fiber.mjs";
import { loadConfig } from "../lib/config.mjs";
import { createLogger } from "../lib/log.mjs";

const cfg = loadConfig();
const rpc = { buyer: new FiberRpc("buyer", cfg.nodes.buyer.rpc), seller: new FiberRpc("seller", cfg.nodes.seller.rpc), rider: new FiberRpc("rider", cfg.nodes.rider.rpc) };
const t0 = Date.now();
const say = (...a) => console.log(`TEST +${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a);
const results = [];
let failures = 0;

async function check(name, fn) {
  const t = Date.now();
  try { const v = await fn(); results.push({ name, ok: true, ms: Date.now() - t }); say("ok  ", name, `(${Date.now() - t} ms)`); return v; }
  catch (e) { failures++; results.push({ name, ok: false, error: e.message }); say("FAIL", name, "-", e.message); throw e; }
}

function secret() {
  const pre = crypto.randomBytes(32);
  return { preimage: "0x" + pre.toString("hex"), hash: "0x" + crypto.createHash("sha256").update(pre).digest("hex") };
}

async function api(base, method, path, body) {
  const res = await fetch(base + path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => null);
  return { status: res.status, body: j };
}

/** Sum of local balances (shannons) over ready CKB channels of a node. */
async function channelSum(role) {
  const chs = (await rpc[role].call("list_channels", {})).channels.filter((c) => c.state.state_name === "ChannelReady" && !c.funding_udt_type_script);
  return chs.reduce((s, c) => s + BigInt(c.local_balance), 0n);
}
const sums = async () => ({ buyer: await channelSum("buyer"), seller: await channelSum("seller"), rider: await channelSum("rider") });
const ckb = (v) => Number(v) / 1e8;

/** Collect SSE events from the hub. */
function subscribe(base) {
  const events = [];
  const ctl = new AbortController();
  (async () => {
    const res = await fetch(base + "/api/events", { signal: ctl.signal });
    const dec = new TextDecoder();
    let buf = "";
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const frame = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = frame.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("\n");
        if (data) events.push(JSON.parse(data));
      }
    }
  })().catch(() => {});
  return { events, close: () => ctl.abort() };
}

async function waitPayment(role, hash, want, ms = 15000) {
  const t = Date.now();
  let p;
  while (Date.now() - t < ms) {
    p = await rpc[role].maybe("get_payment", { payment_hash: hash });
    if (p && want.includes(p.status)) return p;
    await new Promise((r) => setTimeout(r, 200));
  }
  return p;
}

(async () => {
  let hub = null;
  let base = process.env.HUB_URL;
  const tmpStores = [];
  const tmpHub = (over) => {
    const dataFile = over.dataFile ?? `${cfg.dataFile.replace(/store\.json$/, "")}e2e-${Date.now()}-${tmpStores.length}.json`;
    if (!tmpStores.includes(dataFile)) tmpStores.push(dataFile);
    return startHub({ port: 0, dataFile, serveWeb: false, ...over }, { log: createLogger(process.env.E2E_HUB_LOG ?? "warn") });
  };
  if (!base) {
    hub = await tmpHub({});
    await hub.ready;
    base = hub.url;
  }
  say("hub", base);
  const sse = subscribe(base);
  await new Promise((r) => setTimeout(r, 300));
  try {
    const catalog = (await api(base, "GET", "/api/catalog")).body;
    const state = (await api(base, "GET", "/api/state")).body;
    await check("catalog and state", () => {
      assert.ok(Array.isArray(catalog) && catalog.length >= 6);
      for (const it of catalog) assert.ok(it.id && it.title && it.pricePhp > 0 && it.image && it.seller);
      assert.equal(state.network, "testnet");
      assert.equal(state.rate, 0.1);
      assert.equal(state.riderFeePhp, 60);
      for (const r of ["buyer", "seller", "rider"]) assert.match(state.nodes[r].pubkey, /^0[23][0-9a-f]{64}$/);
    });
    const riderFee = BigInt(Math.round(state.riderFeePhp * state.rate * 1e8));

    // ---------- validation ----------
    await check("validation: bad hash, unknown item, duplicate hash", async () => {
      assert.equal((await api(base, "POST", "/api/orders", { itemId: "retro-tee", buyer: "x", paymentHash: "0x1234" })).status, 400);
      assert.equal((await api(base, "POST", "/api/orders", { itemId: "nope", buyer: "x", paymentHash: secret().hash })).status, 400);
      assert.equal((await api(base, "POST", "/api/orders/PM-0/pay")).status, 404);
    });

    // ---------- A: deliver ----------
    const A = secret();
    const itemA = catalog.find((i) => i.id === "denim-jacket");
    const before = await sums();
    const a = await check("A claim: hold invoice issued", async () => {
      const r = await api(base, "POST", "/api/orders", { itemId: itemA.id, buyer: "e2e-buyer", paymentHash: A.hash });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      assert.equal(r.body.state, "claimed");
      assert.match(r.body.invoice, /^fibt/);
      assert.equal(r.body.amountCkb, itemA.pricePhp * 0.1);
      const inv = await rpc.seller.call("get_invoice", { payment_hash: A.hash });
      assert.equal(inv.status, "Open");
      assert.equal(BigInt(inv.invoice.amount), BigInt(Math.round(r.body.amountCkb * 1e8)));
      assert.ok(inv.invoice.data.attrs.some((x) => x.hash_algorithm === "sha256"));
      assert.equal((await api(base, "POST", "/api/orders", { itemId: "retro-tee", buyer: "x", paymentHash: A.hash })).status, 409);
      return r.body;
    });
    const amountA = BigInt(Math.round(a.amountCkb * 1e8));
    await check("A pay: buyer funds locked (seller Received, payer Inflight)", async () => {
      const r = await api(base, "POST", `/api/orders/${a.id}/pay`, {});
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.state, "locked");
      assert.ok(r.body.fiber.channelOutpoints.length >= 1);
      assert.equal((await rpc.seller.call("get_invoice", { payment_hash: A.hash })).status, "Received");
      assert.equal((await rpc.buyer.call("get_payment", { payment_hash: A.hash })).status, "Inflight");
    });
    await check("A deliver before ship is refused (409)", async () => {
      assert.equal((await api(base, "POST", `/api/orders/${a.id}/deliver`, { preimage: A.preimage })).status, 409);
    });
    await check("A ship: rider fee locked on the rider node with the same hash", async () => {
      const r = await api(base, "POST", `/api/orders/${a.id}/ship`, { rider: "e2e-rider" });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.state, "shipped");
      assert.equal(r.body.rider, "e2e-rider");
      if (r.body.fiber.riderFeeMode === "hold") {
        assert.equal(r.body.fiber.riderFeePaymentHash, A.hash);
        assert.equal((await rpc.rider.call("get_invoice", { payment_hash: A.hash })).status, "Received");
        assert.equal((await rpc.seller.call("get_payment", { payment_hash: A.hash })).status, "Inflight");
        assert.equal(r.body.fiber.channelOutpoints.length, 2);
        // TLC ordering: the rider TLC (capped) expires well before the buyer's TLC into the seller.
        const inExp = Date.parse(r.body.fiber.tlcExpiresAt), outExp = Date.parse(r.body.fiber.riderTlcExpiresAt);
        assert.ok(inExp - Date.parse(r.body.fiber.lockedAt) >= cfg.sellerFinalExpiryMs - 60000, "incoming TLC >= seller final delta");
        assert.ok(outExp - Date.now() <= cfg.riderTlcLimitMs + 60000, "rider TLC capped");
        assert.ok(outExp < inExp, "rider TLC expires first");
        say(`     TLC expiry: buyer->seller in ${((inExp - Date.now()) / 3600000).toFixed(1)} h, seller->rider in ${((outExp - Date.now()) / 3600000).toFixed(1)} h`);
      }
      return r.body;
    });
    await check("A deliver with a wrong secret: 400, nothing settled", async () => {
      const r = await api(base, "POST", `/api/orders/${a.id}/deliver`, { preimage: secret().preimage });
      assert.equal(r.status, 400);
      assert.equal((await api(base, "GET", `/api/orders/${a.id}`)).body.state, "shipped");
      assert.equal((await rpc.seller.call("get_invoice", { payment_hash: A.hash })).status, "Received");
    });
    const aDone = await check("A deliver: seller and rider paid with the one secret", async () => {
      const r = await api(base, "POST", `/api/orders/${a.id}/deliver`, { preimage: A.preimage.slice(2) }); // without 0x also accepted
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.state, "delivered");
      assert.equal(r.body.preimage, A.preimage);
      assert.ok(r.body.fiber.settleAt);
      assert.equal(r.body.fiber.riderFeeStatus, "Success");
      assert.equal((await rpc.seller.call("get_invoice", { payment_hash: A.hash })).status, "Paid");
      const p = await rpc.buyer.call("get_payment", { payment_hash: A.hash });
      assert.equal(p.status, "Success");
      assert.equal(p.payment_preimage, A.preimage);
      const rh = r.body.fiber.riderFeePaymentHash;
      assert.equal((await rpc.rider.call("get_invoice", { payment_hash: rh })).status, "Paid");
      assert.equal((await rpc.seller.call("get_payment", { payment_hash: rh })).status, "Success");
      return r.body;
    });
    await check("A balances: buyer -price, seller +price -fee, rider +fee", async () => {
      const after = await sums();
      assert.equal(after.buyer - before.buyer, -amountA, `buyer delta ${ckb(after.buyer - before.buyer)}`);
      assert.equal(after.seller - before.seller, amountA - riderFee, `seller delta ${ckb(after.seller - before.seller)}`);
      assert.equal(after.rider - before.rider, riderFee, `rider delta ${ckb(after.rider - before.rider)}`);
      say(`     buyer ${ckb(after.buyer - before.buyer)} CKB, seller +${ckb(after.seller - before.seller)} CKB, rider +${ckb(after.rider - before.rider)} CKB`);
    });
    await check("A idempotency: deliver again 200, refuse 409", async () => {
      const r = await api(base, "POST", `/api/orders/${a.id}/deliver`, { preimage: A.preimage });
      assert.equal(r.status, 200);
      assert.equal(r.body.state, "delivered");
      assert.equal((await api(base, "POST", `/api/orders/${a.id}/refuse`, {})).status, 409);
    });

    // ---------- B: refuse after pay ----------
    const B = secret();
    const beforeB = await sums();
    const b = await check("B claim + pay: locked", async () => {
      const r = await api(base, "POST", "/api/orders", { itemId: "floral-dress", buyer: "e2e-buyer", paymentHash: B.hash });
      assert.equal(r.status, 201);
      const p = await api(base, "POST", `/api/orders/${r.body.id}/pay`, {});
      assert.equal(p.body.state, "locked", JSON.stringify(p.body));
      return p.body;
    });
    await check("B refuse: invoice Cancelled, payer Failed, buyer refunded", async () => {
      const r = await api(base, "POST", `/api/orders/${b.id}/refuse`, { reason: "changed mind" });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.state, "refused");
      assert.ok(r.body.fiber.refundedAt);
      assert.equal((await rpc.seller.call("get_invoice", { payment_hash: B.hash })).status, "Cancelled");
      const p = await waitPayment("buyer", B.hash, ["Failed"]);
      assert.equal(p.status, "Failed");
      assert.equal(p.failed_error, "InvoiceCancelled");
      const after = await sums();
      assert.deepEqual(after, beforeB, "balances unchanged after refusal");
      assert.equal((await api(base, "POST", `/api/orders/${b.id}/deliver`, { preimage: B.preimage })).status, 409);
    });

    // ---------- C: refuse after ship (rider hold cancelled too) ----------
    const C = secret();
    const beforeC = await sums();
    const c = await check("C claim + pay + ship", async () => {
      const r = await api(base, "POST", "/api/orders", { itemId: "bucket-hat", buyer: "e2e-buyer", paymentHash: C.hash });
      await api(base, "POST", `/api/orders/${r.body.id}/pay`, {});
      const s = await api(base, "POST", `/api/orders/${r.body.id}/ship`, { rider: "e2e-rider" });
      assert.equal(s.body.state, "shipped", JSON.stringify(s.body));
      return s.body;
    });
    await check("C refuse: both holds cancelled, buyer and seller refunded", async () => {
      const r = await api(base, "POST", `/api/orders/${c.id}/refuse`, {});
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.state, "refused");
      assert.equal((await rpc.seller.call("get_invoice", { payment_hash: C.hash })).status, "Cancelled");
      assert.equal((await waitPayment("buyer", C.hash, ["Failed"])).status, "Failed");
      if (c.fiber.riderFeeMode === "hold") {
        assert.equal((await rpc.rider.call("get_invoice", { payment_hash: C.hash })).status, "Cancelled");
        assert.equal((await waitPayment("seller", C.hash, ["Failed"])).status, "Failed");
      }
      assert.deepEqual(await sums(), beforeC, "balances unchanged after refusal");
    });

    // ---------- events ----------
    const tb = Date.now();
    while (!sse.events.some((e) => e.type === "node.balance") && Date.now() - tb < 8000) await new Promise((r) => setTimeout(r, 200));
    await check("SSE: order events in order, payment updates, node balances", async () => {
      const seq = (id) => sse.events.filter((e) => e.orderId === id && e.type.startsWith("order.")).map((e) => e.type.slice(6));
      assert.deepEqual(seq(a.id), ["claimed", "locked", "shipped", "delivered"]);
      assert.deepEqual(seq(b.id), ["claimed", "locked", "refused"]);
      assert.deepEqual(seq(c.id), ["claimed", "locked", "shipped", "refused"]);
      for (const e of sse.events) { assert.ok(e.type && e.at && e.data, "event shape"); assert.ok(!Number.isNaN(Date.parse(e.at))); }
      const pu = sse.events.filter((e) => e.type === "payment.update" && e.orderId === a.id);
      assert.ok(pu.some((e) => e.data.leg === "buyer" && e.data.payerStatus === "Success"));
      assert.ok(pu.some((e) => e.data.leg === "rider" && e.data.riderFeeStatus === "Success"));
      const delivered = sse.events.find((e) => e.type === "order.delivered" && e.orderId === a.id);
      assert.equal(delivered.data.preimage, A.preimage);
      const nb = sse.events.filter((e) => e.type === "node.balance");
      assert.ok(nb.length >= 1 && nb.every((e) => ["buyer", "seller", "rider"].includes(e.data.role) && typeof e.data.channelCkb === "number"));
      say(`     ${sse.events.length} events: ${[...new Set(sse.events.map((e) => e.type))].join(", ")}`);
    });
    say("A timeline:", aDone.timeline.map((t) => `${t.state}@${t.at.slice(11, 19)}`).join(" -> "));

    // ---------- E: hold timeout (only with an in-process hub) ----------
    if (hub) {
      const hub2 = await tmpHub({ holdTimeoutSec: 4, pollMs: 500 });
      await hub2.ready;
      try {
        const E = secret();
        const beforeE = await sums();
        const e = await check("E claim + pay + ship on a hub with a 4 s hold timeout", async () => {
          const r = await api(hub2.url, "POST", "/api/orders", { itemId: "retro-tee", buyer: "e2e-buyer", paymentHash: E.hash });
          await api(hub2.url, "POST", `/api/orders/${r.body.id}/pay`, {});
          const s = await api(hub2.url, "POST", `/api/orders/${r.body.id}/ship`, { rider: "e2e-rider" });
          assert.equal(s.body.state, "shipped", JSON.stringify(s.body));
          return s.body;
        });
        await check("E hold timeout: expired, both holds cancelled, refunded", async () => {
          let o;
          const t = Date.now();
          do { await new Promise((r) => setTimeout(r, 500)); o = (await api(hub2.url, "GET", `/api/orders/${e.id}`)).body; } while (o.state !== "expired" && Date.now() - t < 20000);
          assert.equal(o.state, "expired");
          assert.ok(o.fiber.refundedAt);
          assert.equal((await rpc.seller.call("get_invoice", { payment_hash: E.hash })).status, "Cancelled");
          assert.equal((await waitPayment("buyer", E.hash, ["Failed"])).status, "Failed");
          if (e.fiber.riderFeeMode === "hold") assert.equal((await rpc.rider.call("get_invoice", { payment_hash: E.hash })).status, "Cancelled");
          assert.deepEqual(await sums(), beforeE, "balances unchanged after expiry");
          say(`     expired ${((Date.parse(o.updatedAt) - Date.parse(o.fiber.lockedAt)) / 1000).toFixed(1)} s after the lock`);
        });
      } finally { await hub2.close(); }

      // ---------- F: restart and recovery ----------
      const fFile = `${cfg.dataFile.replace(/store\.json$/, "")}e2e-${Date.now()}-restart.json`;
      const X = secret(), Y = secret(), Z = secret();
      let hub3 = await tmpHub({ dataFile: fFile, pollMs: 500 });
      await hub3.ready;
      let x, y, z;
      try {
        await check("F three orders shipped, hub stopped", async () => {
          x = (await api(hub3.url, "POST", "/api/orders", { itemId: "retro-tee", buyer: "e2e-buyer", paymentHash: X.hash })).body;
          y = (await api(hub3.url, "POST", "/api/orders", { itemId: "bayong-bag", buyer: "e2e-buyer", paymentHash: Y.hash })).body;
          z = (await api(hub3.url, "POST", "/api/orders", { itemId: "bucket-hat", buyer: "e2e-buyer", paymentHash: Z.hash })).body;
          for (const o of [x, y, z]) {
            await api(hub3.url, "POST", `/api/orders/${o.id}/pay`, {});
            assert.equal((await api(hub3.url, "POST", `/api/orders/${o.id}/ship`, { rider: "e2e-rider" })).body.state, "shipped");
          }
        });
      } finally { await hub3.close(); }
      const riderHeld = y && (await rpc.rider.maybe("get_invoice", { payment_hash: Y.hash }))?.status === "Received";
      if (riderHeld) {
        // The rider scans Z while the hub is down. The seller node learns the secret from its own payment to the
        // rider and settles the buyer's hold by itself (about 20-30 s later in our lab), before the hub is back.
        await rpc.rider.call("settle_invoice", { payment_hash: Z.hash, payment_preimage: Z.preimage });
        const tz = Date.now();
        let zs;
        do { await new Promise((r) => setTimeout(r, 500)); zs = (await rpc.seller.call("get_invoice", { payment_hash: Z.hash })).status; } while (zs !== "Paid" && Date.now() - tz < 90000);
        say(`     seller node settled Z by itself after ${((Date.now() - tz) / 1000).toFixed(1)} s (${zs})`);
        // The rider scans Y just before the hub comes back: the hub settles the seller.
        await rpc.rider.call("settle_invoice", { payment_hash: Y.hash, payment_preimage: Y.preimage });
      }
      hub3 = await tmpHub({ dataFile: fFile, pollMs: 500 });
      await hub3.ready;
      try {
        await check("F after restart: deliver works on the restored order", async () => {
          const r = await api(hub3.url, "POST", `/api/orders/${x.id}/deliver`, { preimage: X.preimage });
          assert.equal(r.body.state, "delivered", JSON.stringify(r.body));
          assert.equal((await rpc.buyer.call("get_payment", { payment_hash: X.hash })).status, "Success");
        });
        await check(riderHeld ? "F recovery: rider settled during the downtime, poller settles the seller" : "F second restored order delivered (after mode: no rider hold to recover)", async () => {
          if (!riderHeld) assert.equal((await api(hub3.url, "POST", `/api/orders/${y.id}/deliver`, { preimage: Y.preimage })).body.state, "delivered");
          let o;
          const t = Date.now();
          do { await new Promise((r) => setTimeout(r, 500)); o = (await api(hub3.url, "GET", `/api/orders/${y.id}`)).body; } while (o.state !== "delivered" && Date.now() - t < 15000);
          assert.equal(o.state, "delivered");
          assert.equal(o.preimage, Y.preimage);
          assert.equal((await rpc.seller.call("get_invoice", { payment_hash: Y.hash })).status, "Paid");
          assert.equal((await rpc.buyer.call("get_payment", { payment_hash: Y.hash })).status, "Success");
        });
        await check(riderHeld ? "F recovery: the seller node settled by itself during the downtime, poller marks it delivered" : "F third restored order delivered", async () => {
          if (!riderHeld) assert.equal((await api(hub3.url, "POST", `/api/orders/${z.id}/deliver`, { preimage: Z.preimage })).body.state, "delivered");
          let o;
          const t = Date.now();
          do { await new Promise((r) => setTimeout(r, 500)); o = (await api(hub3.url, "GET", `/api/orders/${z.id}`)).body; } while (o.state !== "delivered" && Date.now() - t < 15000);
          assert.equal(o.state, "delivered");
          assert.equal(o.preimage, Z.preimage);
          assert.equal((await rpc.seller.call("get_invoice", { payment_hash: Z.hash })).status, "Paid");
          assert.equal((await rpc.buyer.call("get_payment", { payment_hash: Z.hash })).status, "Success");
        });
      } finally { await hub3.close(); }
    }
  } catch (e) {
    if (!failures) { failures++; say("ERROR", e.stack || e.message); }
  } finally {
    sse.close();
    if (hub) await hub.close();
    if (!failures) for (const f of tmpStores) fs.rmSync(f, { force: true });
  }
  const ok = results.filter((r) => r.ok).length;
  say(`${ok}/${results.length} checks passed${failures ? `, ${failures} failed` : ""}`);
  process.exit(failures ? 1 : 0);
})();
