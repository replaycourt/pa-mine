// Minimal JSON-RPC 2.0 client for fnn v0.10.x nodes (plain fetch, no SDK) plus amount helpers.

export const SHANNONS_PER_CKB = 100000000n;
export const toHex = (n) => "0x" + BigInt(n).toString(16);
export const shannonsToCkb = (v) => Number(BigInt(v ?? 0)) / 1e8;
export const ckbFromHex = (v) => Math.round(shannonsToCkb(v) * 1e8) / 1e8;

export class FiberError extends Error {
  constructor(node, method, message, code) {
    super(`${node} ${method}: ${message}`);
    this.node = node;
    this.method = method;
    this.rpcMessage = message;
    this.code = code;
  }
}

export class FiberRpc {
  constructor(role, url, { timeoutMs = 15000 } = {}) {
    this.role = role;
    this.url = url.endsWith("/") ? url : url + "/";
    this.timeoutMs = timeoutMs;
    this.id = 0;
  }

  async call(method, params) {
    let res;
    try {
      res = await fetch(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params: params === undefined ? [] : [params] }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      throw new FiberError(this.role, method, `node unreachable (${e.cause?.code || e.name})`, "UNREACHABLE");
    }
    const text = await res.text();
    let j;
    try { j = JSON.parse(text); } catch { throw new FiberError(this.role, method, `bad response HTTP ${res.status}: ${text.slice(0, 120)}`, "BAD_RESPONSE"); }
    if (j.error) throw new FiberError(this.role, method, j.error.message ?? JSON.stringify(j.error), j.error.code);
    return j.result;
  }

  /** Like call(), but returns null instead of throwing for "not found" style errors. */
  async maybe(method, params) {
    try { return await this.call(method, params); }
    catch (e) {
      if (e.code !== "UNREACHABLE" && /not found|does not exist|no such|not exist/i.test(e.rpcMessage || "")) return null;
      throw e;
    }
  }
}

/** Split a Fiber channel outpoint (0x + 32-byte tx hash + 4-byte LE index) into its parts. */
export function splitOutpoint(op) {
  if (typeof op !== "string" || !/^0x[0-9a-f]{72}$/i.test(op)) return { outpoint: op ?? null, txHash: null, index: null };
  const idx = Buffer.from(op.slice(66), "hex").readUInt32LE(0);
  return { outpoint: op, txHash: "0x" + op.slice(2, 66), index: idx };
}
