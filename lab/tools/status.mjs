// Show each lab node: version, pubkey, testnet address (fund it at https://faucet.nervos.org),
// free on-chain CKB and its channels. Usage: node tools/status.mjs   (the nodes must be running)
import { ROLES, node, rpc, freeCapacity, testnetAddress, ckb } from "./lib.mjs";

const infos = {};
for (const role of ROLES) {
  try { infos[role] = await rpc(role, "node_info"); } catch (e) { infos[role] = { error: e.message }; }
}
const roleOf = (pubkey) => ROLES.find((r) => infos[r].pubkey === pubkey) || pubkey.slice(0, 10) + "…";

let failed = false;
for (const role of ROLES) {
  const i = infos[role];
  console.log(`${role} (${node(role).rpc})`);
  if (i.error) { console.log(`  ${i.error}`); failed = true; continue; }
  const lock = i.default_funding_lock_script;
  let balance;
  try { balance = ckb(await freeCapacity(lock)); } catch (e) { balance = `unknown (${e.message})`; }
  console.log(`  fnn ${i.version}, pubkey ${i.pubkey}`);
  console.log(`  address  ${testnetAddress(lock)}`);
  console.log(`  on-chain ${balance} (free cells)`);
  console.log(`  accepts channels with ${ckb(i.auto_accept_channel_ckb_funding_amount)} of its own funding`);
  const chans = (await rpc(role, "list_channels", {})).channels;
  if (!chans.length) console.log("  channels: none");
  for (const c of chans) {
    console.log(`  channel to ${roleOf(c.pubkey)}: ${c.state.state_name}, local ${ckb(c.local_balance)}, remote ${ckb(c.remote_balance)}, ` +
      `${c.is_public ? "public" : "private"}, outpoint ${c.channel_outpoint ?? "pending"}`);
  }
}
process.exit(failed ? 1 : 0);
