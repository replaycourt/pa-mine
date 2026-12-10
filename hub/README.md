# Pa-Mine hub

The hub is the backend of Pa-Mine. It drives three Fiber nodes on CKB **testnet**: the buyer's demo wallet, the seller and the rider.

**What it does**
- Issues hold invoices for live-selling claims.
- Lets the demo wallet pay them.
- Locks the rider's delivery fee with the same payment hash.
- Settles both with the buyer's delivery secret, or cancels both on refusal.

**How it is built**
- Node 24, no npm dependencies.
- JSON-RPC to the nodes with `fetch`.
- A JSON file store.
- Server-Sent Events for the web app.

The contract with the web app is in [`../SPEC.md`](../SPEC.md). Lab findings are in [`LAB.md`](LAB.md).

## Run

**Prerequisites:** three fnn v0.10.1 testnet nodes. [`../lab/README.md`](../lab/README.md) sets them up step by step.
- Each RPC is bound to 127.0.0.1.
- Channels: buyer → seller, and seller → rider.
- The defaults match the lab layout:

| Role | RPC | P2P |
|---|---|---|
| buyer (demo wallet) | `http://127.0.0.1:8227` | `/ip4/127.0.0.1/tcp/8228` |
| seller | `http://127.0.0.1:8237` | `/ip4/127.0.0.1/tcp/8238` |
| rider | `http://127.0.0.1:8247` | `/ip4/127.0.0.1/tcp/8248` |

```bash
cd hub
node server.mjs                 # API on http://127.0.0.1:8790, also serves ../web at /
node test/e2e.mjs               # end-to-end test against the live nodes (starts its own hub on a free port)
node record.mjs                 # records a real session to ../web/data/run-<date>.json (run-<date>-<HHMM>.json if that exists)
node rebalance.mjs              # moves channel liquidity back: seller -> buyer (or --to seller: rider -> seller)
```

Every delivered order moves CKB buyer → seller → rider, about 262 CKB per recorded run. Run `rebalance.mjs` now and then so the demo wallet keeps enough outbound liquidity.

**On startup the hub:**
- refuses to run unless every node reports the CKB testnet genesis hash
- reconnects the peers buyer ↔ seller and seller ↔ rider when needed.

**Behaviour:**
- Open orders survive a restart. They live in `data/store.json`, which git ignores. To start Live mode with an empty order list, stop the hub and delete that file.
- The poller picks up where the hub stopped.

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `HUB_HOST`, `HUB_PORT` | `127.0.0.1`, `8790` | listen address |
| `HUB_DATA` | `data/store.json` | order store (relative to `hub/`) |
| `HUB_WEB_DIR`, `HUB_SERVE_WEB` | `../web`, `1` | static web app at `/` (`0` turns it off) |
| `FIBER_BUYER_RPC`, `FIBER_SELLER_RPC`, `FIBER_RIDER_RPC` | see table above | node RPC URLs |
| `FIBER_BUYER_P2P`, `FIBER_SELLER_P2P`, `FIBER_RIDER_P2P` | see table above | P2P addresses for the peer reconnect |
| `CKB_RPC_URL` | `https://testnet.ckbapp.dev/` | on-chain balances and channel capacities |
| `RATE_CKB_PER_PHP` | `0.1` | demo rate (₱350 → 35 CKB) |
| `RIDER_FEE_PHP` | `60` | delivery fee (6 CKB) |
| `RIDER_FEE_MODE` | `hold` | `hold`: the fee is locked at ship time with the buyer's hash. `after`: the fee is paid as a normal invoice after the settle |
| `INVOICE_EXPIRY_SEC` | `900` | time to pay a claim |
| `HOLD_TIMEOUT_SEC` | `7200` | a locked or shipped order older than this is cancelled and marked `expired` (refunded) |
| `SELLER_FINAL_EXPIRY_MS`, `RIDER_FINAL_EXPIRY_MS`, `RIDER_TLC_LIMIT_MS` | 24 h, 4 h, 8 h | TLC expiries. The rider TLC is capped with `tlc_expiry_limit` so that it always expires before the buyer's TLC into the seller. The hub checks hold timeout + rider cap < seller delta at startup |
| `POLL_MS`, `BALANCE_MS`, `ONCHAIN_MS`, `PEERS_MS` | 1000, 4000, 30000, 30000 | loop intervals |
| `MAX_ACTIVE_ORDERS` | `25` | guard for a public demo |
| `HUB_LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |

## API

All responses are JSON, and CORS is open. Errors come back as `{error}` with these status codes:

| Status | Meaning |
|---|---|
| 400 | bad input or wrong secret |
| 404 | unknown order |
| 409 | wrong state |
| 429 | too many open orders |
| 502 | a node refused |
| 503 | a node is unreachable |
| 504 | a Fiber state did not arrive in time; the poller keeps watching |

| Method and path | Body | Result |
|---|---|---|
| `GET /api/catalog` | | `[{id, title, pricePhp, image, seller}]` |
| `GET /api/state` | | `{network, rate, riderFeePhp, riderFeeCkb, riderFeeMode, orders, nodes, channels, hub}` |
| `GET /api/events` | | SSE. Each frame is `id: <seq>` plus `data: {type, at, orderId?, data}`. `Last-Event-ID` or `?since=<seq>` replays missed events |
| `GET /api/orders`, `GET /api/orders/:id` | | orders |
| `POST /api/orders` | `{itemId, buyer, paymentHash}` | 201 `Order` in state `claimed` with `invoice` |
| `POST /api/orders/:id/pay` | | the demo wallet pays. Returns `locked` once the hold is Received |
| `POST /api/orders/:id/ship` | `{rider}` | `shipped`. In `hold` mode the delivery fee is now locked on the rider node |
| `POST /api/orders/:id/deliver` | `{preimage}` | Checks that `sha256(preimage) == paymentHash` (400 and nothing settled if not). Then the rider settles, the seller settles, and the result is `delivered` |
| `POST /api/orders/:id/refuse` | `{reason?}` | Cancels the seller hold (the buyer is refunded) and the rider hold (the seller is refunded). The result is `refused` |

**Idempotency:** repeated calls on an order that is already in the target state return the order unchanged.

**The background poller:**
- locks claims that any Fiber wallet paid, not only the demo wallet
- marks unpaid claims `expired` when their invoice expires
- cancels holds older than `HOLD_TIMEOUT_SEC`
- retries a failed after-mode rider fee
- if the rider settled while the hub was down, settles the seller with the preimage the seller node learned.

## Logs

One line per event:

```
2026-12-10T11:32:46.156Z INFO  [hub engine] order delivered order=PM-1001 hash=0x3e9c8cb2…05fccc note="secret scanned at the door and verified; seller paid 35 CKB; rider r paid 6 CKB"
```

## Production notes

- The buyer's node is the demo wallet. In production the buyer pays from their own Fiber wallet, and the hub only sees the seller and rider nodes. The poller already handles outside payments.
- The deliver endpoint has no authentication in this demo. A real deployment puts the rider app behind a login.
- A real deployment uses longer TLC deltas (days) and a matching `HOLD_TIMEOUT_SEC` for multi-day deliveries.
