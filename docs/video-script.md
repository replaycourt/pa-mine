# Pa-Mine — demo video script

**Length:** 2:59 (window 2:30–3:00) · **Format:** 1920×1080, 30 fps, H.264 MP4 · **Sound:** an English voice-over (a synthetic voice made locally with Piper TTS) and two quiet UI sounds, no music · **Upload:** `https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4`

## What the video shows

Most of the video is a screen recording of the web app playing the **real recorded testnet run** that the hosted replay opens by default: `web/data/run-2026-12-10-1225.json` (CKB testnet, recorded 10 Dec 2026 at 12:25 UTC, fnn v0.10.1, rider fee as a chained hold with the same hash). It runs in **Replay** mode with **Let me tap** (`?intro=1&autopilot=0&motion=off`), so every step a person takes in the real flow (Mine, Book rider, the scan, the hand-over, the refusal) is a visible tap on the phone where it happens. The replay is captured from the app as it is on the `publish` branch after the jury-review fixes (`d4efd30`): the buyer phone says it is a **shared demo wallet** (node1, shared by Mika, Rhea and Paolo), a refusal reads “Hold cancelled. Nothing was taken.”, and a fake code gets no green tick. Nothing in the app is changed for the video.

| Order | Buyer | Item | Price | Ends | payment_hash |
|---|---|---|---|---|---|
| PM-1001 | Mika | Oversized denim jacket (ukay find) | ₱890 | delivered | `0x9590153ca7d93ce6df8bc95a15e4222cea3cfeca843c529c8936aca589c4d568` |
| PM-1002 | Rhea | Floral sundress, size M | ₱650 | refused, hold cancelled | `0x19ff377f22bcbddf1267cf7b9eb27cd4910e294b9e2efcff3032579ab3827907` |
| PM-1003 | Paolo | Handwoven bayong bag | ₱480 | delivered | `0xf47112a6eaaae5416a0a871d49d8d48736b702cb12def5c269ec2254f8267508` |
| PM-1004 | Mika | White low-top sneakers, US 8 | ₱1,250 | delivered | `0xf99e87f525678fc90d5bf0670bf56d4aeb42234a419dbe082be0ccaf88a84c22` |

