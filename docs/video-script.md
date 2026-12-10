# Pa-Mine — demo video script

**Length:** 2:58 (window 2:30–3:00) · **Format:** 1920×1080, 30 fps, H.264 MP4 · **Sound:** no voice; the captions carry the story over a quiet synthesized pad · **Upload:** `https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4`

## What the video shows

Most of the video is a screen recording of the web app playing the **real recorded testnet run** that the hosted replay opens by default: `web/data/run-2026-12-10-1225.json` (CKB testnet, recorded 10 Dec 2026 at 12:25 UTC, fnn v0.10.1, rider fee as a chained hold with the same hash). It runs in **Replay** mode with **Let me tap** (`?intro=1&autopilot=0`), so every step a person takes in the real flow (Mine, Book rider, the scan, the hand-over, the refusal) is a visible tap on the phone where it happens. Nothing in the app is changed for the video.

| Order | Buyer | Item | Price | Ends | payment_hash |
|---|---|---|---|---|---|
| PM-1001 | Mika | Oversized denim jacket (ukay find) | ₱890 | delivered | `0x9590153ca7d93ce6df8bc95a15e4222cea3cfeca843c529c8936aca589c4d568` |
| PM-1002 | Rhea | Floral sundress, size M | ₱650 | refused, refunded | `0x19ff377f22bcbddf1267cf7b9eb27cd4910e294b9e2efcff3032579ab3827907` |
| PM-1003 | Paolo | Handwoven bayong bag | ₱480 | delivered | `0xf47112a6eaaae5416a0a871d49d8d48736b702cb12def5c269ec2254f8267508` |
| PM-1004 | Mika | White low-top sneakers, US 8 | ₱1,250 | delivered | `0xf99e87f525678fc90d5bf0670bf56d4aeb42234a419dbe082be0ccaf88a84c22` |

