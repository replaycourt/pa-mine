// Hub configuration from environment variables (all optional). See README.md.
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HUB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const num = (v, d) => (v === undefined || v === "" ? d : Number(v));
const str = (v, d) => (v === undefined || v === "" ? d : v);

const csv = (v, d) => (v === undefined || v === "" ? d : v.split(",").map((x) => x.trim()).filter(Boolean));

export function loadConfig(overrides = {}) {
  const e = process.env;
  // HUB_PUBLIC=1: the hub is reachable from the internet (tunnel). It changes the defaults below for CORS, limits and
  // upkeep; every variable still overrides its default.
  const pub = str(e.HUB_PUBLIC, "0") === "1";
  const cfg = {
    public: pub,
    host: str(e.HUB_HOST, "127.0.0.1"),
    port: num(e.HUB_PORT, 8790),
    dataFile: path.resolve(HUB_DIR, str(e.HUB_DATA, "data/store.json")),
    webDir: path.resolve(HUB_DIR, str(e.HUB_WEB_DIR, "../web")),
    serveWeb: str(e.HUB_SERVE_WEB, "1") !== "0",
    nodes: {
      buyer: { rpc: str(e.FIBER_BUYER_RPC, "http://127.0.0.1:8227"), p2p: str(e.FIBER_BUYER_P2P, "/ip4/127.0.0.1/tcp/8228") },
      seller: { rpc: str(e.FIBER_SELLER_RPC, "http://127.0.0.1:8237"), p2p: str(e.FIBER_SELLER_P2P, "/ip4/127.0.0.1/tcp/8238") },
      rider: { rpc: str(e.FIBER_RIDER_RPC, "http://127.0.0.1:8247"), p2p: str(e.FIBER_RIDER_P2P, "/ip4/127.0.0.1/tcp/8248") },
    },
    ckbRpc: str(e.CKB_RPC_URL, "https://testnet.ckbapp.dev/"),
    currency: "Fibt", // testnet only
    ratePhp: num(e.RATE_CKB_PER_PHP, 0.1), // CKB per PHP (demo rate)
    riderFeePhp: num(e.RIDER_FEE_PHP, 60),
    // "hold": at ship time the seller locks the rider fee in a hold invoice on the rider node with the
    // buyer's payment hash, so the one delivery secret releases both. "after": the seller pays the
    // rider a normal invoice after the settle (also the automatic fallback if locking fails).
    riderFeeMode: str(e.RIDER_FEE_MODE, "hold"),
    invoiceExpirySec: num(e.INVOICE_EXPIRY_SEC, pub ? 300 : 900), // time to pay a claim
    holdTimeoutSec: num(e.HOLD_TIMEOUT_SEC, pub ? 600 : 7200), // locked/shipped longer than this -> cancel -> expired
    // TLC expiries (ms). The seller's incoming TLC must outlive the rider TLC it pays out:
    // incoming >= pay time + sellerFinalExpiryMs (the invoice's minimum; payers add random padding),
    // outgoing <= ship time + riderTlcLimitMs (send_payment tlc_expiry_limit; 4 h final + 4 h channel delta),
    // ship time <= pay time + holdTimeoutSec.
    sellerFinalExpiryMs: num(e.SELLER_FINAL_EXPIRY_MS, 24 * 3600 * 1000),
    riderFinalExpiryMs: num(e.RIDER_FINAL_EXPIRY_MS, 4 * 3600 * 1000),
    riderTlcLimitMs: num(e.RIDER_TLC_LIMIT_MS, 8 * 3600 * 1000),
    pollMs: num(e.POLL_MS, 1000),
    balanceMs: num(e.BALANCE_MS, 4000),
    onchainMs: num(e.ONCHAIN_MS, 30000),
    peersMs: num(e.PEERS_MS, 30000),
    rpcTimeoutMs: num(e.RPC_TIMEOUT_MS, 15000),
    stepTimeoutMs: num(e.STEP_TIMEOUT_MS, 20000), // waiting for a Fiber state inside one API call
    maxActiveOrders: num(e.MAX_ACTIVE_ORDERS, pub ? 5 : 25),
    // Public mode: browsers on other origins are refused unless listed (the page that the hub serves is same-origin).
    // CORS_ORIGINS="*" keeps the open CORS of the lab setup. HUB_ORIGINS_FILE adds origins, one per line, re-read when
    // the file changes (the supervisor writes the current tunnel origin there).
    corsOrigins: csv(e.CORS_ORIGINS, pub ? ["https://replaycourt.github.io"] : ["*"]),
    originsFile: str(e.HUB_ORIGINS_FILE, ""),
    trustProxy: str(e.HUB_TRUST_PROXY, pub ? "1" : "0") === "1", // client IP from Cf-Connecting-Ip / X-Forwarded-For
    rateApiPerMin: num(e.RATE_API_PER_MIN, pub ? 30 : 0), // per IP, every /api call except health and events; 0 = off
    rateOrdersPer10Min: num(e.RATE_ORDERS_PER_10MIN, pub ? 6 : 0), // per IP, POST /api/orders; 0 = off
    rateStreamsPerMin: num(e.RATE_STREAMS_PER_MIN, pub ? 20 : 0), // per IP, new /api/events connections; 0 = off
    ratePollPerMin: num(e.RATE_POLL_PER_MIN, pub ? 180 : 0), // per IP, GET /api/events/poll (a client polls every 2 s); 0 = off
    maxStreamsPerIp: num(e.MAX_STREAMS_PER_IP, pub ? 4 : 0), // per IP, open /api/events connections; 0 = off
    oneOrderPerItem: str(e.ONE_ORDER_PER_ITEM, pub ? "1" : "0") === "1", // 409 for an item that is claimed or sold
    catalogReset: str(e.CATALOG_RESET, pub ? "1" : "0") === "1", // archive the orders once every item is sold
    catalogResetDelaySec: num(e.CATALOG_RESET_DELAY_SEC, 30), // how long the sold-out stall stays visible
    maxStoredOrders: num(e.MAX_STORED_ORDERS, 150), // with catalogReset: archive the orders when there are more (none open)
    rebalance: str(e.REBALANCE, pub ? "1" : "0") === "1", // move liquidity back when a channel runs low
    rebalanceMs: num(e.REBALANCE_MS, 60000),
    rebalanceBuyerLowCkb: num(e.REBALANCE_BUYER_LOW_CKB, 1000), // buyer channel balance below this: the seller pays it back
    rebalanceRiderLowCkb: num(e.REBALANCE_RIDER_LOW_CKB, 300), // seller balance on the rider channel below this: the rider pays it back
    logLevel: str(e.HUB_LOG_LEVEL, "info"),
    ...overrides,
  };
  if (!["hold", "after"].includes(cfg.riderFeeMode)) throw new Error("RIDER_FEE_MODE must be hold or after");
  if (cfg.holdTimeoutSec * 1000 >= cfg.riderFinalExpiryMs) throw new Error("HOLD_TIMEOUT_SEC must be shorter than RIDER_FINAL_EXPIRY_MS");
  if (cfg.holdTimeoutSec * 1000 + cfg.riderTlcLimitMs >= cfg.sellerFinalExpiryMs) throw new Error("HOLD_TIMEOUT_SEC + RIDER_TLC_LIMIT_MS must be below SELLER_FINAL_EXPIRY_MS");
  return cfg;
}
