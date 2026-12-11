# Pa-Mine — CKBoost submission texts

The texts of the CKBoost submission, one block per field, ready to paste. The text inside each block is plain (no Markdown), so it pastes cleanly into a form. All links are filled in: the hosted replay https://replaycourt.github.io/pa-mine/, the code https://github.com/replaycourt/pa-mine and the video https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4.

The “real vs mocked” text below matches the current build; check it again if the build changes.

---

## Project name

```text
Pa-Mine
```

## Tagline

```text
Claim on live, pay at the door: money locked from "Mine" until the parcel is in your hands.
```

## Project summary (≤ 100 words; this one is 99)

```text
Pa-Mine ends ghost claims and payment scams in live selling. When a buyer types "Mine" in a Facebook or TikTok live, the price is locked in a Fiber hold invoice whose secret only the buyer's phone knows. At the door, the rider scans the buyer's QR, the app checks the secret offline with one hash, and the seller and the rider are paid in seconds. If the buyer refuses, the hold is cancelled and the money is back at once. No joy miners, no down-payment scams, no fake payment screenshots, no COD cash, and no escrow company holding anything.
```

## Problem

```text
In Philippine live selling, buyers claim items by typing "Mine". "Joy miners" claim and never pay, so sellers ask for payment first, and buyers fear exactly that: 35% of the 18,633 complaints to the Philippine cybercrime centre (CICC) in 2025 were consumer fraud, and 86% of 2024's consumer-fraud complaints were about goods or services never delivered. The fallback is cash on delivery, still 23% of Philippine e-commerce value in 2025, where nearly 15% of deliveries fail and sellers wait days for their money. Edited e-wallet screenshots are shown as "proof" of payment. Trust fails in both directions.
```

## Target audience

```text
Primary: Filipino live sellers of one-off items (pre-loved and ukay-ukay clothing, pasabuy, collectibles) on Facebook Live and TikTok Live, their buyers, and the riders who deliver for them. Video commerce is about a quarter of Philippine e-commerce GMV, with about 475,000 sellers and stores (+90% in a year), and 47% of Filipino live sellers in Ninja Van's survey go live every day.
Next: Indonesian COD sellers (64% of surveyed online shoppers use COD; couriers charge 2-4% COD fees).
Pilot: sellers and boda riders in Kenya, through the CKB community, where fake M-PESA confirmations are a known fraud.
```

## Market research

```text
Key facts (full sources and tags V/S/I in docs/market.md):
- Philippine digital economy US$36B GMV in 2025, e-commerce more than 60% of it; e-commerce US$28B in 2026 (e-Conomy SEA 2025 and 2026, as reported in the press).
- Video commerce about one quarter of Philippine e-commerce GMV; ~475,000 sellers and stores, +90% year on year (e-Conomy SEA 2025).
- Payment mix 2025: e-wallets 41%, cash on delivery 23%, account-to-account 13% (Worldpay Global Payments Report 2026).
- Nearly 15% failed deliveries in COD-heavy markets such as the Philippines and Vietnam (McKinsey 2022).
- 47% of Filipino live sellers go live daily vs 31% across Southeast Asia (Ninja Van, 2023).
- Maya, a Philippine payments company, calls joy reservers "especially common" in Philippine live selling and advises merchants to require payment first.
- CICC: consumer fraud 35% of 2025 complaints; 86% of 2024 consumer-fraud complaints were non-delivery.
Our sizing (an estimate): video commerce of roughly US$5.5-7B a year, of which about US$1.3-1.6B would be paid in cash at the door if it matched the 23% COD average. At a 1% fee that is a ceiling of about US$13-16M a year in the Philippines alone.
Alternatives: COD (2-4% fees at Indonesian couriers, Philippine rates not verified; payout days later), pay-first e-wallet transfers (scam risk, fake screenshots), deposits, marketplace checkouts (Shopee PH: 2.24% transaction fee plus about 8.5-10.5% commission), card holds (need a card, ~7 days). None gives an informal seller a payment that is locked but not yet taken.
```

## User validation

```text
We have not run interviews or pilots yet, and we do not claim any. What we have is public evidence: news coverage of joy miners (PhilSTAR Life 2021, Interaksyon 2022), a payments company describing joy reservers and buyers who reject orders on delivery (Maya Business 2024), seller guides that call deposits standard practice, a reported fake GCash screenshot case (PhilNews 2026), riders losing money to fake orders (PhilNews 2020), fake M-PESA confirmations shown to sellers in Kenya (K24 2026), and a Fiber wallet pilot in Kenya whose users rated reliability lowest (Dular 2026).
Our plan (docs/user-validation.md): 20 seller, 10 buyer and 5 rider interviews in the Philippines and 10 in Kenya, using past-behaviour questions and a commitment ask at the end; a comprehension test of the 2-minute replay; a badge smoke test; then pilot lives that measure claim-to-lock, refusals at the door against each seller's own COD baseline, and refund and payout times. Eight hypotheses have pass/fail thresholds and decision rules written down before we start.
```

