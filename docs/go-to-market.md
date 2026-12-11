# Pa-Mine — go-to-market

Plan as of **10 December 2026**. Targets and channels are our plan (**I**); evidence behind them is tagged in [market.md](market.md). Nothing here has been launched, and nobody has been contacted yet.

## The honest starting point

Pa-Mine solves a daily problem for Filipino live sellers, but real-money use needs two things that do not exist yet for Philippine buyers: a way to move pesos from an e-wallet into a Fiber wallet, and a stable asset routed on Fiber mainnet ([risks](market.md#risks)). So we run two tracks side by side:

| Track | Who | Money | Goal |
|---|---|---|---|
| **A. Prove demand where the pain is** | Filipino live sellers, their buyers and riders | testnet and seeded promo balances first | show that sellers want locked claims and buyers accept them |
| **B. Prove real payments where the wallets are** | sellers, riders and buyers in the CKB community, starting in Kenya | real CKB on mainnet, small amounts | show settle and refund working with real money and real riders |

Track A tells us whether the market wants it; track B tells us whether it works with real money. Both feed the same product.

## 1. The first 20 sellers (Philippines)

**Who.** Sellers on Facebook Live or TikTok Live who:

- sell one-off items (pre-loved clothing, ukay-ukay, pasabuy, collectibles), so a claimed item cannot be sold twice while it waits;
- already ask for deposits or payment first, or write “No joy miners / bogus buyers” in their live titles and group rules. These are public signals; we look for them, we do not guess;
- go live at least weekly and ship through a rider or courier they already use.

**Where we find them.**

- public Facebook groups for ukay-ukay, pre-loved and pasabuy selling, and the sellers who post their lives there;
- TikTok live sellers in the same categories;
- referrals: every seller in the pilot introduces one or two seller friends (the live-selling scene is a network of mutual followers);
- in Kenya, through the CKB community (section 3).

**The offer (for the first 20).**

- No fee for three months.
- We set up the seller page, the badge and the rider list with them, in one video call.
- A launch live together: we explain on the seller's stream, in Taglish, what “locked until it arrives” means for the buyer.
- Promo balances: during track A, new buyers get a small seeded balance so their first claim does not wait for an on-ramp. This is an acquisition cost we pay, capped per buyer.

**Onboarding in 15 minutes.**

1. The seller opens the seller page and names her items (or pastes the live link).
2. She adds the badge to her live (section 4) and pins the claim link in the comments.
3. She adds her usual rider; the rider installs the rider app.
4. One test order end to end, refused once and delivered once, so she sees both outcomes.

**What we measure.** Claims → locks, locks → delivered, refusals at the door against her own COD baseline, minutes from scan to payout, and whether she keeps using it after the free months.

## 2. Riders as a channel

Riders meet every buyer and work for many sellers. In Pa-Mine they gain something concrete: **the fee is paid the moment the buyer's code scans green**, and they carry no cash.

- **Start with the riders the 20 sellers already use.** Each seller brings her rider; the rider then sees which of his other sellers still run COD.
- **Rider referral:** a bonus for every seller a rider brings who settles 20 orders (amount set in the pilot).
- **The rider app has to earn its place:** works offline at the door, one big green or red result, payout history. If it needs signal at every gate, riders will drop it.
- **Rider groups:** independent motorcycle riders organise in public Facebook groups; we go there after the first riders can show their own payouts.

## 3. Kenya pilot through the CKB community

Kenya is where the CKB community is already working with real merchants and real mobile-money users:

- Dular ran a pilot with 30 users on Fiber with M-Pesa deposits and published its findings (V, [market.md](market.md) [20]).
- The CKB ecosystem updates report a Kenyan merchant trial of a Fiber POS in preparation and community tours that onboard new wallets (V, [market.md](market.md) [28]).
- Instagram and WhatsApp sellers deliver by boda rider with pay on delivery, and fake M-PESA confirmations are a known fraud (S, [market.md](market.md) [17][18]).

**Pilot shape.** 5 sellers, 5 riders and their buyers, recruited through the community's public channels and builders. Testnet first, then small mainnet amounts in CKB. Buyers who already hold CKB pay directly; the rest get a seeded promo balance. Success: 100 settled orders, every refusal refunded within seconds, riders paid at the door.

**Not done yet:** we have not contacted anyone in Kenya or anywhere else. Partners named in our research are candidates, not partners.

## 4. The live-overlay badge

The badge is the product's advertisement, shown to every viewer of every live:

> 🔒 **Pa-Mine: your money is locked until it arrives**
> Claim → pay → we hold nothing. Refused? Money back at once.

- **Formats:** an overlay for OBS, Streamlabs or StreamYard; a printable stand card for sellers who stream from a phone; a pinned-comment template with the claim link.
- **The loop:** viewers see the badge → claim with a lock → get the parcel or the refund → ask other sellers “Pa-Mine ba kayo?” → those sellers join. The badge links to the seller's page, so every live is also a sign-up page for buyers.
- **The badge is earned:** it is shown only by sellers whose last 30 days have no unresolved orders. That keeps it a trust signal, not a sticker.

## 5. Pricing

| Who | Price |
|---|---|
| Seller | **1 % of each settled order**; nothing on refused or expired orders; first three months free for pilot sellers |
| Buyer | free |
| Rider | free; receives the delivery fee set by the seller |
| Later | a surcharge for long holds (pasabuy and pre-orders up to 14 days), because they lock liquidity longer |

Why 1 %: below the 2–4 % COD fees of Indonesian couriers (Philippine COD fees not verified yet) and well below marketplace fee stacks, while covering the locked liquidity and routing ([unit economics](market.md#unit-economics)).

## 6. Funnel and metrics

| Step | Metric | Pilot target (I) |
|---|---|---|
| Claim | share of “Mine” claims that lock money | ≥ 60 % |
| Lock | median seconds from claim to locked | ≤ 20 s |
| Delivery | share of locked orders delivered | ≥ 90 % |
| Refusal | refusals at the door vs the seller's COD baseline | below half of the baseline |
| Refund | refund time after a refusal, p95 | ≤ 10 s |
| Payout | seconds from scan to seller paid | ≤ 10 s |
| Retention | sellers still active after 30 days | ≥ 60 % |
| Riders | riders who would ask another seller to use it | ≥ 4 of 5 |

## Milestones

<a id="milestones"></a>

| By | Product | Users and market | Proof we expect |
|---|---|---|---|
| **3 months (March 2027)** | buyer's own browser wallet (`fiber-js`); offline-first rider app; stablecoin amounts on testnet; “Steal” bids | 20 seller, 10 buyer and 5 rider interviews in the Philippines; 10 sellers agree to a pilot; Kenya testnet pilot with 5 sellers and 5 riders | 200 testnet orders across real lives; the hypotheses in [user-validation.md](user-validation.md) answered |
| **6 months (June 2027)** | mainnet pilot; mobile wallet through a hosted Fiber LSP; encrypted backup of the buyer's secret with a release-only arbiter; return-shipping bond so refusals don't cost the seller | 20 active sellers and their riders on mainnet (Kenya first, the Philippines when a funding path exists); one funding partner for buyers | 1,000 settled orders; claim → lock ≥ 60 %; 30-day seller retention ≥ 60 % |
| **12 months (December 2027)** | hosted merchant nodes for many sellers through an LSP; pasabuy pre-orders on holds of up to 14 days; courier API; order history as a basis for seller credit | 300 active sellers; Indonesia COD sellers as the second market | 20,000 settled orders a month (≈ ₱8 M GMV at ₱400 average, ≈ ₱80,000 monthly revenue at 1 %) |

**What would make us stop or change course (I).**

- Fewer than 5 of 20 sellers report unpaid claims or deposit problems in their last month of lives: the pain is smaller than we think.
- Claim → lock stays below 30 % even with promo balances: buyers do not accept locking at the claim.
- No funding path for Philippine buyers within six months: move the main effort to Kenya and to CKB-native sellers.

## Team needs

Pa-Mine is built by **replaycourt**, a solo builder working with AI coding agents. Going to market needs a Filipino co-founder or partner who lives in the live-selling scene (Taglish onboarding, seller relationships) and a partner for rider operations. The hackathon's post-event support asks for a team; adding these people is the first non-technical step.
