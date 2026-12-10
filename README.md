<h1 align="center">Pa-Mine</h1>

<p align="center"><b>Claim on live, pay at the door.</b><br>
Money locked from the moment a buyer types “Mine”, released only when the parcel is in their hands.</p>

<p align="center">
  <img alt="Fiber Network" src="https://img.shields.io/badge/Fiber%20Network-testnet-1f6feb">
  <img alt="CKB" src="https://img.shields.io/badge/CKB-testnet-3cc68a">
  <img alt="fnn" src="https://img.shields.io/badge/fnn-v0.10.1-555">
  <img alt="Hold invoices" src="https://img.shields.io/badge/hold%20invoices-external%20sha256-orange">
  <img alt="Hackathon" src="https://img.shields.io/badge/Show%20Me%20the%20Use%20Case-Fiber%20Product%20Hackathon-8a2be2">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue">
</p>

<p align="center">
  <a href="https://replaycourt.github.io/pa-mine/"><b>▶ Try the replay</b></a> ·
  <a href="https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4"><b>▶ Watch the video</b></a> ·
  <a href="#real-vs-mocked">Real vs mocked</a> ·
  <a href="#technical-breakdown">How it uses Fiber</a> ·
  <a href="docs/market.md">Market</a> ·
  <a href="docs/go-to-market.md">Go-to-market</a>
</p>

<p align="center"><img src="docs/img/hero.png" alt="Pa-Mine studio view: live stream, buyer, seller and rider phones side by side" width="900"></p>

---

## The problem

In the Philippines, buyers in a Facebook or TikTok live sale claim an item by typing **“Mine”**. Sellers then lose time and stock to **“joy miners”** who claim and never pay. So many sellers ask for a down payment first, and buyers fear exactly that: in 2025, **35 %** of the 18,633 cybercrime complaints to the national cybercrime centre (CICC) were consumer fraud, and in 2024 **86 %** of consumer-fraud complaints were about goods or services never delivered. The usual way out is cash on delivery: still **23 %** of Philippine e-commerce value in 2025, with **nearly 15 %** of COD deliveries failing in markets like the Philippines and Vietnam. Paying digitally has its own trick: edited e-wallet screenshots shown to sellers as “proof” of payment. Meanwhile video commerce has grown to about **a quarter** of Philippine e-commerce, with **475,000** sellers and stores. Sources and tags in [docs/market.md](docs/market.md).

## The product

**Pa-Mine** turns a “Mine” comment into money that is locked but not yet taken: the buyer's phone creates a secret, and the seller's Fiber node issues a hold invoice for its hash. At the door the rider scans the buyer's QR, checks the secret offline with one hash, and the seller and the rider are paid in seconds. If the buyer refuses, the hold is cancelled and the money is back at once, with no escrow company in between.

## Try it in 60 seconds