## Product-market fit

```text
Both sides of the trade want the same moment: sellers want commitment before they hold an item, and buyers want their money safe until the parcel arrives. Pa-Mine locks the money at the claim and releases it at the door, so joy miners never reach the packing table and buyers never pay into the void. Sellers already pay for this problem with deposits that cost them buyers, COD fees, failed deliveries and payouts days later. The wedge is narrow: one moment ("Mine"), one proof (the QR), one outcome (paid or refunded), without leaving Facebook or TikTok. What still has to become true: Philippine buyers need a way to fund a Fiber wallet in pesos and a stable asset on Fiber mainnet. Our validation tests demand first; our Kenya pilot tests real payments where the CKB community already has wallets.
```

## User acquisition strategy

```text
1. The first 20 sellers: hand-picked from public pre-loved, ukay-ukay and pasabuy seller groups, choosing sellers who already ask for deposits or post "No joy miners / bogus buyers" in their live titles. Three months without fees, a 15-minute onboarding call and a launch live together.
2. The live badge: "Pa-Mine: your money is locked until it arrives" as an overlay or stand card. Every live advertises the product to its viewers, who then ask other sellers for it. The badge is shown only by sellers with no unresolved orders.
3. Riders as a channel: riders are paid at the door and carry no cash, and each works for several sellers. Every pilot seller brings her rider; riders get a referral bonus per seller who settles 20 orders.
4. Kenya pilot through the CKB community: 5 sellers and 5 boda riders, testnet first, then small CKB amounts on mainnet.
5. Seeded promo balances for first-time buyers, so the first claim does not wait for an on-ramp.
```

## Team name and members

```text
Team: replaycourt
Members: replaycourt, a solo builder (product, code, design, documentation) working with AI coding agents, as the hackathon rules allow.
```

## Hosted product interface

```text
https://replaycourt.github.io/pa-mine/
The hosted site replays a real recorded run on Fiber testnet (the mode badge says "Replay"), about 2 minutes at 1x; the event log shows the real hold invoices, payment hashes and preimages of that run. Live mode on testnet: https://replaycourt.github.io/pa-mine/?mode=live talks to a public hub with three Fiber testnet nodes until judging ends; every claim, lock, settle and refusal there is a real hold invoice. Each role also opens alone on a phone: ?role=buyer, ?role=seller, ?role=rider, ?role=live. lab/README.md in the repository sets up the same nodes on testnet in about 30 minutes.
```

## Video demonstration

```text
https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4
About 3 minutes, narrated by a synthetic voice (Piper TTS, made locally) with captions. Most of it replays the real testnet run recorded on 10 Dec 2026: claim, lock, ship, the offline scan at the door, settle with seller and rider paid, and a refusal that cancels the hold. One order, at around 2:00, runs live against our three Fiber testnet nodes, next to the nodes' own RPC answers. The refusal is from the recorded run.
```

## Code access

```text
https://github.com/replaycourt/pa-mine
README.md is the entry point: real-vs-mocked table, technical breakdown and how to run it locally. lab/README.md sets up the three Fiber testnet nodes step by step (fnn download with checksum, keys, faucet, channels) for Live mode; hub/README.md and web/README.md cover the hub and the web app. MIT licensed.
```

## Technical breakdown and how the project uses Fiber

