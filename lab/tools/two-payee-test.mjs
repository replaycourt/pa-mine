// Pa-Mine lab test: can one buyer secret release two payees at once?
//   node1 = buyer wallet, node2 = seller, node3 = rider (channels node1 -> node2 and node2 -> node3).
// Results of the run on 10 Dec 2026 are in hub/LAB.md ("The decisive test: one secret, two payees").
// A) Two hold invoices with the SAME payment_hash: one on node2 (seller), one on node3 (rider, routed via node2).
//    node1 pays both; then node2 and node3 settle with the one preimage.
// B) Variant: node1 pays only the seller's hold invoice; node2 itself pays a rider hold invoice with the same hash
//    (rider fee locked at ship time); the rider settles with the preimage, then the seller settles.
// C) A hold that is cancelled while the payer is Inflight (refusal): time until the payer sees Failed, balances.
// D) Invoice expiry: an unpaid hold invoice past its expiry, and a held (Received) one past its expiry.
// E) Refusal in the chained design of B (both holds cancelled).
// Moves a few testnet CKB per test (at most 5 CKB at a time), and all of it comes back or settles within the lab.
// Usage: node tools/two-payee-test.mjs [A,B,C,D,E]
// Writes a JSON record to logs/two-payee-<time>.json. Never reads or prints keys.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { node, rpc, tryRpc, sleep, hex, LAB_DIR, LOGS_DIR } from "./lib.mjs";

const CKB = 100000000n;
const t0 = Date.now();
const rec = { started: new Date().toISOString(), tests: {} };
const log = (...a) => console.log(new Date().toISOString().slice(11, 23), ...a);

function secret() {
  const pre = crypto.randomBytes(32);
  return { preimage: "0x" + pre.toString("hex"), hash: "0x" + crypto.createHash("sha256").update(pre).digest("hex") };
}
const holdInvoice = (n, ckb, hash, desc, expirySec = 600, extra = {}) => rpc(n, "new_invoice", {
  amount: hex(BigInt(Math.round(ckb * 1e8))), currency: "Fibt", description: desc, expiry: hex(expirySec),
  payment_hash: hash, hash_algorithm: "sha256", ...extra });
const invStatus = async (n, hash) => (await tryRpc(n, "get_invoice", { payment_hash: hash })).result?.status ?? "n/a";
const payStatus = async (n, hash) => { const r = await tryRpc(n, "get_payment", { payment_hash: hash });
  return r.ok ? { status: r.result.status, failed_error: r.result.failed_error ?? null, preimage: r.result.payment_preimage ?? null, fee: r.result.fee } : { status: "n/a", error: r.error }; };
async function waitFor(fn, pred, ms = 20000, step = 200) {
  const start = Date.now(); let v;
  while (Date.now() - start < ms) { v = await fn(); if (pred(v)) return { v, ms: Date.now() - start }; await sleep(step); }
  return { v, ms: Date.now() - start, timeout: true };
}
async function balances() {
  const out = {};
  for (const n of [1, 2, 3]) {
    const chs = (await rpc(n, "list_channels", {})).channels.filter((c) => c.state.state_name === "ChannelReady");
    out[node(n).role] = chs.map((c) => ({ ch: c.channel_id.slice(0, 10), peer: c.pubkey.slice(0, 8),
      local: Number(BigInt(c.local_balance)) / 1e8, remote: Number(BigInt(c.remote_balance)) / 1e8,
      offered: Number(BigInt(c.offered_tlc_balance ?? 0)) / 1e8, received: Number(BigInt(c.received_tlc_balance ?? 0)) / 1e8 }));
  }
  return out;
}
async function ensurePeers() {
  const info = {};
  for (const n of [1, 2, 3]) info[n] = await rpc(n, "node_info");
  for (const [a, b] of [[1, 2], [2, 3]]) {
    const peers = await rpc(a, "list_peers");
    if (!peers.peers.some((p) => p.pubkey === info[b].pubkey))
      await rpc(a, "connect_peer", { pubkey: info[b].pubkey, address: node(b).p2p, save: true });
  }
  await sleep(3000);
  return info;
}