- The seller is Ate Joy's Ukay Live, the rider Kuya Ben. Each delivery pays him a ₱60 fee, locked at pick-up with the order's own hash.
- Testnet CKB stands in for a peso stablecoin at a demo rate of 1 CKB = ₱10, not the market price. The video names a CKB amount only where it explains Fiber: the jacket's hold invoice is 89 CKB (shown in the ticker).
- PM-1001's delivery reveals the preimage `0xa5ccd603049ea49446e905ecd6fb0e72dadf3e89376921b203b2958163b8353f`; the ticker shows it after the hand-over.
- The payments ran over the buyer → seller channel funded in [`0x680fe183…b043`](https://testnet.explorer.nervos.org/transaction/0x680fe183149bd67f7ab3dc927c0547178b3fc0dbca21d83007b1ed7948cbb043) (funding cell 3,100 CKB: 3,000 from the buyer's node plus the 100 CKB the seller's node adds when it accepts the channel).
- Totals of the run, shown by the replay's finale: 3 delivered, seller paid ₱2,620; 1 refused, its ₱650 hold cancelled, nothing taken; rider fees ₱180.

**The live order (scene 8).** The replay is a recording, so one scene shows **Live** mode (the hosted site now offers it too, at `?mode=live`): the same app, served by the hub, against the three running fnn v0.10.1 nodes of our lab on CKB testnet (buyer's demo wallet, seller, rider). It was recorded in real time on 11 Dec 2026, 13:29 UTC, before the jury-review fixes, so its buyer phone still shows the earlier header “Pa-Mine wallet · demo”; the order it shows was delivered, so no refusal wording appears in it.

| Order | Buyer | Item | Price | Ends | payment_hash |
|---|---|---|---|---|---|
| PM-1007 | Mika | Retro graphic tee | ₱350 | delivered | `0xcf87a455b413a2b5f0fb73c386cae366ccd076f412b7bbb19d81f42ad1d2dc0e` |

- The hand-over revealed the preimage `0x1381ce67895c4400a1a414573ab2a190bb1b999d2c7115f79c1134329eacb138`.
- Next to the app, a terminal panel shows the nodes' own answers, polled every 0.12 s during the recording (UTC wall clock):
  - at the claim: seller `get_invoice` → Received, buyer `get_payment` → Inflight, 35 CKB in flight in the buyer's channel;
  - at the booking: rider `get_invoice` → Received, the seller's fee payment Inflight;
  - at the hand-over: the rider invoice Paid 0.03 s after the tap, the seller invoice Paid and the buyer payment Success 0.28 s after it.

## Voice

- **Engine:** [Piper](https://github.com/rhasspy/piper) 2023.11.14-2, the official Windows build (MIT licence). It runs offline on the PC; no cloud TTS.
- **Voice:** `en_US-ljspeech-high` from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) (repository licence MIT). Model card: a US English female voice trained by Bryce Beattie on the [LJ Speech dataset](https://keithito.com/LJ-Speech-Dataset/); dataset licence: public domain. No attribution is required; the end card credits it anyway (“Narration: synthetic voice made locally with Piper TTS (MIT licence) · voice en_US-ljspeech-high, trained on the LJ Speech dataset (public domain)”).
- **Also tried:** `en_GB-cori-high` (an earlier cut was narrated with it) and `en_US-norman-medium`, both public domain. 15-second samples of all three are kept with the video files, so the voice can be switched.
- **Settings:** length scale 1.15 (a calm pace), 0.32 s between sentences. Loudness −16 LUFS integrated, true peak at most −1.5 dBTP.
- **Spellings for the voice:** “Pah mine” (Pa-Mine), “Ah teh Joy” (Ate Joy), “Kooya Ben” (Kuya Ben), “Meeka” (Mika), “lyve” (live as in a live stream), “C K B”, “test net”. Numbers are spoken in words (“eight hundred ninety pesos”); the captions show them as ₱890.
- **UI sounds:** a soft lock tick when money is locked and a short two-note chime when it is paid, synthesized for the video and kept quiet under the voice.

## Look

- The app's calm mobile-money style throughout: light background, deep teal, gold for locked money, green for paid. No flying coins or bursts.
- The replay is recorded with the app's reduced-motion setting (`?motion=off`), so every frame shows finished content: no card is ever half faded in, no balance is caught mid-count.
- **Camera:** each shot is one complete, still layout, and nothing inside a frame moves or fades by itself. A change of view is a cut or a full-frame crossfade between two complete frames.
  - Overview moments show the complete four-phone studio; to point at one or two phones, the others are dimmed.
  - For detail, one whole phone stands next to a magnified copy (about 2×) of one complete card from its screen; the card is outlined in gold on the phone.
  - The explainer and the finale are shown as whole cards, zoomed over the complete studio.
- **Caption band:** a deep teal band under the picture. White text, 46 px semibold; peso amounts in gold. The captions are the narration, word for word, timed to the voice. The chapter sits at the bottom left; an honesty label at the bottom right.
- **Honesty labels:**
  - “Real CKB testnet run · recorded 10 Dec 2026 · replayed”
  - “shared demo wallet (node1), server-held”
  - “Testnet CKB stands in for a peso stablecoin · demo rate 1 CKB = ₱10”
  - “Live stream, comments and personas: simulated”
  - the speed of the time-lapse (3×)
  - in scene 8: “LIVE, real time · fnn v0.10.1 nodes on CKB testnet · 11 Dec 2026, 13:29 UTC · demo wallet server-held”

  The app's own badges stay visible too: *Simulated stream*, *Map: mock*, *Replay*, and *Live · connected* in scene 8.
- **Title card:** “Pa-Mine · Claim on live. Pay at the door.” and “Built on Fiber Network (CKB) · testnet demo”.
- **End card:** the three one-liners for sellers, buyers and riders, the hosted replay, the code and the voice credit.

## Shot list and narration

The narration column is spoken as written; the burned-in captions show the same words (the `.srt` file has them with times).

| # | Time | What we see | Narration |
|---|---|---|---|
| — | 0:00–0:05 | **Title card**, fading in from black. | 0:01 “This is Pa-Mine. Claim on live, pay at the door.” |
| 1 | 0:05–0:26 | **The problem.** The live phone on the left: Ate Joy's simulated stream, comments flowing. On the right, five fact cards with their sources: “Mine po!” (video commerce is about a quarter of Philippine e-commerce, ~475,000 sellers and stores); “Joy miners”; **86 %** non-delivery (CICC, 2024); “Fake proof” (an edited GCash screenshot for ₱11,874, drawn as an illustration); **23 %** cash on delivery and **~15 %** failed deliveries. | 0:05 “In Philippine live selling, you claim an item by typing ‘Mine’.” → 0:11 “‘Joy miners’ claim and never pay.” → 0:13 “So sellers want payment first, and buyers get scammed.” → 0:18 “And screenshots of payments get faked.” → 0:20 “Cash on delivery? Nearly 15 % of those deliveries fail.” |
| 2 | 0:26–0:42 | **The idea.** The app's three-step explainer as a whole card: *Tap “Mine” on the live* · *The money rides with the parcel* · *Scan at the door*. Then “Let me tap”. | 0:26 “Pa-Mine locks the price in a Fiber hold invoice when you tap ‘Mine’…” → 0:32 “…and pays the seller only when the parcel is in your hands.” → 0:35 “This is a real CKB testnet run, recorded on 10 December and replayed.” |
| 3 | 0:42–1:00 | **Claim.** The studio, mode badge *Replay · Real testnet run · 10 Dec 2026 · 12:25 UTC*. Live and buyer phones: Mika taps **Mine** on the denim jacket (₱890, #PM-1001); the buyer phone's header reads “Hi, Mika · Shared demo wallet · node1” and “Shared by Mika, Rhea and Paolo”. Buyer phone with its order card magnified: “Secret made on this phone”, “Only its fingerprint was sent · sha256 0x9590153c…c4d568”. Seller phone with the ticker magnified: “Claimed #PM-1001 hold invoice · 89 CKB · fibt89000000…pzvjvd · hash 0x959015…c4d568”. | 0:42 “Four phones: the live stream, the buyer, the seller and the rider.” → 0:48 “Mika taps ‘Mine’ on a ₱890 denim jacket.” → 0:52 “Her phone makes a secret and sends only its hash.” → 0:56 “The seller's Fiber node issues a hold invoice for that hash.” |
| 4 | 1:00–1:14 | **Locked.** Buyer: “₱890 locked · paid only at delivery”, “Fiber hold invoice · payment Inflight” (soft lock tick). Seller: “Locked for you ₱890”. Then a 3× time-lapse: Rhea claims the floral sundress (₱650, #PM-1002) and Paolo the bayong bag (₱480, #PM-1003). | 1:00 “The shared demo wallet pays it. The money is locked, not sent.” → 1:05 “Ate Joy sees it locked for her, but can't take it yet.” → 1:10 “Two more buyers claim. Every claim is backed by locked money.” |
| 5 | 1:14–1:31 | **Ship.** Seller and rider: Ate Joy taps **Book rider** on #PM-1001 (“Booking locks the ₱60 rider fee with the same hash”). Rider phone with its parcel card magnified: “₱890 locked for this parcel · Your ₱60 fee is locked by the same secret · no cash”. Buyer phone with the delivery code for #PM-1001. | 1:15 “Ate Joy books Kuya Ben. His ₱60 fee is locked with the same hash.” → 1:21 “He sees the ₱890 locked for the parcel. No cash to collect.” → 1:27 “On Mika's phone: her delivery code, the secret.” |
| 6 | 1:31–1:55 | **At the door, offline.** Kuya Ben taps **Scan buyer's code**, then **Try a fake code**. Rider phone with the result magnified: “No match · Fake code: its hash is not the one locked for this parcel. Keep the parcel.” Its first row stays neutral (“Code read from the QR · 32 bytes read from the code”, grey, no tick), the SHA-256 row is red. Then **Scan again** → **Simulate scan**: Mika's QR lights up and the result reads “Code matches · Checked on this phone, no network”, with the three check rows (secret read from the QR, SHA-256 computed here, same payment_hash as the parcel list). | 1:31 “At the door, Kuya Ben scans. First, a fake code.” → 1:36 “No match: its hash is not the one locked. Keep the parcel.” → 1:41 “A faked screenshot can't pass this. Only Mika's phone has the secret.” → 1:48 “Now her real code: its hash matches the locked payment.” → 1:52 “Checked on the rider's phone, offline.” |
| 7 | 1:55–2:05 | **Paid at once.** **Hand over · get paid** (chime). Rider: “Hand-over verified · +₱60”. Buyer: “Delivered. ₱890 paid to Ate Joy.” Seller: settlement #PM-1001, +₱890 from @mika, rider fee −₱60 (same hash), net ₱830. | 1:55 “The hand-over: the secret settles both holds on Fiber.” → 2:00 “Ate Joy and Kuya Ben are paid at once. No cash changes hands.” |
| 8 | 2:05–2:25 | **Live on Fiber testnet.** Split screen: on the left the studio in **Live** mode (badge *Live · 127.0.0.1:8790 · connected*), on the right the terminal panel with the nodes' RPC answers. Mika taps **Mine** on the retro tee (₱350, #PM-1007): seller `get_invoice` → Received, buyer `get_payment` → Inflight (lock tick). Ate Joy books Kuya Ben: rider `get_invoice` → Received. Kuya Ben scans, the code matches offline, he hands over: rider and seller `get_invoice` → Paid, buyer `get_payment` → Success, channel balances move (chime). | 2:06 “Now live, on running Fiber testnet nodes.” → 2:10 “Mine: the seller's invoice is Received, the payment in flight.” → 2:15 “The rider is booked, the code is scanned, and it matches.” → 2:20 “The hand-over: both invoices Paid, in under half a second.” |
| 9 | 2:25–2:36 | **Why Fiber.** A comparison card: who holds the money in transit, what happens if the buyer refuses and the proof at the door, for cash on delivery, pay first, an escrow company and Pa-Mine on Fiber (*nobody*, *instant, free: the hold is cancelled, nothing moved*, *the buyer's secret*). | 2:25 “Why Fiber? The money waits inside the payment channel: held, not taken.” → 2:31 “No escrow company in the middle. A refusal is just a cancel.” |
| 10 | 2:36–2:47 | **Refusal: the hold is cancelled.** Buyer and rider: Rhea's parcel (#PM-1002, ₱650); Kuya Ben taps **Refused**. Buyer phone with its header, wallet and banner magnified: “Hi, Rhea · Shared demo wallet · node1”, available balance ₱20,480, “Hold cancelled. Nothing was taken. · You refused the parcel at the door, so the hold was cancelled at 12:26:35. Your ₱650 never left your wallet.” | 2:36 “Rhea changes her mind. Kuya Ben taps ‘Refused’.” → 2:41 “The hold is cancelled at once. Her ₱650 never left her wallet.” |
| 11 | 2:47–2:59 | **Call to action.** The replay's finale “That was a real Fiber testnet run” with the totals of the recorded run (3 delivered, seller paid ₱2,620; 1 refused, ₱650 hold cancelled; rider fees ₱180; Mika's sneakers, ₱1,250, #PM-1004, and Paolo's bag were delivered off camera). Then the **end card**: “Sellers: no joy miners. Every claim is locked money.”, “Buyers: no down-payment scams. Refused means nothing taken.”, “Riders: paid at the door. No cash, no fake proofs.”, **https://replaycourt.github.io/pa-mine/** and **https://github.com/replaycourt/pa-mine**, and the voice credit, fading to black. | 2:47 “The whole run: 3 delivered, 1 refused.” → 2:52 “Try the replay yourself. This is Pa-Mine: claim on live, pay at the door.” |

## How it is made

- **Capture:** headless Chrome over the DevTools protocol plays the hosted web app with `?motion=off`. A capture script gives the page a virtual clock (timers, animation frames), so each video frame is rendered at an exact moment and saved at twice the resolution. The script taps the buttons on the phones; a quiet gold ring marks each tap.
- **Live scene:** recorded in real time, without the virtual clock, from the headless browser's screencast, while the hub drove the lab's three nodes. A small watcher polled the nodes' JSON-RPC (`get_invoice`, `get_payment`, `list_channels`) every 0.12 s and logged each change with its time; the terminal panel shows exactly that log.
- **Edit:** the shots are laid out around the narration. Magnified cards, the dimming of the other phones, the caption band, the fact cards and the title and end cards are composited frame by frame in the app's colours and fonts. Where a still view needs more time for the voice, the shot holds a frame of the static screen. The time-lapse uses every 3rd frame and says so on screen.
- **Sound:** the voice lines are synthesized one by one, placed on the timeline, and normalized together; the two UI sounds are synthesized too. No music, no samples, no downloads besides the TTS engine and voice. The captions also ship as an `.srt` file.

## Before publishing

- The video is published on the hosted page at `https://replaycourt.github.io/pa-mine/media/pa-mine-demo.mp4`; the README and [submission.md](submission.md) link to it.
- Title: “Pa-Mine — claim on live, pay at the door (Fiber Network demo)”. Description: the project summary from [submission.md](submission.md) and the links `https://replaycourt.github.io/pa-mine/` and `https://github.com/replaycourt/pa-mine`. Attach the `.srt` captions.
- The numbers in scene 1 match [market.md](market.md); each fact card shows its source.
- If the app's look or the recorded run changes, record the video again from the new default run and update this script.
