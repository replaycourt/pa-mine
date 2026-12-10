// Shared helpers for the lab tools: node addresses, Fiber JSON-RPC, on-chain balances and CKB testnet
// addresses. Node 24, no dependencies. Never reads or prints keys.
import path from "node:path";

export const LAB_DIR = path.resolve(import.meta.dirname, "..");
export const LOGS_DIR = path.join(LAB_DIR, "logs");
export const ROLES = ["buyer", "seller", "rider"];
export const SHANNONS = 100000000n;

// Lab defaults; FIBER_<ROLE>_RPC and FIBER_<ROLE>_P2P override them (the same variables the hub reads).
const DEFAULTS = {
  buyer: { n: 1, rpc: "http://127.0.0.1:8227", p2p: "/ip4/127.0.0.1/tcp/8228" },
  seller: { n: 2, rpc: "http://127.0.0.1:8237", p2p: "/ip4/127.0.0.1/tcp/8238" },
  rider: { n: 3, rpc: "http://127.0.0.1:8247", p2p: "/ip4/127.0.0.1/tcp/8248" },
};

/** node("seller"), node(2) or node("node2") -> { role, n, rpc, p2p } */
export function node(id) {
  const s = String(id).toLowerCase().replace(/^node/, "");
  const role = ROLES.includes(s) ? s : ROLES[Number(s) - 1];
  if (!role) throw new Error(`unknown node "${id}": use buyer, seller, rider or 1, 2, 3`);
  const d = DEFAULTS[role], env = process.env, R = role.toUpperCase();
  return { role, n: d.n, rpc: env[`FIBER_${R}_RPC`] || d.rpc, p2p: env[`FIBER_${R}_P2P`] || d.p2p };
}

/** Fiber JSON-RPC call; params is the single params object (or undefined). */
export async function rpc(id, method, params) {
  const nd = node(id);
  let r;
  try {
    r = await fetch(nd.rpc.endsWith("/") ? nd.rpc : nd.rpc + "/", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params === undefined ? [] : [params] }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw new Error(`${nd.role} ${method}: node not reachable at ${nd.rpc} (is ./start-nodes.sh running?)`);
  }
  const j = await r.json();
  if (j.error) { const e = new Error(`${nd.role} ${method}: ${j.error.message}`); e.rpc = j.error; throw e; }
  return j.result;
}

export async function tryRpc(id, method, params) {
  try { return { ok: true, result: await rpc(id, method, params) }; } catch (e) { return { ok: false, error: e.rpc ? e.rpc.message : e.message }; }
}

export const CKB_RPC_URL = process.env.CKB_RPC_URL || "https://testnet.ckbapp.dev/";

/** Free on-chain CKB of a lock script in shannons: plain cells only (no type script, no data), like a wallet balance. */
export async function freeCapacity(lock) {
  const r = await fetch(CKB_RPC_URL, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "get_cells_capacity", params: [{
      script: { code_hash: lock.code_hash, hash_type: lock.hash_type, args: lock.args },
      script_type: "lock",
      filter: { script_len_range: ["0x0", "0x1"], output_data_len_range: ["0x0", "0x1"] },
    }] }),
    signal: AbortSignal.timeout(30000),
  });
  const j = await r.json();
  if (j.error) throw new Error(`ckb get_cells_capacity: ${j.error.message}`);
  return BigInt(j.result?.capacity ?? "0x0");
}

// CKB full address format (RFC 0021): bech32m over 0x00 | code_hash | hash_type | args.
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const HASH_TYPE = { data: 0, type: 1, data1: 2, data2: 4 };
function polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const b = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((b >>> i) & 1) chk ^= GEN[i];
  }
  return chk;
}
function bech32m(hrp, bytes) {
  const data = [];
  let acc = 0, bits = 0;
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; data.push((acc >>> bits) & 31); } acc &= 0xff; }
  if (bits > 0) data.push((acc << (5 - bits)) & 31);
  const hrpx = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31));
  const mod = polymod([...hrpx, ...data, 0, 0, 0, 0, 0, 0]) ^ 0x2bc830a3;
  const sum = [0, 1, 2, 3, 4, 5].map((i) => (mod >>> (5 * (5 - i))) & 31);
  return hrp + "1" + [...data, ...sum].map((d) => CHARSET[d]).join("");
}
/** Testnet (ckt1…) address of a lock script {code_hash, hash_type, args}. */
export function testnetAddress(lock) {
  const hex = (h) => Buffer.from(h.replace(/^0x/, ""), "hex");
  if (!(lock.hash_type in HASH_TYPE)) throw new Error("unknown hash_type " + lock.hash_type);
  return bech32m("ckt", Buffer.concat([Buffer.from([0]), hex(lock.code_hash), Buffer.from([HASH_TYPE[lock.hash_type]]), hex(lock.args)]));
}

/** --key value pairs -> { key: value } */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) out[argv[i].slice(2)] = argv[i + 1];
  return out;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const hex = (v) => "0x" + BigInt(v).toString(16);
export const ckb = (v) => (Number(BigInt(v)) / 1e8).toFixed(8).replace(/\.?0+$/, "") + " CKB";
export const log = (...a) => console.log(new Date().toISOString().slice(11, 23), ...a);