async function testA(info) {
  const T = (rec.tests.A_same_hash_two_payees = { steps: [] });
  const step = (name, data) => { T.steps.push({ ms: Date.now() - t0, name, ...data }); log("A", name, JSON.stringify(data)); };
  const s = secret();
  step("balances-before", await balances());
  const invSeller = await holdInvoice(2, 3, s.hash, "pa-mine lab A seller");
  step("seller-hold-invoice", { ok: true, payment_hash: s.hash });
  const r3 = await tryRpc(3, "new_invoice", { amount: hex(CKB), currency: "Fibt", description: "pa-mine lab A rider",
    expiry: hex(600), payment_hash: s.hash, hash_algorithm: "sha256" });
  step("rider-hold-invoice-same-hash", r3.ok ? { ok: true } : { ok: false, error: r3.error });
  // Route check to node3 (via node2) before paying.
  if (r3.ok) {
    const dry = await tryRpc(1, "send_payment", { invoice: r3.result.invoice_address, dry_run: true });
    step("dry-run-to-rider", dry.ok ? { ok: true, status: dry.result.status, fee: dry.result.fee } : { ok: false, error: dry.error });
  }
  const p1 = await tryRpc(1, "send_payment", { invoice: invSeller.invoice_address });
  step("pay-seller", p1.ok ? { ok: true, status: p1.result.status } : { ok: false, error: p1.error });
  const held = await waitFor(() => invStatus(2, s.hash), (v) => v === "Received", 15000);
  step("seller-invoice-held", { status: held.v, ms: held.ms, payer: await payStatus(1, s.hash) });
  let p2 = null;
  if (r3.ok) {
    p2 = await tryRpc(1, "send_payment", { invoice: r3.result.invoice_address });
    step("pay-rider-same-hash", p2.ok ? { ok: true, status: p2.result.status } : { ok: false, error: p2.error });
    if (p2.ok) {
      const h3 = await waitFor(() => invStatus(3, s.hash), (v) => v === "Received", 15000);
      step("rider-invoice-held", { status: h3.v, ms: h3.ms });
    }
  }
  step("balances-while-held", await balances());
  // Settle both with the one preimage: seller first, then rider.
  const st2 = await tryRpc(2, "settle_invoice", { payment_hash: s.hash, payment_preimage: s.preimage });
  step("seller-settle", st2.ok ? { ok: true } : { ok: false, error: st2.error });
  if (r3.ok) {
    const st3 = await tryRpc(3, "settle_invoice", { payment_hash: s.hash, payment_preimage: s.preimage });
    step("rider-settle", st3.ok ? { ok: true } : { ok: false, error: st3.error });
  }
  const fin = await waitFor(() => payStatus(1, s.hash), (v) => v.status === "Success" || v.status === "Failed", 20000);
  await sleep(1500);
  step("final", { payer: fin.v, seller_invoice: await invStatus(2, s.hash), rider_invoice: r3.ok ? await invStatus(3, s.hash) : "n/a" });
  step("balances-after", await balances());
  // Clean up a rider invoice that was never paid.
  if (r3.ok && (await invStatus(3, s.hash)) === "Open") await tryRpc(3, "cancel_invoice", { payment_hash: s.hash });
  T.result = { riderInvoiceSameHash: r3.ok, payerSecondPayment: p2 ? (p2.ok ? "accepted" : p2.error) : "not tried" };
}

async function testB(info) {
  const T = (rec.tests.B_seller_pays_rider_same_hash = { steps: [] });
  const step = (name, data) => { T.steps.push({ ms: Date.now() - t0, name, ...data }); log("B", name, JSON.stringify(data)); };
  const s = secret();
  step("balances-before", await balances());
  const invSeller = await holdInvoice(2, 3, s.hash, "pa-mine lab B seller");
  const p1 = await rpc(1, "send_payment", { invoice: invSeller.invoice_address });
  const held = await waitFor(() => invStatus(2, s.hash), (v) => v === "Received", 15000);
  step("buyer-paid-seller-hold", { payer: p1.status, seller_invoice: held.v, ms: held.ms });
  const r3 = await tryRpc(3, "new_invoice", { amount: hex(CKB), currency: "Fibt", description: "pa-mine lab B rider",
    expiry: hex(600), payment_hash: s.hash, hash_algorithm: "sha256" });
  step("rider-hold-invoice-same-hash", r3.ok ? { ok: true } : { ok: false, error: r3.error });
  let p2 = null;
  if (r3.ok) {
    p2 = await tryRpc(2, "send_payment", { invoice: r3.result.invoice_address });
    step("seller-pays-rider-hold-same-hash", p2.ok ? { ok: true, status: p2.result.status } : { ok: false, error: p2.error });
    if (p2.ok) {
      const h3 = await waitFor(() => invStatus(3, s.hash), (v) => v === "Received", 15000);
      step("rider-invoice-held", { status: h3.v, ms: h3.ms, seller_payment: await payStatus(2, s.hash) });
      step("balances-while-held", await balances());
      const st3 = await tryRpc(3, "settle_invoice", { payment_hash: s.hash, payment_preimage: s.preimage });
      step("rider-settle", st3.ok ? { ok: true } : { ok: false, error: st3.error });
      const f2 = await waitFor(() => payStatus(2, s.hash), (v) => v.status === "Success" || v.status === "Failed", 15000);
      step("seller-payment-final", { payment: f2.v, ms: f2.ms, rider_invoice: await invStatus(3, s.hash) });
    }
  }
  const st2 = await tryRpc(2, "settle_invoice", { payment_hash: s.hash, payment_preimage: s.preimage });
  step("seller-settle", st2.ok ? { ok: true } : { ok: false, error: st2.error });
  const fin = await waitFor(() => payStatus(1, s.hash), (v) => v.status === "Success" || v.status === "Failed", 20000);
  await sleep(1000);
  step("final", { buyer_payment: fin.v, seller_invoice: await invStatus(2, s.hash), rider_invoice: r3.ok ? await invStatus(3, s.hash) : "n/a",
    seller_payment_to_rider: await payStatus(2, s.hash) });
  step("balances-after", await balances());
  if (r3.ok && (await invStatus(3, s.hash)) === "Open") await tryRpc(3, "cancel_invoice", { payment_hash: s.hash });
  T.result = { riderInvoiceSameHash: r3.ok, sellerPaysSameHash: p2 ? (p2.ok ? "accepted" : p2.error) : "not tried" };
}

