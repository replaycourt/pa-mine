// Liquidity rebalance over a direct channel: the node that has the balance pays a plain invoice of the node that is low.
// Used by rebalance.mjs (command line) and by the hub's periodic rebalance. No on-chain transaction, no fee.
import { toHex } from "./fiber.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ckbOf = (shannons) => Number(BigInt(shannons)) / 1e8;

/** The ready CKB channels of `from` towards `to`, with the balances in CKB. */
export async function channelsBetween(node, from, to) {
  const toInfo = await node[to].call("node_info");
  const chs = (await node[from].call("list_channels", { pubkey: toInfo.pubkey })).channels
    .filter((c) => c.state.state_name === "ChannelReady" && !c.funding_udt_type_script);
  const local = chs.reduce((s, c) => s + ckbOf(c.local_balance), 0);
  const max = Math.max(...chs.map((c) => ckbOf(c.local_balance)), 0);
  return { channels: chs.length, local, max };
}

/**
 * Moves CKB back to `to` ("buyer": seller pays the buyer, "seller": rider pays the seller).
 * `ckb` defaults to `share` of the payer's largest channel balance; `share` defaults to 0.5 (to buyer) or 1 (to seller), as the CLI always did.
 * Returns {from, to, ckb, status, hash, error?}; status "Success" means the CKB moved, "skipped" that there was nothing to move.
 */
export async function rebalance(node, { to = "buyer", ckb, share = to === "buyer" ? 0.5 : 1, currency = "Fibt", log } = {}) {
  if (!["buyer", "seller"].includes(to)) throw new Error("to must be buyer or seller");
  const from = to === "buyer" ? "seller" : "rider";
  const have = await channelsBetween(node, from, to);
  const amount = Number(ckb ?? Math.floor(have.max * share));
  log?.(`${from} -> ${to}: ${from} has ${have.local} CKB on ${have.channels} channel(s), largest ${have.max}; moving ${amount} CKB`);
  if (!(amount > 0) || amount > have.max) return { from, to, ckb: amount, status: "skipped", error: "nothing to move (one payment must fit into one channel)" };
  const inv = await node[to].call("new_invoice", { amount: toHex(BigInt(Math.round(amount * 1e8))), currency, description: "Pa-Mine liquidity rebalance", expiry: toHex(600), hash_algorithm: "sha256" });
  let p = await node[from].call("send_payment", { invoice: inv.invoice_address });
  for (let k = 0; k < 100 && (p.status === "Created" || p.status === "Inflight"); k++) { await sleep(100); p = await node[from].call("get_payment", { payment_hash: p.payment_hash }); }
  return { from, to, ckb: amount, status: p.status, hash: p.payment_hash, ...(p.failed_error ? { error: p.failed_error } : {}) };
}
