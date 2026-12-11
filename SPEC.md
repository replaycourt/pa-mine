# Pa-Mine — build spec (shared contract for all parts)

Entry for the Nervos "Show Me the Use Case: Fiber Network Product Hackathon". The deadline is **2026-12-18 23:59 UTC**, and we submit on 17 Dec.
Background: the market evidence and risks are in [docs/market.md](docs/market.md), the lab results in [hub/LAB.md](hub/LAB.md), and the node setup in [lab/README.md](lab/README.md). The rules and judging criteria are those of the official hackathon announcement.

## One-line pitch
Claim on live, pay at the door. When a buyer types "Mine" in a live-selling stream, their money is locked in a Fiber hold invoice. It is released to the seller only when the rider scans the buyer's delivery secret at the door. If the buyer refuses, the money goes back at once. No down-payment scams, no joy miners, no fake payment screenshots, no COD cash.

## Roles and Fiber nodes (testnet, set up with [`lab/`](lab/README.md))
| Role | Node | RPC | Notes |
|---|---|---|---|
| Buyer wallet ("demo wallet") | node1 | 127.0.0.1:8227 | The demo server drives it; in production it is the buyer's own Fiber wallet. Named as simulated. |
| Seller node (merchant, hub) | node2 | 127.0.0.1:8237 | Issues hold invoices, settles and cancels. |
| Rider node | node3 | 127.0.0.1:8247 | Receives the delivery fee over a channel from node2. |

Channels (all testnet, see `hub/LAB.md`). The amounts are what the opening node funds; the accepting node adds 100 CKB, so the funding cells on CKB hold 600, 3,100 and 1,100 CKB:
- node1 → node2: 500 CKB and 3,000 CKB, both private.
- node2 → node3: 1,000 CKB, public.

Fiber v0.10.1 makes the accepting node fund at least 100 CKB. node3 therefore contributes 100 CKB; in our lab it got its testnet CKB from a cooperative close of a short-lived channel whose close script pays node3. A new lab simply funds all three nodes from the faucet ([lab/README.md](lab/README.md)).

## Money
- Prices are shown in PHP (₱) at a fixed demo rate. Payments are in testnet CKB. `RATE_CKB_PER_PHP = 0.1` (₱350 → 35 CKB). Always label the rate as a demo rate, shown as "1 CKB = ₱10 · demo rate": testnet CKB stands in for a peso stablecoin and the rate is not the CKB market price (about ₱0.09 per CKB on 10 Dec 2026). CKB amounts appear only where they explain Fiber (channel balances, ticker, technical details), not next to every price.
- The rider fee is a fixed ₱60 → 6 CKB, paid by the seller to the rider on delivery.

## Secret custody (the core)
- The buyer's device creates `preimage = 32 random bytes` (WebCrypto) and `payment_hash = sha256(preimage)`. Only the hash leaves the device until delivery.
- The seller node creates a **hold invoice** with `payment_hash` (no preimage), using `hash_algorithm: sha256`.
- The delivery QR shows `pamine:<orderId>:<preimageHex>`.
- The rider app holds the order list (orderId, payment_hash, amount) and checks `sha256(preimage) == payment_hash` **locally and offline** before the handover.
- **Lab result (2026-12-10):** the buyer cannot pay two hold invoices with the same hash.
  - The rider node accepts such an invoice, but the payer node refuses the second `send_payment`: "Payment session already exists".
- **Chosen design: the chained hold** (`RIDER_FEE_MODE=hold`, the default). One secret releases both payees:
  - At ship time the rider node creates a hold invoice for the delivery fee with the **same** `payment_hash`, and node2 pays it. The fee is now locked for the rider.
  - At the door the hub verifies `sha256(preimage) == payment_hash` and settles the rider invoice first, so the seller's payment succeeds and node2 learns the secret, like the last hop of a route. Then it settles the seller invoice, so the buyer's payment succeeds.
  - Refusal or timeout cancels both holds: the buyer gets the price back and the seller gets the fee back.
  - Cancelling goes rider hold first, then seller hold.
  - TLC ordering: the buyer's TLC into the seller expires at least 24 h after payment (the invoice's `final_expiry_delta`). The rider TLC is capped at 8 h after ship (`tlc_expiry_limit`). So the seller can always collect what it paid out.
- **Fallback** (`RIDER_FEE_MODE=after`, also used automatically when locking the fee fails): after the settle, node3 creates a normal invoice and node2 pays it.

## Order states
`claimed` (invoice issued) → `locked` (buyer paid; hold accepted, payer `Inflight`) → `shipped` (rider assigned; in hold mode the delivery fee is locked too) → `delivered` (settled; seller paid; rider fee paid)
- Side exits:
  - `refused`: the rider marks a refusal → `cancel_invoice` on both holds → the buyer is refunded at once.
  - `expired`: the hold timed out (`HOLD_TIMEOUT_SEC`, default 2 h; the hub enforces it, because invoice expiry does not end a held payment) → refunded. An unpaid claim whose invoice expired also ends as `expired`.
- A "Steal" (stretch goal): a higher bid on the same item gets locked, and the earlier claim is cancelled and refunded.

