# Lab results (CKB testnet, fnn v0.10.1, 2026-12-10)

Three local Fiber nodes on CKB testnet: node1 is the buyer's demo wallet, node2 the seller, node3 the rider.
The lab scripts and tests are in [`../lab/`](../lab/README.md), which also sets up the three nodes from scratch. Node data and keys stay in its git-ignored folders.

## Channels

| From → to | Funding | Public | Outpoint |
|---|---|---|---|
| node1 → node2 | 500 CKB (node2 adds 100 CKB) | no | `0x4fff8e19…9300376700000000` |
| node1 → node2 | 3,000 CKB (node2 adds 100 CKB) | no | `0x680fe183…48cbb04300000000` |
| node2 → node3 | 1,000 CKB (node3 adds 100 CKB) | yes | `0x18473ee5…badbcb6000000000` |

Each channel was ChannelReady 50–90 s after `open_channel`.

**The accepting node must fund at least 100 CKB.**
- `accept_channel` with `funding_amount: 0` fails with "The funding amount (0) should be greater than or equal to 10000000000". A `one_way` channel fails the same way.
- So a rider node without on-chain CKB cannot receive a channel in v0.10.1.
- How node3 got its CKB without the faucet: node1 opened a 300 CKB channel to node2 just for this and closed it cooperatively with `shutdown_channel` and `close_script` = node3's lock script. node1's side (300 CKB) landed on node3's address. No key left any node.

## The decisive test: one secret, two payees

Script: [`lab/tools/two-payee-test.mjs`](../lab/tools/two-payee-test.mjs). All amounts are CKB on testnet.

| Test | What was tried | Result |
|---|---|---|
| A | The buyer pays two hold invoices with the same hash: one on the seller, one on the rider (routed via the seller) | **Refused by the payer.** The rider node accepts the invoice, and a dry run finds the route (fee 0.001 CKB). But the second `send_payment` from node1 fails: "Payment session already exists, stop start new payment actor for Hash256(…)". Payment sessions are keyed by hash, so one wallet cannot pay two invoices with the same hash. |
| B | The buyer pays the seller's hold invoice. The seller pays a rider hold invoice with the **same hash**. The rider settles with the secret, then the seller settles | **Works.** The rider hold is Received after 203 ms. The rider settle turns the seller's payment to Success, and the seller learns the preimage. The seller settle turns the buyer's payment to Success. All invoices Paid; fees 0 on direct channels. |
| E | Refusal in design B: the seller cancels, then the rider cancels | The buyer's payment is Failed (`InvoiceCancelled`) 57 ms after the seller cancels; the seller's payment to the rider stays Inflight until the rider cancels, then it is Failed too. All balances back to the cent. |
| C | Cancel a hold while the payer is Inflight | Payer Failed (`InvoiceCancelled`) 56 ms after `cancel_invoice`; balances restored exactly. A later `settle_invoice` is refused: "Invoice is already cancelled". |
| D | Invoice expiry | An unpaid hold invoice turns Expired at its expiry, and paying it then fails: "invoice is expired". A **held** (Received) invoice does not expire with the invoice expiry: still Received 20 s after it, and `settle_invoice` still works (Paid, payer Success). A hold is bounded only by the TLC expiry: `final_expiry_delta` must be ≥ 9,600,000 ms (160 min, also the default); 24 h, 7 d and 14 d are accepted. |

## Decision

- **Chosen design: the chained hold (B), with the fallback kept.**
  - The buyer pays one hold invoice to the seller.
  - At hand-over to the rider, the seller locks the delivery fee in a hold invoice on the rider node with the buyer's hash.
  - At the door, the one secret settles both: the rider first (like the last hop of a route), then the seller.
  - Refusal or timeout cancels both holds.
- **Fallback (SPEC):** if locking the fee fails, the hub pays the rider a normal invoice after the settle. `RIDER_FEE_MODE=after` forces this mode.
- **The hub enforces its own hold timeout** (`HOLD_TIMEOUT_SEC`, default 2 h), because invoice expiry does not end a hold.
- **TLC ordering protects the seller.** It must never pay the rider without being able to collect from the buyer.
  - **Measured:** payers pad the TLC expiry at random. The buyer's TLC into the seller expired 36 h to 324 h after payment, always at least the invoice's `final_expiry_delta` (24 h).
  - **The rider TLC is capped:** `send_payment` with `tlc_expiry_limit` = 8 h. That is the rider's 4 h final delta plus the 4 h channel delta; a cap of 5 h finds no path. Measured expiry: 8.0 h after shipping.
  - **Result:** the rider TLC (≤ ship time + 8 h ≤ pay time + 10 h) always expires before the buyer's TLC (≥ pay time + 24 h). The hub checks this inequality at startup.
  - **On refusal or timeout the hub cancels the rider hold first, then the seller hold.**
  - **Residual risk:** a rider node that refuses to cancel, and later gets the secret from the buyer, could still claim the fee (6 CKB) until its TLC expires. It is bounded by the fee and needs the buyer's help.

## Hub end-to-end test (`hub/test/e2e.mjs`)

- 21/21 checks passed, in `hold` and in `after` mode (rerun on 10 Dec 2026).
- Typical API latencies against the live testnet channels:

| Call | Latency | Fiber steps |
|---|---|---|
| pay | ~165 ms | payment until the hold is Received |
| ship | ~170 ms | rider fee lock |
| deliver | ~325 ms | two settles, both payments Success |
| refuse | 165–330 ms | cancel until the payer is Failed |

- The test also covers:
  - validation, a wrong secret (400, nothing settled) and idempotent repeats
  - a hold timeout (expired, both holds cancelled, balances restored)
  - a hub restart with open orders
  - recovery after the rider settled while the hub was down: the poller settles the seller with the preimage it learned from its own payment
  - the same, when the seller node has already settled the buyer's hold by itself (see below): the poller marks the order delivered.

## Live mode in the browser

The web app in Live mode (headless Chrome, `/?mode=live` on the hub), against the three nodes, checked through the hub API and each node's RPC:

| Order | Flow | payment_hash | Final Fiber states |
|---|---|---|---|
| PM-1001 | Mine → locked → Book rider → the buyer's QR decoded and pasted into the rider phone → offline match → hand-over | `0x74b286f3…aa58cd35` | seller invoice Paid, buyer payment Success, rider invoice Paid, seller → rider payment Success |
| PM-1002 | Mine → locked → Book rider → a wrong code (no match on the phone; the deliver API answers 400, nothing settled) → Refused | `0xbccaf502…c8bfbaa7` | seller invoice Cancelled, buyer payment Failed (InvoiceCancelled), rider invoice Cancelled, seller → rider payment Failed |

Lock in about 150 ms, hand-over about 300 ms. The channel balances were back to the cent after the refusal.

## The seller node settles by itself

Once the seller node has learned the secret from its own payment to the rider (same hash), fnn settles the buyer's held payment **without** a `settle_invoice` call: 23 s and 58 s after the rider settled, in two tests. It behaves like a routing hop.
- Good for the seller: it gets paid even if the hub dies right after the rider scanned.
- The hub still settles at once. It treats "already settled" as success, and its poller marks such orders delivered.