// E) Refusal in the chained design of B: buyer -> seller hold, seller -> rider hold (same hash),
//    then the seller cancels its invoice (buyer refund) and the rider cancels its invoice (seller refund).
async function testE() {
  const T = (rec.tests.E_chained_refuse = { steps: [] });
  const step = (name, data) => { T.steps.push({ ms: Date.now() - t0, name, ...data }); log("E", name, JSON.stringify(data)); };
  const s = secret();
  step("balances-before", await balances());
  const invSeller = await holdInvoice(2, 5, s.hash, "pa-mine lab E seller");
  await rpc(1, "send_payment", { invoice: invSeller.invoice_address });
  const held = await waitFor(() => invStatus(2, s.hash), (v) => v === "Received", 15000);
  const invRider = await holdInvoice(3, 1, s.hash, "pa-mine lab E rider");
  await rpc(2, "send_payment", { invoice: invRider.invoice_address });
  const held3 = await waitFor(() => invStatus(3, s.hash), (v) => v === "Received", 15000);
  step("both-held", { seller_invoice: held.v, rider_invoice: held3.v, buyer: await payStatus(1, s.hash), seller_payment: await payStatus(2, s.hash) });
  const tc = Date.now();
  const c2 = await tryRpc(2, "cancel_invoice", { payment_hash: s.hash });
  step("seller-cancel", c2.ok ? { ok: true, status: c2.result?.status } : { ok: false, error: c2.error });
  const fb = await waitFor(() => payStatus(1, s.hash), (v) => ["Success", "Failed"].includes(v.status), 15000, 50);
  step("buyer-final", { buyer: fb.v, ms_after_cancel: Date.now() - tc, seller_payment_still: await payStatus(2, s.hash), rider_invoice: await invStatus(3, s.hash) });
  const c3 = await tryRpc(3, "cancel_invoice", { payment_hash: s.hash });
  step("rider-cancel", c3.ok ? { ok: true, status: c3.result?.status } : { ok: false, error: c3.error });
  const fs2 = await waitFor(() => payStatus(2, s.hash), (v) => ["Success", "Failed"].includes(v.status), 15000, 50);
  step("seller-payment-final", { seller_payment: fs2.v, seller_invoice: await invStatus(2, s.hash), rider_invoice: await invStatus(3, s.hash) });
  await sleep(1000);
  step("balances-after", await balances());
}

async function testC() {
  const T = (rec.tests.C_cancel_while_inflight = { steps: [] });
  const step = (name, data) => { T.steps.push({ ms: Date.now() - t0, name, ...data }); log("C", name, JSON.stringify(data)); };
  const s = secret();
  step("balances-before", await balances());
  const inv = await holdInvoice(2, 4, s.hash, "pa-mine lab C refuse");
  await rpc(1, "send_payment", { invoice: inv.invoice_address });
  const held = await waitFor(() => invStatus(2, s.hash), (v) => v === "Received", 15000);
  step("held", { seller_invoice: held.v, ms: held.ms, payer: await payStatus(1, s.hash) });
  step("balances-while-held", await balances());
  await sleep(3000);
  const tc = Date.now();
  const c = await tryRpc(2, "cancel_invoice", { payment_hash: s.hash });
  step("cancel_invoice", c.ok ? { ok: true, status: c.result?.status } : { ok: false, error: c.error });
  const fin = await waitFor(() => payStatus(1, s.hash), (v) => v.status === "Failed" || v.status === "Success", 20000, 50);
  step("payer-final", { payer: fin.v, ms_after_cancel: Date.now() - tc, seller_invoice: await invStatus(2, s.hash) });
  await sleep(1000);
  step("balances-after", await balances());
  const again = await tryRpc(2, "settle_invoice", { payment_hash: s.hash, payment_preimage: s.preimage });
  step("settle-after-cancel", again.ok ? { ok: true } : { ok: false, error: again.error });
}