- The seller is Ate Joy's Ukay Live, the rider Kuya Ben. Each delivery pays him a ₱60 fee, locked at pick-up with the order's own hash.
- Testnet CKB stands in for a peso stablecoin at a demo rate of 1 CKB = ₱10, not the market price. The video names a CKB amount only where it explains Fiber: the jacket's hold invoice is 89 CKB.
- PM-1001's delivery reveals the preimage `0xa5ccd603049ea49446e905ecd6fb0e72dadf3e89376921b203b2958163b8353f`; the ticker shows it after the hand-over.
- The payments ran over the buyer → seller channel funded in [`0x680fe183…b043`](https://testnet.explorer.nervos.org/transaction/0x680fe183149bd67f7ab3dc927c0547178b3fc0dbca21d83007b1ed7948cbb043) (3,000 CKB).
- Totals of the run, shown by the replay's finale: 3 delivered, seller paid ₱2,620; 1 refused, ₱650 back at once; rider fees ₱180.

**The live order (scene 8).** The hosted site can only replay, so one scene shows **Live** mode: the same app, served by the hub, against the three running fnn v0.10.1 nodes of our lab on CKB testnet (buyer's demo wallet, seller, rider). It was recorded in real time on 10 Dec 2026, 16:42–16:43 UTC.

| Order | Buyer | Item | Price | Ends | payment_hash |
|---|---|---|---|---|---|
| PM-1005 | Mika | Retro graphic tee | ₱350 | delivered | `0xb2ea4d7bce6f07da3fc2b53457b5a5592c3e3331b5ed3e9ecbc59fd101cf06ef` |

- The hand-over revealed the preimage `0x5b5d089d4a23df63c223544a7c77e9acb7b4b0e658e0dd7c05c0bccbe1add6f3`.
- Next to the app, a terminal panel shows the nodes' own answers, polled every 0.12 s during the recording (UTC wall clock):
  - at the claim: seller `get_invoice` → Received, buyer `get_payment` → Inflight, 35 CKB in flight in the buyer's channel;
  - at the booking: rider `get_invoice` → Received, the seller's fee payment Inflight;
  - at the hand-over: rider and seller invoices Paid, both payments Success, all within 0.2 s of the tap.

## Look

- The app's calm mobile-money style throughout: light background, deep teal, gold for locked money, green for paid. There are no flying coins or bursts. Motion only marks a state change: a lock closes, a chip changes, a balance counts to its new value.
- **Camera:** nothing is ever cut mid-card. Overview moments show the complete four-phone studio; to point at one or two phones, the others are dimmed. For detail, the phone that matters moves out of the studio and stands whole next to a magnified copy (about 2×) of one complete card from its screen, outlined in gold on the phone. The explainer and the finale are zoomed as whole cards over the complete studio. Calm moves of about a second, cross-fades between scenes.
- **Caption band:** a deep teal band under the picture. White text, 46 px semibold, one or two lines, each on screen for at least 4 s; peso amounts in gold. The chapter sits at the bottom left; an honesty label at the bottom right.
- **Honesty labels:** “Real CKB testnet run · recorded 10 Dec 2026 · replayed”, “buyer's demo wallet is server-held”, “Testnet CKB stands in for a peso stablecoin · demo rate 1 CKB = ₱10”, “Live stream, comments and personas: simulated”, the speed of the time-lapse (3×), and in scene 8 “LIVE, real time · fnn v0.10.1 nodes on CKB testnet · 10 Dec 2026, 16:42 UTC · demo wallet server-held”. The app's own badges stay visible too: *Simulated stream*, *Map: mock*, *Replay*, and *Live · connected* in scene 8.
- **Title card:** “Pa-Mine · Claim on live. Pay at the door.” and “Built on Fiber Network (CKB) · testnet demo”. **End card:** the three one-liners for sellers, buyers and riders, the hosted replay and the code.

## Shot list

| # | Time | What we see | Captions |
|---|---|---|---|
| — | 0:00–0:06 | **Title card** on deep teal, fading in from black. | (on the card) “Pa-Mine · Claim on live. Pay at the door.” · “Built on Fiber Network (CKB) · testnet demo” · “A real CKB testnet run, recorded 10 Dec 2026, replayed in the Pa-Mine web app” |
| 1 | 0:05–0:28 | **The problem.** The live phone on the left: Ate Joy's simulated stream, comments flowing, the items changing. On the right, five fact cards: “Mine po!” (video commerce is about a quarter of Philippine e-commerce, ~475,000 sellers and stores); “Joy miners” (PhilSTAR Life quote); **86 %** non-delivery (CICC, 2024); “Fake proof” (an edited GCash screenshot for ₱11,874, the receipt drawn as an illustration); **23 %** cash on delivery and **~15 %** failed deliveries. Each card names its source. | “In Philippine live selling, you claim an item by typing “Mine”.” → “But “joy miners” claim and never pay. The seller loses the sale.” → “So sellers ask for a down payment first, and buyers get scammed.” → “Pay first, and the “proof” is a screenshot. Screenshots get faked.” → “The fallback is cash on delivery, where nearly 15 % of deliveries fail.” |
| 2 | 0:27–0:41 | **The idea.** The app's three-step explainer, zoomed: *Tap “Mine” on the live* · *The money rides with the parcel* · *Scan at the door*. “Let me tap” is tapped and the camera pulls back to the studio. | “Pa-Mine locks the price in a Fiber hold invoice the moment you tap “Mine”.” → “The seller gets the money only when the parcel is in your hands.” → “Here is a real CKB testnet run, recorded on 10 Dec 2026, replayed step by step.” |
| 3 | 0:41–1:02 | **Claim.** The studio, all four phones, mode badge *Replay · Real testnet run · 10 Dec 2026 · 12:25 UTC*. Focus on the live and buyer phones: Mika taps **Mine** on the denim jacket (₱890, #PM-1001). Buyer: “Secret made on this phone” and “Only its fingerprint was sent · sha256 0x9590153c…c4d568”. Seller and ticker: “Claimed #PM-1001 hold invoice · 89 CKB · hash 0x959015…c4d568”. The replay pauses here for a few seconds so the captions can be read. | “Four phones: the live stream, the buyer, the seller and the rider.” → “Mika taps “Mine” on the ₱890 denim jacket.” → “Her phone makes a secret. Only its SHA-256 hash leaves the phone.” → “The seller's Fiber node issues a hold invoice for that hash: 89 CKB.” |
| 4 | 1:02–1:17 | **Locked.** Buyer: “₱890 locked · paid only at delivery”, “Fiber hold invoice · payment Inflight”. Seller: “Locked for you ₱890”, card “Buyer paid · locked · Releases at delivery”. Then a 3× time-lapse of the studio: Rhea claims the floral sundress (₱650, #PM-1002) and Paolo the bayong bag (₱480, #PM-1003). | “Mika's demo wallet pays it. ₱890 is locked, not sent.” → “Ate Joy sees ₱890 locked for her, but she can't take it yet.” → “Rhea and Paolo claim too. Every claim is backed by locked money.” |
| 5 | 1:17–1:33 | **Ship.** Seller and rider phones: Ate Joy taps **Book rider** on #PM-1001 (“Booking locks the ₱60 rider fee with the same hash”). Rider: parcel card “₱890 locked for this parcel · Your ₱60 fee is locked by the same secret · no cash”, payment_hash 0x9590153c…, the mock map ride to the door. Rhea's dress is booked off camera. Buyer: “Your delivery code”, the QR for #PM-1001. | “Ate Joy books rider Kuya Ben. His ₱60 fee is locked with the same hash.” → “Kuya Ben sees ₱890 locked for the parcel. No cash to collect.” → “Mika's phone shows her delivery code: the secret behind the hash.” |
| 6 | 1:33–1:57 | **At the door, offline.** Buyer and rider phones. Kuya Ben taps **Scan buyer's code**, then **Try a fake code**: “No match · Fake code: its hash is not the one locked for this parcel. Keep the parcel.” **Scan again** → **Simulate scan**: Mika's QR lights up, the viewfinder reads it, “Code matches · This is the buyer's real secret. Checked on this phone, no network.” The three check rows: secret read from the QR, SHA-256 computed here (WebCrypto), same payment_hash as the parcel list. | “At the door, Kuya Ben scans the code. First, a fake one…” → “No match: its hash is not the one locked for this parcel. Keep the parcel.” → “A faked screenshot can't pass this. Only Mika's phone holds the secret.” → “Now Mika's real code: its SHA-256 matches the locked payment hash.” → “Checked right on the rider's phone, offline. No signal needed.” |
| 7 | 1:57–2:08 | **Paid at once.** **Hand over · get paid** → “Settling on Fiber…”. Rider: receipt “Hand-over verified · +₱60”. Buyer: “Delivered. ₱890 paid to Ate Joy.” Seller: settlement #PM-1001, +₱890 from @mika, rider fee −₱60 (same hash), net ₱830; “Received today ₱890”. | “Hand over: the secret settles both holds on Fiber.” → “Ate Joy is paid ₱890 and Kuya Ben ₱60, at once. No cash changes hands.” |
| 8 | 2:07–2:27 | **Live on Fiber testnet.** Split screen: on the left the studio in **Live** mode (badge *Live · 127.0.0.1:8790 · connected*), on the right the terminal panel with the nodes' RPC answers. Mika taps **Mine** on the retro tee (₱350, #PM-1005); the terminal shows the payment_hash, seller `get_invoice` → Received, buyer `get_payment` → Inflight. Ate Joy books Kuya Ben: rider `get_invoice` → Received. After the mock ride (3 s of it cut) Kuya Ben scans, the code matches offline, he hands over: rider and seller `get_invoice` → Paid, buyer `get_payment` → Success, channel balances move. Receipts: seller net ₱290, rider +₱60. | “Now live: the same app on running Fiber testnet nodes.” → “Mine: the seller node's invoice is Received, the buyer's payment Inflight.” → “Booking locked Kuya Ben's ₱60 fee on his node. The code matches, offline.” → “Hand-over: both invoices Paid, payment Success, in under half a second.” |
| 9 | 2:26–2:37 | **Why Fiber.** A comparison card in the app's style: who holds the money in transit, the refund and the proof at the door, for cash on delivery, pay first, an escrow company and Pa-Mine on Fiber (*nobody*, *instant, free*, *the buyer's secret*). | “Why Fiber? The money waits inside the payment channel: held, not taken.” → “No escrow company holds it. A refund is a cancel, not a transfer back.” |
| 10 | 2:36–2:48 | **Refusal, instant refund.** Rider phone: Rhea's parcel (#PM-1002, ₱650); Kuya Ben taps **Refused**. Buyer: “₱650 back in your wallet · Refunded at once, no fees, no chasing”, the available balance counts from ₱19,830 to ₱20,480. Ticker: “Refused #PM-1002 cancel_invoice · refund 0x19ff37…827907”. | “Rhea changed her mind about the dress. Kuya Ben taps “Refused”.” → “The hold is cancelled. ₱650 is back in Rhea's wallet at once, free.” |
| 11 | 2:47–2:58 | **Call to action.** The replay's finale “That was a real Fiber testnet run” with the totals of the recorded run (Mika's sneakers, ₱1,250, #PM-1004, and Paolo's bag were delivered off camera), then the **end card**: “Sellers: no joy miners. Buyers: no down-payment scams. Riders: paid at the door.”, **https://replaycourt.github.io/pa-mine/** and **https://github.com/replaycourt/pa-mine**, fading to black. | “The whole run: 3 delivered, 1 refused. ₱2,620 to the seller, ₱180 to the rider.” → (end card) |

## How it is made

- **Capture:** headless Chrome over the DevTools protocol plays the hosted web app. A capture script gives the page a virtual clock (timers, animation frames, CSS animations), so each video frame is rendered at an exact moment and saved at twice the resolution. The script taps the buttons on the phones; a quiet gold ring marks each tap.
- **Live scene:** recorded in real time, without the virtual clock, from the headless browser's screencast while the hub drove the lab's three nodes. A small watcher polled the nodes' JSON-RPC (`get_invoice`, `get_payment`, `list_channels`) every 0.12 s and logged each change with its time; the terminal panel shows exactly that log. One cut of 3 s removes part of the mock ride.
- **Edit:** the card zooms, the dimming of the other phones, the caption band, the fact cards and the title and end cards are composited frame by frame in the app's colours and fonts. The time-lapse uses every 3rd frame and says so on screen.
- **Sound:** no voice. The music is a quiet pad synthesized for the video, with no samples or downloads. The captions also ship as an `.srt` file.

## Before publishing

- Upload, then replace `https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4` in the README and in [submission.md](submission.md).
- Title: “Pa-Mine — claim on live, pay at the door (Fiber Network demo)”. Description: the project summary from [submission.md](submission.md) and the links `https://replaycourt.github.io/pa-mine/` and `https://github.com/replaycourt/pa-mine`. Attach the `.srt` captions.
- The numbers in scene 1 match [market.md](market.md); each fact card shows its source.
- If the app's look or the recorded run changes, record the video again from the new default run and update this script.
