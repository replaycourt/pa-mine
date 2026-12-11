# Pa-Mine web app

The judge and demo view of Pa-Mine: four phones side by side (live stream, buyer, seller, rider; two by two on portrait tablets) and a ticker of Fiber events. It replays a real Fiber testnet run, or talks to a running hub. Static files only: vanilla JS modules and CSS, no build step, no runtime requests to third parties.

## Open it

ES modules and WebCrypto need `http://localhost` or `https`, so `file://` does not work. Pick one:

```bash
node web/serve.mjs            # zero-dependency static server -> http://127.0.0.1:8080/
cd hub && node server.mjs     # the hub also serves this folder -> http://127.0.0.1:8790/
```

Any static host works too (for example GitHub Pages). The page opens with a three-step explainer: **Watch it play** turns the autopilot on, **Let me tap** turns it off.

| URL parameter | Meaning |
|---|---|
| `?role=live\|buyer\|seller\|rider` | one phone, full screen on mobile, with a tab bar for the other roles (narrow screens get this layout without the parameter) |
| `?mode=replay\|live` | data source (default `replay`) |
| `?run=<file>` | a recording in `data/` (default: `default` in `data/runs.json`) |
| `?hub=<url>` | hub base URL for Live mode (default `http://127.0.0.1:8790`, or the page's own origin when the hub serves it; elsewhere the public hub named in `data/live.json`) |
| `?poll=1`, `?poll=0` | Live mode: poll `/api/events/poll` every 2 s instead of the event stream, or never. Default: poll on `*.trycloudflare.com`, whose quick tunnels do not pass Server-Sent Events |
| `?speed=1\|2\|4`, `?autopilot=0`, `?seek=<event index>` | replay controls |
| `?intro=0\|1`, `?motion=off` | skip or force the explainer; turn motion off |

## The two modes

The badge at the top always says which mode is on. Click it to switch.

- **Replay** (default). Plays `data/run-*.json` in the recording format of `../SPEC.md` at 1×, 2× or 4×, with pause, restart and chapter marks to jump to.
  - Steps that a person causes in the real flow (Mine, Book rider, the hand-over, a refusal) wait for a tap on the highlighted button. The autopilot taps for you after a few seconds.
  - With one phone on screen and the autopilot off (**Let me tap** on a phone), the app switches to the phone whose turn it is, once per step; the hint in the top bar has a button back to it.
  - Idle gaps longer than 4 s are shortened.
  - The badge reads "real testnet run" for recordings and "sample data" for `run-sample.json`.
- **Live**. Talks to the hub through REST and Server-Sent Events (`/api/catalog`, `/api/state`, `/api/events`, `POST /api/orders…`), or by polling `/api/events/poll` behind a quick tunnel.
  - Mine creates a 32-byte secret with WebCrypto on this device and sends only its sha256 to the hub. The secret stays in `localStorage` until the QR is shown.
  - The rider phone checks `sha256(secret) == payment_hash` locally before it calls `deliver`.

To add a recording, put `run-<date>.json` into `data/` and list it in `data/runs.json` (`default` picks the one that opens). `hub/record.mjs` writes there; when a file for the day exists already, it adds the UTC time (`run-<date>-<HHMM>.json`).

## What is real and what is mocked

| Real (from Fiber testnet, in the recording or from the hub) | Mocked, and labelled in the UI |
|---|---|
| Hold invoices, payment hashes, invoice strings, settle and cancel | The live video: a self-drawn camera frame of the seller holding the pinned item, with simulated comments |
| The chained rider-fee hold with the same hash, and payment states per leg | The map and the ride to the door |
| Channel outpoints and node balances (outpoints link to the CKB testnet explorer) | Peso prices: testnet CKB stands in for a peso stablecoin at a fixed demo rate, 1 CKB = ₱10 (not the market price) |
| The preimage that the delivery QR carries; the offline sha256 check runs for real in the browser | Personas, the buyer's "demo wallet" (node1 driven by the hub), on- and off-ramps |

`data/run-sample.json` is hand-made sample data in the same format, with random hashes. It is not listed in `runs.json`: the page plays it only when `runs.json` is missing, or with `?run=run-sample.json`, and the UI marks it as sample data.

## Scanning the QR

**Simulate scan** takes the buyer's code from the replay, or from this browser in Live mode. **Camera** uses the browser's `BarcodeDetector`, which Chrome has on Android and macOS; elsewhere use **Paste code**. **Try a fake code** shows the check failing: the code is read (a neutral row, because 32 bytes alone prove nothing), its hash differs, and the parcel stays with the rider.

## Event log

**Event log** (in the ticker; on phones, the list icon in the top bar) lists every event of the run: the hold invoices (`fibt…`, click to copy), payment hashes, preimages, the payment state of each leg and the channel funding transactions with links to the CKB testnet explorer. A **Held** line marks the lock: the receiving node reports the hold invoice as `Received` while the payer's payment stays `Inflight`.

The check uses WebCrypto. A page served over plain http on a LAN has no `crypto.subtle`; it then falls back to a bundled SHA-256 and says so on screen.

## Files

- `index.html`, `css/app.css`: the page and all styles.
- `js/main.js`: wiring, state-change motion and cues.
- `js/adapters/replay.js`, `js/adapters/live.js`: the two data adapters behind one interface.
- `js/core/`: the store (event reducer), crypto (secret, sha256, QR payload), the QR encoder and helpers.
- `js/ui/`: one module per phone, plus the ticker, the controls, the explainer, the motion layer (`motion.js`), the icons and item glyphs (`art.js`) and the camera frames (`scene.js`).
- `img/items/*.svg`: the catalog art (the same line glyphs); the hub's `/api/catalog` points at these files.
- `serve.mjs`: a tiny static server.

## Look

A calm mobile-money style: light background, deep teal brand, gold for money that is locked, green for money that is paid. The system font stack, no web fonts, and tabular figures everywhere, so amounts do not jitter. Item thumbnails are line glyphs. Motion only marks a state change, short and quiet: a lock closes, a status chip changes, a balance counts to its new value, the camera frame cross-fades to the next item. The decorative bottom bars of the phones (Home, Orders, Inbox, Me) are part of the look, not buttons; the role tabs do the navigation on phones.

Accessibility: text contrast meets WCAG AA (checked on rendered pixels, also over the camera frame), keyboard focus is visible, the explainer traps focus, and `prefers-reduced-motion` (or `?motion=off`) sets every value and state at once.
