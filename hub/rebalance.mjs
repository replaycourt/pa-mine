// Move channel liquidity back after demo runs (every delivered order moves CKB buyer -> seller -> rider).
// Usage: node rebalance.mjs [--to buyer|seller] [--ckb <amount>]
//   --to buyer  (default): the seller pays the demo wallet <amount> CKB (default: half the seller's buyer-channel balance)
//   --to seller: the rider pays the seller <amount> CKB (default: the rider's whole channel balance)
// Plain invoice payments over the direct channels; no on-chain transaction, no fee.
import { FiberRpc, toHex } from "./lib/fiber.mjs";
import { loadConfig } from "./lib/config.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]); return acc; }, []));
const cfg = loadConfig();
const node = Object.fromEntries(["buyer", "seller", "rider"].map((r) => [r, new FiberRpc(r, cfg.nodes[r].rpc)]));
const to = args.to ?? "buyer";
const from = to === "buyer" ? "seller" : "rider";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const info = { [from]: await node[from].call("node_info"), [to]: await node[to].call("node_info") };
const chs = (await node[from].call("list_channels", { pubkey: info[to].pubkey })).channels.filter((c) => c.state.state_name === "ChannelReady");
const local = chs.reduce((s, c) => s + Number(BigInt(c.local_balance)) / 1e8, 0);
const max = Math.max(...chs.map((c) => Number(BigInt(c.local_balance)) / 1e8), 0);
const ckb = Number(args.ckb ?? (to === "buyer" ? Math.floor(max / 2) : Math.floor(max)));
console.log(`${from} -> ${to}: ${from} has ${local} CKB on ${chs.length} channel(s), largest ${max}; moving ${ckb} CKB`);
if (!(ckb > 0) || ckb > max) { console.log("nothing to move (one payment must fit into one channel)"); process.exit(ckb > 0 ? 1 : 0); }
const inv = await node[to].call("new_invoice", { amount: toHex(BigInt(Math.round(ckb * 1e8))), currency: cfg.currency, description: "Pa-Mine liquidity rebalance", expiry: toHex(600), hash_algorithm: "sha256" });
let p = await node[from].call("send_payment", { invoice: inv.invoice_address });
for (let k = 0; k < 100 && (p.status === "Created" || p.status === "Inflight"); k++) { await sleep(100); p = await node[from].call("get_payment", { payment_hash: p.payment_hash }); }
console.log(`payment ${p.status}${p.failed_error ? ` (${p.failed_error})` : ""}, hash ${p.payment_hash}`);
process.exit(p.status === "Success" ? 0 : 1);