```text
Three Fiber nodes (fnn v0.10.1, CKB testnet): buyer (demo wallet), seller (merchant hub) and rider. Channels buyer->seller and seller->rider are funded on CKB L1.
1. Claim: the buyer's phone creates a 32-byte secret with WebCrypto and sends only its SHA-256 hash.
2. Hold invoice: the seller node calls new_invoice with that payment_hash and hash_algorithm sha256, without a preimage, so it cannot settle on its own.
3. Lock: the buyer pays; the payment stays in flight (locked) until the seller node settles or cancels it.
4. Door: the rider app has cached the order manifest (order id, payment_hash, amount). The buyer's QR carries the secret; the app checks sha256(secret) == payment_hash offline. A screenshot cannot pass.
5. Settle: when the rider picks up the parcel, the seller node pays a second hold invoice on the rider node with the same payment_hash, so the delivery fee is locked too. At the door the hub verifies the secret; the rider node settles first, and the seller node learns the secret like a hop in a route. Then the seller node settles the buyer's hold. One secret pays seller and rider.
6. Refusal: the hub cancels the rider hold, then the seller hold; the buyer's payment fails with InvoiceCancelled and the funds never leave the buyer's channel. An order that is not delivered within the hold timeout (2 hours in the demo) is cancelled the same way and marked expired, because a held payment does not end with the invoice expiry.
Measured on testnet in our lab (10 Dec 2026): channel ready in 55 s; payments over a direct channel in 28-33 ms with zero fee; through the hub, the lock takes about 165 ms and both settles at the door about 325 ms.
Why Fiber and not a database or an escrow company: a database can record that money is held, but someone must still hold it. A Fiber hold invoice locks the money inside the payment channel itself, so nobody in the middle holds funds, the seller cannot take it without the buyer's secret, and a refund is a free, instant cancellation rather than a transfer back.
Stack: hub in Node 24 without a framework (the only component that talks to the nodes' JSON-RPC, on localhost); static web app in vanilla JS with studio, buyer, seller, rider and live views; recorded runs for the hosted replay.
```

## What is fully working and what is mocked

```text
Real (Fiber testnet): three fnn nodes and their channels; hold invoices with an external SHA-256 hash; the secret created on the buyer's device; lock, settle (seller paid) and cancel (buyer refunded); the offline hash check in the rider app; the rider fee as a second hold with the same hash, released by the same secret; the hold timeout that cancels and refunds an undelivered order (tested end to end, not in the recorded replay); the event stream with real payment hashes and invoices; the recorded runs used by the hosted replay.
Simulated: the buyer wallet is a node driven by our demo server ("demo wallet"), shared by the three demo buyers; in production the buyer pays from their own Fiber wallet. The hosted site replays a real recorded run and offers Live mode against our public testnet hub (https://replaycourt.github.io/pa-mine/?mode=live); one live order is also shown in the video (at around 2:00) next to the nodes' RPC answers.
Mocked: the live stream (a self-drawn camera frame of the seller holding each item) and its comments, the map and logistics, peso prices (testnet CKB stands in for a peso stablecoin at a fixed demo rate of 1 CKB = PHP 10, not the market price), on- and off-ramps, identities and phone numbers.
Not built: "Steal" (a higher bid replacing a claim) is on the roadmap, not in the demo.
```

## Future roadmap

```text
3 months (March 2027): buyer's own browser wallet (fiber-js); offline-first rider app; stablecoin amounts on testnet; "Steal" bids. Users and market: 20 seller, 10 buyer and 5 rider interviews in the Philippines; 10 sellers agree to a pilot; Kenya testnet pilot with 5 sellers and 5 riders.
6 months (June 2027): mainnet pilot; mobile wallet through a hosted Fiber LSP; encrypted backup of the buyer's secret with a release-only arbiter; return-shipping bond so refusals don't cost the seller. Users and market: 20 active sellers and their riders on mainnet (Kenya first, the Philippines when a funding path exists); one funding partner for buyers.
12 months (December 2027): hosted merchant nodes for many sellers through an LSP; pasabuy pre-orders on holds of up to 14 days; courier API; order history as a basis for seller credit. Users and market: 300 active sellers; Indonesia COD sellers as the second market.
```

## Go-to-market strategy

```text
Two tracks. Track A proves demand where the pain is: 20 Filipino live sellers who already ask for deposits, free for three months, with the "money locked until it arrives" badge on every live and seeded promo balances for first-time buyers. Track B proves real payments where wallets already exist: a Kenya pilot through the CKB community with 5 sellers and 5 boda riders, testnet first, then small mainnet amounts.
Pricing: 1% of settled orders, nothing on refused or expired orders; buyers and riders free. COD costs sellers 2-4% at Indonesian couriers (Philippine rates not verified) plus days of waiting.
Milestones: 3 months, interviews done and 200 testnet orders across real lives; 6 months, 20 active sellers on mainnet and 1,000 settled orders; 12 months, 300 active sellers and 20,000 settled orders a month.
We stop or change course if fewer than 5 of 20 sellers report unpaid claims, if fewer than 30% of claims lock money even with promo balances, or if no funding path for Philippine buyers appears within six months (then Kenya and CKB-native sellers come first).
```

## AI usage

```text
AI usage: AI coding agents helped research the market, write code and draft the documentation. Every Fiber flow in the demo was run on testnet and recorded from those real runs; the numbers in our documents are linked to their sources and tagged as verified, secondary or our own estimate.
AI tooling allowance: not claimed.
```
