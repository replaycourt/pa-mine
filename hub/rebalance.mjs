// Move channel liquidity back after demo runs (every delivered order moves CKB buyer -> seller -> rider).
// Usage: node rebalance.mjs [--to buyer|seller] [--ckb <amount>]
//   --to buyer  (default): the seller pays the demo wallet <amount> CKB (default: half the seller's buyer-channel balance)
//   --to seller: the rider pays the seller <amount> CKB (default: the rider's whole channel balance)
// Plain invoice payments over the direct channels; no on-chain transaction, no fee.
// With HUB_PUBLIC=1 (or REBALANCE=1) the hub does the same by itself when a channel runs low (lib/rebalance.mjs).
import { FiberRpc } from "./lib/fiber.mjs";
import { loadConfig } from "./lib/config.mjs";
import { rebalance } from "./lib/rebalance.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]); return acc; }, []));
const cfg = loadConfig();
const node = Object.fromEntries(["buyer", "seller", "rider"].map((r) => [r, new FiberRpc(r, cfg.nodes[r].rpc)]));
const r = await rebalance(node, { to: args.to ?? "buyer", ckb: args.ckb, currency: cfg.currency, log: console.log });
if (r.status === "skipped") { console.log(r.error); process.exit(r.ckb > 0 ? 1 : 0); }
console.log(`payment ${r.status}${r.error ? ` (${r.error})` : ""}, hash ${r.hash}`);
process.exit(r.status === "Success" ? 0 : 1);