## Hub API (Node 24, no framework; `hub/`)
Base URL: configurable, default `http://127.0.0.1:8790`. JSON throughout; CORS open for the web app.
- `GET  /api/catalog` → `[{id, title, pricePhp, image, seller}]`
- `GET  /api/state` → `{rate, riderFeePhp, orders:[Order], nodes:{buyer:{onchainCkb, channelCkb}, seller:{...}, rider:{...}}}`
- `GET  /api/events` → Server-Sent Events. Every event is `{type, at, orderId?, data}`, with types: `order.claimed`, `order.locked`, `order.shipped`, `order.delivered`, `order.refused`, `order.expired`, `payment.update`, `node.balance`.
- `POST /api/orders` `{itemId, buyer, paymentHash}` → `Order` (state `claimed`, with `invoice`)
- `POST /api/orders/:id/pay` → the demo wallet (node1) pays the invoice; the result is state `locked`.
- `POST /api/orders/:id/ship` `{rider}` → `shipped`
- `POST /api/orders/:id/deliver` `{preimage}` → verify the hash (400 and nothing settled on a mismatch), settle the rider hold, then the seller hold (or pay the fee after the settle in fallback mode) → `delivered`
- `POST /api/orders/:id/refuse` `{reason?}` → cancel both holds → `refused`
- Extras: `GET /api/orders`, `GET /api/orders/:id` and `GET /api/health`. The hub also serves `web/` at `/`.
- Errors are `{error}` with these codes: 400 bad input or wrong secret, 404 unknown order, 409 wrong state, 502 node refused, 503 node unreachable, 504 Fiber state not reached in time.
- Repeating a call on an order already in the target state returns the order (idempotent).

`Order = {id, itemId, title, pricePhp, amountCkb, buyer, rider?, state, paymentHash, invoice, createdAt, updatedAt, preimage?, fiber:{sellerInvoiceStatus, payerStatus, settleAt?, riderFeePaymentHash?, channelOutpoints:[...], riderFeeMode, riderFeeCkb, riderInvoice?, riderInvoiceStatus?, riderFeeStatus?, invoiceExpiresAt, lockedAt?, holdExpiresAt?, tlcExpiresAt?, riderFeeLockedAt?, riderPaidAt?, refundedAt?, payerError?, sellerPubkey, buyerWalletPubkey, riderPubkey}, timeline:[{at, state, note}]}`

Order fields:
- `preimage` appears only once the order is `delivered`; the settle reveals it anyway. Replays use it for the delivery QR.
- `channelOutpoints` lists the buyer → seller channel first, then the seller → rider channel.
- In hold mode `riderFeePaymentHash == paymentHash`.

Event `data` by type:
- `order.*`: the full Order snapshot after the change.
- `payment.update`: `{orderId, leg, role, paymentHash, status, …}`. `leg` and `role` are `"buyer"` or `"rider"`.
  - Buyer leg: `status` is the demo wallet's payment status, plus `sellerInvoiceStatus` and `payerStatus`.
  - Rider leg: `status` is the seller → rider payment status, plus `riderInvoiceStatus`, `riderFeeStatus` and `riderFeeMode`.
  - Because both legs share one hash in hold mode, tell them apart by `leg`, not by hash.
- `node.balance`: `{role, pubkey, onchainCkb, channelCkb, channels}`, one event per role whenever its numbers change.
- `/api/state.channels` has the shape `[{from, to, outpoint, txHash, index, capacityCkb, balances, public, channelId}]`.
  - `from` and `to` are roles.
  - `capacityCkb` is the on-chain funding cell capacity.

## Recorded run (for the hosted replay; `web/data/run-*.json`)
`{recordedAt, network:"testnet", rate, riderFeePhp, nodes:{buyer:{pubkey}, seller:{pubkey}, rider:{pubkey}}, channels:[{from,to,outpoint,capacityCkb}], events:[same shape as SSE events, with real payment hashes, invoices and tx/outpoint ids]}`
- Extra fields:
  - `finishedAt`, `rateLabel` and `riderFeeMode`
  - `catalog`, same as `/api/catalog`
  - `summary`: `{orders, delivered, refused, expired, sellerPaidCkb, riderPaidCkb, refundedCkb}`
  - `channels[].txHash`, `index` and `public`
  - `nodes.*.label`
  - `buyerSecret` in the `data` of the `order.claimed` event of every order that is never delivered. The recorder plays the buyer's device and knows its secret; the hub never sees it. Delivered orders reveal theirs in `order.delivered` anyway. With it, the replay shows the real QR of a refused order too.
- `events` starts with one `node.balance` event per role, holding the starting balances.

The backend records real runs with `hub/record.mjs`. The web app replays them in **Replay mode** at 1× or faster. In **Live mode** it talks to the hub. The UI always shows which mode is on.

## Web app (`web/`, static, no build step, vanilla JS + CSS)
- **Studio view** (desktop, `index.html`): three to four phone frames side by side — Live stream, Buyer, Seller, Rider — plus a slim event ticker with real payment hashes. This is the video and judge view.
- Every role also works standalone on mobile: `?role=buyer|seller|rider|live`.
- Visual quality matters as much as function, because humans judge the entry. The look is calm, trustworthy fintech ("mobile money": teal brand, gold for locked money, green for paid, line icons, tabular numbers, system fonts):
  - the live stream is a realistic, self-drawn camera frame, not a cartoon
  - motion only for state changes: a lock closes, a status chip changes, a balance counts, a card fades in
- Mocked and labelled as such: the live stream (a self-drawn camera frame of the seller holding each item, with simulated comments), the map and logistics, peso pricing, on- and off-ramps.

## Privacy and publishing rules
- Pseudonym only (`replaycourt`).
- Published files must not contain local paths, user names or machine names. Run `tools/leakscan.sh` before every commit: it checks for local home paths, the local user and machine names, NEAR credential folders, files and values that look like secrets, hex seeds, ed25519 key strings, private key blocks and GitHub tokens.
- Commits use the author `pa-mine <pa-mine@users.noreply.local>`, UTC dates and no tool signatures.
- Keys, node data and passwords stay in the git-ignored folders of the lab (`lab/nodes/`, `lab/secrets/`) and are never committed.
