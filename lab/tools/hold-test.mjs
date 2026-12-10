// Hold-invoice lab test on the buyer -> seller channel:
// 1) settle path: the seller issues a hold invoice for an external hash, the buyer pays, the seller settles with the preimage.
// 2) cancel path: the same, but the seller cancels; the buyer's payment must fail and the funds return.
// 3) duplicate hash: the seller tries a second invoice with an already used hash (expect a refusal).
// Moves 1 CKB per path. Usage: node tools/hold-test.mjs
import crypto from "node:crypto";
import { rpc, sleep } from "./lib.mjs";

const log = (k, v) => console.log(new Date().toISOString().slice(11, 23), k, JSON.stringify(v));
async function waitPayment(hash, want, ms = 20000) {
  const t0 = Date.now(); let p;
  while (Date.now() - t0 < ms) { p = await rpc("buyer", "get_payment", { payment_hash: hash }); if (want.includes(p.status)) return p; await sleep(300); }
  return p;
}
async function run(kind) {
  const preimage = "0x" + crypto.randomBytes(32).toString("hex");
  const hash = "0x" + crypto.createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex");
  const inv = await rpc("seller", "new_invoice", { amount: "0x5f5e100", currency: "Fibt", description: `hold ${kind}`, expiry: "0xe10", payment_hash: hash, hash_algorithm: "sha256" });
  await rpc("buyer", "send_payment", { invoice: inv.invoice_address });
  let p = await waitPayment(hash, ["Inflight", "Success", "Failed"], 5000);
  const held = await rpc("seller", "get_invoice", { payment_hash: hash });
  log(`${kind}: after pay`, { payer: p.status, invoice: held.status });
  await sleep(1500);
  if (kind === "settle") await rpc("seller", "settle_invoice", { payment_hash: hash, payment_preimage: preimage });
  else await rpc("seller", "cancel_invoice", { payment_hash: hash });
  p = await waitPayment(hash, ["Success", "Failed"]);
  const fin = await rpc("seller", "get_invoice", { payment_hash: hash });
  log(`${kind}: final`, { payer: p.status, invoice: fin.status, preimage_seen_by_payer: p.payment_preimage ? p.payment_preimage === preimage : null, failed_error: p.failed_error ?? null });
  return hash;
}
(async () => {
  const h = await run("settle");
  await run("cancel");
  try { await rpc("seller", "new_invoice", { amount: "0x5f5e100", currency: "Fibt", description: "dup", expiry: "0xe10", payment_hash: h, hash_algorithm: "sha256" }); log("duplicate hash invoice", "accepted"); }
  catch (e) { log("duplicate hash invoice", "refused: " + e.message.slice(0, 160)); }
  const ch = await rpc("buyer", "list_channels", {});
  log("buyer channels", ch.channels.map((c) => ({ local: Number(BigInt(c.local_balance)) / 1e8, remote: Number(BigInt(c.remote_balance)) / 1e8, state: c.state.state_name })));
})().catch((e) => { console.error("ERROR", e.message); process.exit(1); });
