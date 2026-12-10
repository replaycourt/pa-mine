// On-chain reads against a public CKB testnet RPC (indexer methods), plain fetch.

export class CkbRpc {
  constructor(url, { timeoutMs = 15000 } = {}) {
    this.url = url;
    this.timeoutMs = timeoutMs;
    this.txCache = new Map();
  }

  async call(method, params) {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const j = await res.json();
    if (j.error) throw new Error(`ckb ${method}: ${j.error.message}`);
    return j.result;
  }

  /** Free CKB of a lock script: plain cells only (no type script, no data), like a wallet balance. */
  async freeCapacityCkb(lock) {
    const r = await this.call("get_cells_capacity", [{
      script: { code_hash: lock.code_hash, hash_type: lock.hash_type, args: lock.args },
      script_type: "lock",
      filter: { script_len_range: ["0x0", "0x1"], output_data_len_range: ["0x0", "0x1"] },
    }]);
    return Number(BigInt(r?.capacity ?? "0x0")) / 1e8;
  }

  /** Capacity of one output (e.g. a channel funding cell), cached. */
  async outputCapacityCkb(txHash, index) {
    const key = `${txHash}:${index}`;
    if (this.txCache.has(key)) return this.txCache.get(key);
    const r = await this.call("get_transaction", [txHash]);
    const out = r?.transaction?.outputs?.[index];
    if (!out) return null;
    const v = Number(BigInt(out.capacity)) / 1e8;
    this.txCache.set(key, v);
    return v;
  }
}