async function testD() {
  const T = (rec.tests.D_invoice_expiry = { steps: [] });
  const step = (name, data) => { T.steps.push({ ms: Date.now() - t0, name, ...data }); log("D", name, JSON.stringify(data)); };
  // D1: unpaid hold invoice with a 20 s expiry.
  const a = secret();
  const invA = await holdInvoice(2, 1, a.hash, "pa-mine lab D1 unpaid", 20);
  step("D1-created", { expiry_s: 20, status: await invStatus(2, a.hash) });
  // D2: held hold invoice with a 25 s expiry, paid at once.
  const b = secret();
  const invB = await holdInvoice(2, 1, b.hash, "pa-mine lab D2 held", 25);
  await rpc(1, "send_payment", { invoice: invB.invoice_address });
  const held = await waitFor(() => invStatus(2, b.hash), (v) => v === "Received", 15000);
  step("D2-held", { expiry_s: 25, status: held.v, payer: await payStatus(1, b.hash) });
  // Small final TLC expiry delta: what does the node accept?
  const c = secret();
  const small = await tryRpc(2, "new_invoice", { amount: hex(CKB), currency: "Fibt", description: "pa-mine lab D3", expiry: hex(600),
    payment_hash: c.hash, hash_algorithm: "sha256", final_expiry_delta: hex(60000) });
  step("D3-final_expiry_delta-60s", small.ok ? { ok: true } : { ok: false, error: small.error });
  if (small.ok) await tryRpc(2, "cancel_invoice", { payment_hash: c.hash });
  // Watch both until 45 s after creation.
  let last = "";
  const until = Date.now() + 45000;
  while (Date.now() < until) {
    const sA = await invStatus(2, a.hash), sB = await invStatus(2, b.hash), pB = await payStatus(1, b.hash);
    const k = `${sA}|${sB}|${pB.status}`;
    if (k !== last) { step("D-watch", { D1_invoice: sA, D2_invoice: sB, D2_payer: pB }); last = k; }
    await sleep(1000);
  }
  const payA = await tryRpc(1, "send_payment", { invoice: invA.invoice_address });
  step("D1-pay-after-expiry", payA.ok ? { ok: true, status: payA.result.status } : { ok: false, error: payA.error });
  if (payA.ok) { const f = await waitFor(() => payStatus(1, a.hash), (v) => ["Success", "Failed"].includes(v.status) || v.status === "Inflight", 10000);
    step("D1-pay-after-expiry-result", { payer: f.v, invoice: await invStatus(2, a.hash) }); }
  const settleB = await tryRpc(2, "settle_invoice", { payment_hash: b.hash, payment_preimage: b.preimage });
  step("D2-settle-after-expiry", settleB.ok ? { ok: true } : { ok: false, error: settleB.error });
  const fB = await waitFor(() => payStatus(1, b.hash), (v) => ["Success", "Failed"].includes(v.status), 15000);
  step("D2-final", { payer: fB.v, invoice: await invStatus(2, b.hash) });
  // Clean up anything still open.
  for (const h of [a.hash, b.hash]) { const st = await invStatus(2, h); if (st === "Open" || st === "Received") await tryRpc(2, "cancel_invoice", { payment_hash: h }); }
  step("balances-after", await balances());
}

(async () => {
  const info = await ensurePeers();
  rec.nodes = { buyer: info[1].pubkey, seller: info[2].pubkey, rider: info[3].pubkey };
  const only = process.argv[2] ? process.argv[2].split(",") : ["A", "B", "C", "D", "E"];
  for (const [k, fn] of [["A", testA], ["B", testB], ["C", testC], ["D", testD], ["E", testE]]) {
    if (!only.includes(k)) continue;
    try { await fn(info); } catch (e) { log(k, "ERROR", e.message); rec.tests[k + "_error"] = e.message; }
  }
  rec.finished = new Date().toISOString();
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  const out = path.join(LOGS_DIR, `two-payee-${rec.started.replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(out, JSON.stringify(rec, null, 2));
  log("wrote", path.relative(LAB_DIR, out));
})().then(() => process.exit(0), (e) => { console.error("ERROR", e.message); process.exit(1); });
