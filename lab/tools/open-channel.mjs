// Open a CKB channel between two lab nodes and wait until it is ChannelReady.
// Usage: node tools/open-channel.mjs --from buyer --to seller --ckb 3000 [--public true] [--one-way true] [--accept <ckb>]
//   Pa-Mine needs:  --from buyer --to seller --ckb 3000
//                   --from seller --to rider --ckb 1000 --public true
//   Nodes: buyer, seller, rider (or 1, 2, 3).
//   Without --accept the target auto-accepts and adds its auto_accept_channel_ckb_funding_amount (100 CKB by default).
//   --accept <ckb>: for a target with auto-accept turned off; accept_channel is called on it with this funding.
//                   fnn v0.10.1 refuses less than 100 CKB, so the accepting node always needs on-chain CKB.
// Prints state changes and the final channel id and outpoint. Never reads or prints keys.
import { node, rpc, freeCapacity, parseArgs, sleep, hex, ckb, log, SHANNONS } from "./lib.mjs";

const args = parseArgs();
if (!args.from || !args.to) {
  console.error("usage: node tools/open-channel.mjs --from <node> --to <node> --ckb <n> [--public true] [--one-way true] [--accept <ckb>]");
  process.exit(2);
}
const FROM = node(args.from), TO = node(args.to);
const CKB = BigInt(args.ckb ?? 1000);
const PUBLIC = (args.public ?? "false") === "true";
const ONE_WAY = (args["one-way"] ?? "false") === "true";
const ACCEPT = args.accept === undefined ? null : BigInt(args.accept);
// A funding transaction also needs a change cell (about 62 CKB) and a small fee.
const MARGIN = 63n * SHANNONS;

(async () => {
  if (FROM.role === TO.role) throw new Error("--from and --to must be different nodes");
  const iFrom = await rpc(FROM.role, "node_info"), iTo = await rpc(TO.role, "node_info");

  try {
    const haveFrom = await freeCapacity(iFrom.default_funding_lock_script);
    const haveTo = await freeCapacity(iTo.default_funding_lock_script);
    const needTo = ACCEPT !== null ? ACCEPT * SHANNONS : BigInt(iTo.auto_accept_channel_ckb_funding_amount);
    if (haveFrom < CKB * SHANNONS + MARGIN) log(`warning: ${FROM.role} has ${ckb(haveFrom)} on-chain, the channel needs about ${ckb(CKB * SHANNONS + MARGIN)}`);
    if (haveTo < needTo + MARGIN) log(`warning: ${TO.role} has ${ckb(haveTo)} on-chain, accepting needs about ${ckb(needTo + MARGIN)}`);
  } catch (e) { log("warning: on-chain balance check skipped:", e.message); }

  const peers = await rpc(FROM.role, "list_peers");
  if (!peers.peers.some((p) => p.pubkey === iTo.pubkey)) {
    await rpc(FROM.role, "connect_peer", { pubkey: iTo.pubkey, address: TO.p2p, save: true });
    await sleep(2000);
  }
  log("peers connected", FROM.role, TO.role);
  const before = new Set((await rpc(FROM.role, "list_channels", { pubkey: iTo.pubkey, include_closed: true })).channels.map((c) => c.channel_id));
  const t0 = Date.now();
  const r = await rpc(FROM.role, "open_channel", { pubkey: iTo.pubkey, funding_amount: hex(CKB * SHANNONS), public: PUBLIC, ...(ONE_WAY ? { one_way: true } : {}) });
  log("open_channel", JSON.stringify({ temporary_channel_id: r.temporary_channel_id, funding: ckb(CKB * SHANNONS), public: PUBLIC, one_way: ONE_WAY }));
  if (ACCEPT !== null) {
    let accepted = null, lastErr = "";
    for (let k = 0; k < 30 && !accepted; k++) {
      await sleep(1000);
      try {
        accepted = await rpc(TO.role, "accept_channel", { temporary_channel_id: r.temporary_channel_id, funding_amount: hex(ACCEPT * SHANNONS) });
      } catch (e) { if (e.message !== lastErr) log("accept_channel not yet:", e.message); lastErr = e.message; }
    }
    if (!accepted) throw new Error("accept_channel failed: " + lastErr);
    log("accept_channel", JSON.stringify({ channel_id: accepted.channel_id, funding: ckb(ACCEPT * SHANNONS) }));
  }
  let last = "", ch;
  for (;;) {
    const all = (await rpc(FROM.role, "list_channels", { pubkey: iTo.pubkey, include_closed: true })).channels.filter((c) => !before.has(c.channel_id));
    ch = all.find((c) => c.state.state_name === "ChannelReady");
    if (ch) break;
    const s = all.map((c) => c.state.state_name + (c.state.state_flags ? `(${JSON.stringify(c.state.state_flags)})` : "")).join(",");
    if (s !== last) { log("channel state:", s || "(none yet)"); last = s; }
    if (all.some((c) => c.state.state_name === "Closed")) throw new Error("channel closed during opening: " + s);
    if (Date.now() - t0 > 20 * 60 * 1000) throw new Error("channel not ready after 20 min");
    await sleep(2000);
  }
  log("channel-ready", JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), channel_id: ch.channel_id,
    channel_outpoint: ch.channel_outpoint, local: ckb(ch.local_balance), remote: ckb(ch.remote_balance), public: ch.is_public }));
})().then(() => process.exit(0), (e) => { console.error("ERROR", e.message); process.exit(1); });