| | |
|---|---|
| **1. Open the replay** | **[replaycourt.github.io/pa-mine](https://replaycourt.github.io/pa-mine/)** — the studio view replays a **real recorded Fiber testnet run** (the mode badge says *Replay*). Press play; 1× or faster. |
| **2. Follow one order** | “Mine” → the price locked in the buyer's wallet (**locked**) → parcel with the rider (**shipped**) → QR scan at the door → paid on the seller and rider phones (**delivered**). |
| **3. Watch a refusal** | The second order is refused at the door: the hold is cancelled and the money is back in the buyer's wallet at once (**refused**, buyer refunded). |
| **4. Check it is real** | The event ticker shows the real payment hashes and invoices of that run. Channel funding on CKB testnet: [buyer → seller, 3,000 CKB](https://testnet.explorer.nervos.org/transaction/0x680fe183149bd67f7ab3dc927c0547178b3fc0dbca21d83007b1ed7948cbb043) (the channel that carried the recorded payments). |
| **5. One role per phone** | Open [`?role=buyer`](https://replaycourt.github.io/pa-mine/?role=buyer), [`?role=seller`](https://replaycourt.github.io/pa-mine/?role=seller), [`?role=rider`](https://replaycourt.github.io/pa-mine/?role=rider) or [`?role=live`](https://replaycourt.github.io/pa-mine/?role=live) on a mobile. |
| **6. The full live run** | The **video** (**https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4**) shows the recorded run and, at 2:08–2:27, one order in **Live mode** against three running Fiber testnet nodes, next to the nodes' own RPC answers (invoice Received → Paid, payment Inflight → Success), which a static page cannot host. To run it yourself on testnet, follow [lab/README.md](lab/README.md). |

## How it works

```mermaid
flowchart LR
    A["Buyer types<br/><b>MINE!</b>"] --> B["Buyer's phone<br/>creates secret S<br/>sends only H = sha256(S)"]
    B --> C["Seller's Fiber node<br/>hold invoice for H"]
    C --> D["Buyer pays<br/>₱350 <b>locked</b><br/>(not yet the seller's)"]
    D --> E["Rider picks up<br/>seller locks the fee<br/>to the rider with H<br/><b>shipped</b>"]
    E --> F{"At the door"}
    F -->|"buyer shows QR with S<br/>rider app: sha256(S) == H<br/>(offline)"| G["settle_invoice(S)<br/>rider first, then seller<br/>both paid<br/><b>delivered</b>"]
    F -->|"buyer refuses<br/>or no-show"| H["cancel_invoice(H)<br/>money back at once<br/><b>refused</b>"]
    D -.->|"not delivered within<br/>the hold timeout"| I["holds cancelled<br/>refunded automatically<br/><b>expired</b>"]
```

| | Buyer | Seller | Rider |
|---|---|---|---|
| **Today** | pays first and hopes, or pays cash at the door | ships to joy miners, or asks for a down payment; COD money days later | carries cash, risks fake orders and fake payment proofs |
| **With Pa-Mine** | money locked, not sent: it comes back if the parcel doesn't come | the claim is backed by locked money from the first second | one scan proves payment; fee paid on delivery |

<p align="center">
  <img src="docs/img/claim.png" alt="Buyer phone: ₱890 locked, paid only at delivery" width="220">
  <img src="docs/img/door-scan.png" alt="Rider phone: the delivery code matches, checked offline" width="220">
  <img src="docs/img/refund.png" alt="Refusal: ₱650 back in the buyer's wallet at once" width="220">
</p>

## Why Fiber

Pa-Mine needs a payment state that ordinary wallets in its markets don't offer: **held, but not yet taken**, and released by a secret that a third person can check at a doorstep.

| | Who holds the money during delivery | Refund if the buyer refuses | Proof at the door |
|---|---|---|---|
| Cash on delivery | the rider, in cash; the seller is paid days later | nothing to refund; the seller pays return shipping | cash |
| Pay first by e-wallet | the seller | only if the seller sends it back | a screenshot, which can be faked |
| Down payment | the seller | only if the seller sends it back | — |
| Marketplace checkout | the platform | platform process | platform app |
| A database flag or an escrow company | the operator | operator process | operator app |
| **Pa-Mine on Fiber** | **nobody**: a conditional payment inside the buyer's payment channel | **instant and free**: the cancelled hold never moved | **the buyer's secret**, checked offline with one SHA-256 |

- **Why not a database?** A database can *record* that money is held, but someone still has to *hold* it. A Fiber hold invoice locks the funds in the payment channel itself. The seller cannot take them without the buyer's secret, and the buyer cannot pull them back while the hold is live.
- **Why not an escrow company?** An escrow company is a middleman that holds funds, sets fees and decides disputes. With hold invoices, no one in the middle ever holds the money, and a refund is a cancellation, not a transfer back.
- **Why not a card hold?** A card authorisation needs a card and usually lasts about 7 days online. In the Philippines, e-wallets (41 %) and cash on delivery (23 %) carry most e-commerce value. A Fiber hold works from any Fiber wallet and can last up to 14 days.
- **Why it is native to CKB:** channels are funded and closed on CKB L1, the hash algorithm is chosen per invoice (`sha256`, which every phone's WebCrypto can compute), and UDT channels can carry a stablecoin when one is routable on mainnet.

The tags (V, S, I) behind these claims are in [docs/market.md](docs/market.md#competitors-and-alternatives).

## Real vs mocked

<a id="real-vs-mocked"></a>

| Part | Status | Notes |
|---|---|---|
| Fiber nodes (fnn v0.10.1, CKB testnet) for buyer, seller and rider | ✅ **Real** | three nodes; channels funded on CKB testnet |
| Hold invoice with an **external** sha256 payment hash | ✅ **Real** | the seller node never sees the secret before delivery |
| Secret created on the buyer's device (WebCrypto) | ✅ **Real** | only the hash leaves the device until the handover |
| Lock → settle → seller paid | ✅ **Real** | `new_invoice` (hash only) → buyer pays → `settle_invoice` |
| Refusal → cancel → buyer refunded | ✅ **Real** | `cancel_invoice`; the buyer's payment fails with `InvoiceCancelled` and the funds stay in the buyer's channel |
| Offline check at the door | ✅ **Real** | the rider app compares `sha256(secret)` with the cached `payment_hash` without network |
| Rider fee paid on delivery | ✅ **Real** | a second hold invoice on the rider node with the **same** payment hash, paid by the seller node when the rider picks up the parcel; the buyer's secret releases both (see [Rider payout](#rider-payout)) |
| Event ticker with payment hashes and invoices | ✅ **Real** | from the hub's event stream, or from the recorded run in Replay mode |
| Hosted interface | 🟡 **Replay of a real run** | the static site replays a recorded testnet run; there is no hosted Live mode. Live mode needs running nodes and the hub: one live order is shown in the video (2:08–2:27, with the nodes' RPC answers), and [lab/](lab/README.md) sets it up on your machine |
| Buyer wallet | 🟡 **Simulated custody** | the demo server drives the buyer's node (“demo wallet”). In production the buyer pays from their own Fiber wallet |
| Hold timeout → `expired` | ✅ **Real, not in the replay** | the hub cancels both holds of an order that is not delivered within 2 h (`HOLD_TIMEOUT_SEC`) and refunds the buyer; tested end to end with a 4 s timeout. The recorded run has no expired order |
| “Steal” (higher bid replaces a claim) | 🔴 **Not built** | a stretch goal that did not make it into the build; on the roadmap |
| Live video and comments | 🔴 **Mocked** | a self-drawn camera frame of the seller holding each item, with simulated comments |
| Map, couriers, logistics | 🔴 **Mocked** | animation only |
| Peso prices | 🔴 **Mocked** | testnet CKB stands in for a peso stablecoin at a fixed **demo rate** of 1 CKB = ₱10 (₱350 → 35 CKB; rider fee ₱60 → 6 CKB). This is not the CKB market price (about ₱0.09 per CKB on 10 Dec 2026); in production the buyer pays a stablecoin over Fiber |
| On-ramp and off-ramp (e-wallet ↔ Fiber) | 🔴 **Not built** | the biggest gap to real use; see [risks](docs/market.md#risks) |
| Identity, phone numbers, accounts | 🔴 **Mocked** | demo names only |

## Technical breakdown

<a id="technical-breakdown"></a>

### Nodes

| Role | Fiber node | What it does |
|---|---|---|
| Buyer (“demo wallet”) | node 1 | pays hold invoices; in production this is the buyer's own wallet (browser node via `fiber-js`, or a mobile wallet behind a hosted LSP) |
| Seller (merchant hub) | node 2 | issues hold invoices, settles and cancels them, pays the rider fee |
| Rider | node 3 | receives the delivery fee |

Channels: buyer → seller and seller → rider, funded on CKB testnet. The **hub** (`hub/`, Node 24, no framework) is the only component that talks to the nodes' JSON-RPC on `127.0.0.1`; the browser never reaches a node directly. The **web app** (`web/`, static, vanilla JS) shows four phones side by side (live, buyer, seller, rider), and each role also runs alone on a phone. The API contract is in [SPEC.md](SPEC.md).

### Order lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant BP as Buyer phone
    participant HUB as Hub
    participant SN as Seller node (fnn)
    participant BN as Buyer node (fnn, demo wallet)
    participant RA as Rider app
    participant RN as Rider node (fnn)
    BP->>BP: secret = 32 random bytes, hash = sha256(secret)
    BP->>HUB: POST /api/orders {itemId, paymentHash: hash}
    HUB->>SN: new_invoice {amount, payment_hash: hash, hash_algorithm: sha256}
    SN-->>HUB: hold invoice (claimed)
    HUB->>BN: send_payment {invoice}
    BN-->>SN: TLC held, seller invoice Received (locked)
    HUB->>RN: new_invoice {fee, payment_hash: hash, hash_algorithm: sha256}
    HUB->>SN: send_payment to the rider hold, tlc_expiry_limit 8 h
    SN-->>RN: TLC held, rider invoice Received (shipped)
    HUB->>RA: parcel list {orderId, hash, amount}
    Note over BP,RA: At the door, the buyer shows the QR "pamine:orderId:secret"
    RA->>RA: sha256(secret) == hash ? (offline)
    RA->>HUB: POST /api/orders/:id/deliver {preimage: secret}
    HUB->>RN: settle_invoice {payment_hash, payment_preimage: secret}
    RN-->>SN: rider fee paid, the seller node learns the secret
    HUB->>SN: settle_invoice {payment_hash, payment_preimage: secret}
    SN-->>BN: buyer payment Success, seller paid (delivered)
    Note over HUB,RN: Refusal or timeout instead: cancel_invoice on the rider node, then on the seller node. Both payments fail with InvoiceCancelled (refused or expired)
```

### Hold invoices with an external hash

- The seller node creates the invoice with **only** `payment_hash` (no preimage) and `hash_algorithm: "sha256"`. Fiber then treats it as a hold invoice: the incoming payment is locked until `settle_invoice` or `cancel_invoice` is called ([Fiber RPC docs](https://github.com/nervosnetwork/fiber/blob/develop/crates/fiber-lib/src/rpc/README.md), [hold invoices in the Fiber docs](https://www.fiber.world/docs/concept/payments/hold-invoice)).
- `sha256` is chosen over `ckb_hash` because every phone browser can compute it with WebCrypto, with no library and no network.
- Measured in our lab on CKB testnet (fnn v0.10.1, 10 Dec 2026): a 500 CKB channel was ready in **55 s**; five 1 CKB payments over the direct channel took **28–33 ms** each with **zero** fee; a hold invoice with an external hash settled (payer `Inflight` → `Success`, payer learns the preimage) and cancelled (payer `Failed` / `InvoiceCancelled`, funds back), each within about 2 s including polling. A second invoice with the same hash on the **same** node is refused (`invoice already exists`).
- Through the hub on the lab channels: the lock takes about **165 ms**, locking the rider fee at pick-up about **170 ms**, both settles at the door about **325 ms**, and a refund **165–330 ms** ([hub/LAB.md](hub/LAB.md)).
- **Lock signal:** an order becomes `locked` when the seller node reports the hold invoice as `Received` (`get_invoice`): the buyer's TLC has arrived and is held, and the buyer's payment is `Inflight`. `POST /pay` waits for exactly this. The hub's poller uses the same signal, so a claim paid from any other Fiber wallet locks too.
- **Expiry and the delivery window:**
  - A claim must be paid within 15 min (the invoice `expiry`), or it ends `expired`.
  - A held payment does **not** end with the invoice expiry (lab test D). So the hub enforces its own hold timeout: an order that is not delivered within **2 h** of the lock (`HOLD_TIMEOUT_SEC`, a demo value) is cancelled on both nodes and marked `expired`, and the buyer is refunded.
  - The seller invoice sets a `final_expiry_delta` of **24 h**, so the buyer's TLC outlives that window (payers add random padding; we measured 36 h to 324 h). The rider's TLC is capped at **8 h** after pick-up with `tlc_expiry_limit`.
  - fnn requires a `final_expiry_delta` of at least 160 min (also its default); we tested 24 h, 7 days and 14 days. A real deployment uses multi-day values and a matching hold timeout for multi-day deliveries.

### Offline verification at the door

- At pickup, the rider app caches the order manifest: `orderId`, `payment_hash` and amount. No secrets.
- The buyer's QR holds `pamine:<orderId>:<preimageHex>`. The rider app computes `sha256(preimage)` and compares it with the cached hash. No signal is needed, and no screenshot can pass, because only the buyer's phone ever had the preimage.
- The rider hands over the parcel when the check is green. The settle request goes to the hub as soon as the rider is online again; it must arrive before the hold timeout (2 h in the demo).

### Settle and cancel

| Event | Hub calls | Seller invoice | Buyer payment | Rider invoice | Seller → rider payment |
|---|---|---|---|---|---|
| delivered | `settle_invoice {payment_hash, payment_preimage}` on the rider node, then on the seller node | `Paid` | `Success` | `Paid` | `Success` |
| refused | `cancel_invoice {payment_hash}` on the rider node, then on the seller node | `Cancelled` | `Failed` (`InvoiceCancelled`), funds stay with the buyer | `Cancelled` | `Failed`, the fee stays with the seller |
| expired: hold timeout | the same two cancels, started by the hub's poller after 2 h | `Cancelled` | `Failed` (`InvoiceCancelled`) | `Cancelled` | `Failed` |
| expired: claim never paid | none; the invoice expires after 15 min | `Expired` | — | — | — |

The delivered and refused rows were checked on the nodes' RPCs in a live browser test; the hold timeout is covered by the hub's end-to-end test.

### Rider payout

<a id="rider-payout"></a>

- **In the build: a chained hold with the same hash** (`RIDER_FEE_MODE=hold`, the default).
  - When the rider picks up the parcel, the rider node creates a hold invoice for the fee (₱60 → 6 CKB at the demo rate) with the buyer's `payment_hash`, and the seller node pays it. The fee is now locked for the rider, as the price is locked for the seller.
  - At the door the hub checks `sha256(secret) == payment_hash`. Then the rider node settles first: the seller's payment succeeds, and the seller node learns the secret, like the last hop of a route. Then the hub settles the seller's hold, and the buyer's payment succeeds. One secret pays both.
  - The seller does not depend on the hub for its part: once the seller node had learned the secret from the rider leg, fnn settled the buyer's hold by itself 20–60 s later in our tests. The hub settles at once anyway, and its poller finishes such orders after a restart.
  - Refusal or timeout cancels the rider hold first, then the seller hold: the buyer gets the price back, and the seller gets the fee back.
  - The rider's TLC (at most 8 h after pick-up) always expires before the buyer's TLC into the seller (at least 24 h after payment), so the seller can always collect what it paid out. The hub checks this at startup.
- **Rejected after the lab test:** the buyer pays two hold invoices with the same hash, one on the seller node and one on the rider node. The buyer's node refuses the second payment ("Payment session already exists"), because fnn keys payment sessions by hash. Details in [hub/LAB.md](hub/LAB.md).
- **Fallback:** if locking the fee fails at pick-up, or with `RIDER_FEE_MODE=after`, the rider node issues a normal invoice after the settle, and the seller node pays it.

### Trust model

| Actor | Can | Cannot |
|---|---|---|
| Seller | cancel a hold (refund the buyer) | take the money without the buyer's secret |
| Buyer | refuse at the door (money returns) | pull money back while the hold is live, or fake a payment |
| Rider | prove payment offline; trigger settlement with the secret; collect the fee locked at pick-up | settle without the buyer's QR (a rider who scans and keeps the parcel is the same risk as a COD rider who keeps the cash) |
| Hub operator | relay calls; in this demo it also runs the buyer's demo wallet | hold funds: they sit in channels, not in an account |

Known limits: the exchange at the door is “QR for parcel”, so it needs the same face-to-face moment as COD; a lost buyer phone means a lost secret (the parcel returns like a failed COD; roadmap: encrypted backup); holds last 14 days at most. See [docs/market.md#risks](docs/market.md#risks).

## Run it locally

Node 24 is all you need for the app: no `npm install`, no build step.

```bash
# Replay mode only, no Fiber nodes needed
node web/serve.mjs        # http://127.0.0.1:8080/
```

**Live mode** needs three fnn v0.10.1 nodes on CKB testnet (buyer, seller, rider) with channels buyer → seller and seller → rider. **[lab/README.md](lab/README.md)** sets them up step by step in about 30 minutes: download fnn from the official release and verify its checksum, create the keys, get testnet CKB from the [Nervos Pudge Faucet](https://faucet.nervos.org), start the nodes, open the channels, run the hub and open Live mode. It works in Git Bash on Windows and in bash on Linux and macOS.

```bash
cd lab
./get-fnn.sh && ./init.sh # fnn v0.10.1 (sha256 checked), keys and passwords
./start-nodes.sh          # in a terminal of its own; then fund and open the channels (lab/README.md, steps 4-5)
cd ../hub
node server.mjs           # hub API and web app on http://127.0.0.1:8790/ (open /?mode=live)
node test/e2e.mjs         # end-to-end test against the nodes
node record.mjs           # record a new run for Replay mode into web/data/
```

- **Fiber nodes:** [lab/README.md](lab/README.md), including the lab tests. Lab results: [hub/LAB.md](hub/LAB.md).
- **Hub:** [hub/README.md](hub/README.md) has the environment variables and the API.
- **Web app:** [web/README.md](web/README.md) has the URL parameters (`?mode`, `?role`, `?run`, `?hub`). Live mode talks to the hub (default `http://127.0.0.1:8790`); Replay mode plays `web/data/run-*.json`.

## Market and go-to-market

- **Who:** Filipino live sellers (pre-loved, ukay-ukay, pasabuy), their buyers and their riders. Next: Indonesian COD sellers; a pilot in Kenya through the CKB community.
- **Why now:** video commerce is about a quarter of Philippine e-commerce and growing; joy miners, down-payment scams and fake screenshots are everyday words there.
- **Revenue idea:** 1 % of settled orders, nothing on refused ones, against COD fees of about 2–4 % and payouts days later.
- **First users:** 20 hand-picked sellers who already ask for deposits; a “money locked until it arrives” badge in the live overlay; riders as a channel, because they are paid at the door.

Details: [docs/market.md](docs/market.md) · [docs/go-to-market.md](docs/go-to-market.md) · [docs/user-validation.md](docs/user-validation.md)

## Roadmap

| When | What |
|---|---|
| **Hackathon (Dec 2026)** | testnet demo: hold invoices with buyer-held secrets, offline door check, settle, refund, rider fee; replay site and video |
| **Next 3 months** | buyer's own wallet (`fiber-js` browser node, then a hosted LSP for mobile); stablecoin amounts; “Steal” bids; 20-seller validation in the Philippines; Kenya testnet pilot |
| **6 months** | mainnet pilot; offline-first rider app; encrypted secret backup with a release-only arbiter; return-shipping bond so refusals don't cost the seller |
| **12 months** | hosted merchant nodes through an LSP for many sellers; pasabuy and pre-orders (holds up to 14 days); Indonesia COD; courier API; order history as a basis for seller credit |

The plan, milestones and stop criteria are in [docs/go-to-market.md](docs/go-to-market.md#milestones).

## Team

**replaycourt**: a solo builder who designs, codes and documents the product **with AI coding agents**, as the hackathon rules allow. The agents help write the code and these documents; the Fiber flows in the demo are recorded from real testnet runs, not simulated.

## License

[MIT](LICENSE) © 2026 replaycourt
