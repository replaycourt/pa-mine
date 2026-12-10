// Generate a random secp256k1 private key and write it as 64 hex chars (no 0x) to the given path.
// This is the raw key format fnn expects in <node dir>/ckb/key. Never prints the key; never overwrites.
// Usage: node tools/gen-key.mjs <path>
import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";

const out = process.argv[2];
if (!out) { console.error("usage: gen-key.mjs <path>"); process.exit(2); }
if (existsSync(out)) { console.error("refusing to overwrite " + out); process.exit(1); }
const N = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141"); // secp256k1 group order
let k;
do { k = randomBytes(32); } while (BigInt("0x" + k.toString("hex")) === 0n || BigInt("0x" + k.toString("hex")) >= N);
writeFileSync(out, k.toString("hex"), { mode: 0o600, flag: "wx" });
console.log("wrote key to " + out);
