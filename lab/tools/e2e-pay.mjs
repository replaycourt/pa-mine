// End-to-end lab run on CKB testnet with the buyer and seller nodes (plain payments, no holds):
//   check on-chain funding -> connect peers -> open a buyer -> seller channel (or reuse a ready one)
//   -> N x (seller new_invoice, buyer send_payment, poll get_payment, seller get_invoice == Paid).
// Usage: node tools/e2e-pay.mjs [--wait-funding <seconds>] [--funding-ckb 500] [--pay-ckb 1] [--count 5] [--public false]
// Writes a JSON record to logs/e2e-<time>.json. Never reads or prints private keys.
import fs from "node:fs";
import path from "node:path";
import { node, rpc, freeCapacity, testnetAddress, LOGS_DIR } from "./lib.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]); return acc; }, []));
const FUNDING_CKB = BigInt(args["funding-ckb"] ?? 500);
const PAY_CKB = Number(args["pay-ckb"] ?? 1);
const COUNT = Number(args.count ?? 5);
const WAIT_FUNDING = Number(args["wait-funding"] ?? 0);
const PUBLIC = (args.public ?? "false") === "true";
const SHANNON = 100000000n;
const N1 = "buyer", N2 = "seller";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hex = v => "0x" + BigInt(v).toString(16);
const ckb = v => (Number(BigInt(v)) / 1e8).toFixed(8).replace(/\.?0+$/, "") + " CKB";
const log = (...a) => console.log(new Date().toISOString().slice(11, 23), ...a);

(async () => {
  const rec = { started: new Date().toISOString(), steps: [] };
  const step = (name, data) => { rec.steps.push({ t: new Date().toISOString(), name, ...data }); log(name, JSON.stringify(data)); };
  const i1 = await rpc(N1, "node_info"), i2 = await rpc(N2, "node_info");
  const lock = i => i.default_funding_lock_script;
  const addr1 = testnetAddress(lock(i1));
  const addr2 = testnetAddress(lock(i2));
  // The buyer funds the channel; the seller auto-accepts and adds its own auto_accept_channel_ckb_funding_amount (100 CKB default).
  const need1 = FUNDING_CKB * SHANNON + 62n * SHANNON + SHANNON;           // funding + change cell + fee margin
  const need2 = BigInt(i2.auto_accept_channel_ckb_funding_amount) + 62n * SHANNON + SHANNON;
  const deadline = Date.now() + WAIT_FUNDING * 1000;
  let b1, b2;
  for (;;) {
    b1 = await freeCapacity(lock(i1)); b2 = await freeCapacity(lock(i2));
    if (b1 >= need1 && b2 >= need2) break;
    if (Date.now() > deadline) {
      step("needs-funding", { buyer: { address: addr1, balance: ckb(b1), need: ckb(need1) },
                              seller: { address: addr2, balance: ckb(b2), need: ckb(need2) } });
      process.exitCode = 3; return;
    }
    await sleep(10000);
  }
  step("funded", { buyer: ckb(b1), seller: ckb(b2) });

  const peers = await rpc(N1, "list_peers");
  if (!peers.peers.some(p => p.pubkey === i2.pubkey)) {
    await rpc(N1, "connect_peer", { pubkey: i2.pubkey, address: node(N2).p2p, save: false });
    await sleep(1500);
  }
  step("peers-connected", { buyer: i1.pubkey, seller: i2.pubkey });

  const ready = async () => (await rpc(N1, "list_channels", { pubkey: i2.pubkey })).channels
    .find(c => c.state.state_name === "ChannelReady" && !c.funding_udt_type_script);
  let ch = await ready();
  if (!ch) {
    const tOpen = Date.now();
    const r = await rpc(N1, "open_channel", { pubkey: i2.pubkey, funding_amount: hex(FUNDING_CKB * SHANNON), public: PUBLIC });
    step("open_channel", { temporary_channel_id: r.temporary_channel_id, funding: ckb(FUNDING_CKB * SHANNON), public: PUBLIC });
    let last = "";
    while (!(ch = await ready())) {
      if (Date.now() - tOpen > 20 * 60 * 1000) throw new Error("channel not ready after 20 min");
      const all = (await rpc(N1, "list_channels", { pubkey: i2.pubkey, only_pending: true })).channels;
      const s = all.map(c => c.state.state_name + (c.state.state_flags ? `(${JSON.stringify(c.state.state_flags)})` : "")).join(",");
      if (s !== last) { log("channel state:", s || "(none pending)"); last = s; }
      await sleep(2000);
    }
    step("channel-ready", { channel_id: ch.channel_id, seconds: Math.round((Date.now() - tOpen) / 1000),
      channel_outpoint: ch.channel_outpoint, local: ckb(ch.local_balance), remote: ckb(ch.remote_balance) });
  } else {
    step("channel-reused", { channel_id: ch.channel_id, local: ckb(ch.local_balance), remote: ckb(ch.remote_balance) });
  }

  const times = [];
  for (let k = 0; k < COUNT; k++) {
    const amount = BigInt(Math.round(PAY_CKB * 1e8));
    const inv = await rpc(N2, "new_invoice", { amount: hex(amount), currency: "Fibt",
      description: `lab e2e ${k + 1}`, expiry: "0x258", hash_algorithm: "sha256" });
    const t0 = performance.now();
    let p = await rpc(N1, "send_payment", { invoice: inv.invoice_address });
    while (p.status === "Created" || p.status === "Inflight") { await sleep(25); p = await rpc(N1, "get_payment", { payment_hash: p.payment_hash }); }
    const ms = Math.round(performance.now() - t0);
    const st = await rpc(N2, "get_invoice", { payment_hash: p.payment_hash });
    times.push(ms);
    step("payment", { n: k + 1, amount: ckb(amount), status: p.status, invoice_status: st.status, fee: ckb(p.fee),
      ms_until_final: ms, payment_hash: p.payment_hash, failed_error: p.failed_error ?? null });
    if (p.status !== "Success") break;
  }
  ch = await ready();
  step("summary", { latency_ms: times, channel_local_buyer: ch && ckb(ch.local_balance), channel_remote_buyer: ch && ckb(ch.remote_balance) });
  rec.finished = new Date().toISOString();
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  const out = path.join(LOGS_DIR, `e2e-${rec.started.replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(out, JSON.stringify(rec, null, 2));
  log("wrote", out);
})().then(() => process.exit(process.exitCode ?? 0), e => { console.error("ERROR", e.message); process.exit(1); });
