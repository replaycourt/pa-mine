// Record a scripted, real CKB testnet session through the hub for the web app's Replay mode.
// 4 orders from a live-selling stream: 3 delivered, 1 refused at the door, with human-like pauses.
// Every event is captured from the hub's SSE stream (real payment hashes, invoices, channel outpoints).
//
// The recorder plays the buyer's device, so it knows every delivery secret. Fiber reveals the secret of a
// delivered order anyway; for orders that are never delivered it is stored as `buyerSecret` in their
// order.claimed event, so the replay can show that buyer's real QR as well.
//
// Usage: node record.mjs [--out ../web/data/run-YYYY-MM-DD.json] [--speed 1] [--hub http://127.0.0.1:8790]
//   without --out: ../web/data/run-<date>.json, or run-<date>-<HHMM>.json (UTC) if that file exists already.
//   without --hub a fresh hub runs in-process (own store in data/, order ids start at PM-1001).
//   --speed 0.25 shortens all pauses (for a quick check).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { startHub } from "./server.mjs";
import { HUB_DIR } from "./lib/config.mjs";
import { createLogger } from "./lib/log.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]); return acc; }, []));
const SPEED = Number(args.speed ?? 1);
const now = new Date().toISOString();
const DATA_DIR = path.join(HUB_DIR, "..", "web", "data");
const byDate = path.join(DATA_DIR, `run-${now.slice(0, 10)}.json`);
const OUT = path.resolve(args.out ?? (fs.existsSync(byDate) ? path.join(DATA_DIR, `run-${now.slice(0, 10)}-${now.slice(11, 13)}${now.slice(14, 16)}.json`) : byDate));
const t0 = Date.now();
const say = (...a) => console.log(`REC +${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s`, ...a);
const pause = (s) => new Promise((r) => setTimeout(r, Math.round(s * 1000 * SPEED)));

function secret() {
  const pre = crypto.randomBytes(32);
  return { preimage: "0x" + pre.toString("hex"), hash: "0x" + crypto.createHash("sha256").update(pre).digest("hex") };
}

async function api(base, method, p, body) {
  const res = await fetch(base + p, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${p} -> ${res.status} ${j?.error ?? ""}`);
  return j;
}

function subscribe(base) {
  const events = [];
  const ctl = new AbortController();
  let open;
  const opened = new Promise((r) => (open = r));
  (async () => {
    const res = await fetch(base + "/api/events", { signal: ctl.signal });
    open();
    const dec = new TextDecoder();
    let buf = "";
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const frame = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = frame.split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6)).join("\n");
        if (data) events.push(JSON.parse(data));
      }
    }
  })().catch((e) => { if (e.name !== "AbortError") say("SSE error", e.message); });
  return { events, opened, close: () => ctl.abort() };
}

(async () => {
  let hub = null;
  let base = args.hub;
  let dataFile = null;
  if (!base) {
    dataFile = path.join(HUB_DIR, "data", `record-${Date.now()}.json`);
    hub = await startHub({ port: 0, dataFile, serveWeb: false }, { log: createLogger(process.env.HUB_LOG_LEVEL ?? "info") });
    await hub.ready;
    base = hub.url;
  }
  const sse = subscribe(base);
  await sse.opened;
  const recordedAt = new Date().toISOString();
  const catalog = await api(base, "GET", "/api/catalog");
  const st0 = await api(base, "GET", "/api/state");
  // Starting balances as node.balance events (same values the hub reports), so a replay starts with real numbers.
  const startEvents = ["buyer", "seller", "rider"].map((role) => ({ type: "node.balance", at: recordedAt, data: { role, ...st0.nodes[role] } }));
  const price = Object.fromEntries(catalog.map((i) => [i.id, i.pricePhp]));
  const orders = {};
  const claim = async (key, itemId, buyer) => {
    const s = secret();
    const o = await api(base, "POST", "/api/orders", { itemId, buyer, paymentHash: s.hash });
    orders[key] = { ...s, id: o.id };
    say(`${buyer} types "Mine!" for ${itemId} (₱${price[itemId]}) -> ${o.id} claimed, hold invoice ${o.invoice.slice(0, 24)}…`);
    return o;
  };
  const pay = async (key) => { const o = await api(base, "POST", `/api/orders/${orders[key].id}/pay`, {}); say(`${o.id} buyer approves in the wallet -> ${o.state}`); };
  const ship = async (key, rider) => { const o = await api(base, "POST", `/api/orders/${orders[key].id}/ship`, { rider }); say(`${o.id} handed to ${rider} -> ${o.state} (fee ${o.fiber.riderFeeMode})`); };
  const deliver = async (key) => { const o = await api(base, "POST", `/api/orders/${orders[key].id}/deliver`, { preimage: orders[key].preimage }); say(`${o.id} QR scanned at the door -> ${o.state}`); };
  const refuse = async (key, reason) => { const o = await api(base, "POST", `/api/orders/${orders[key].id}/refuse`, { reason }); say(`${o.id} refused at the door -> ${o.state}`); };

  try {
    say("live stream: Ate Joy shows the denim jacket");
    await pause(3);
    await claim("o1", "denim-jacket", "mika");
    await pause(2.5);
    await pay("o1");
    await pause(6);
    say("live stream: next item, the floral sundress");
    await claim("o2", "floral-dress", "rhea");
    await pause(3);
    await pay("o2");
    await pause(5);
    await claim("o3", "bayong-bag", "paolo");
    await pause(2);
    await pay("o3");
    await pause(7);
    say("after the stream: seller books the rider");
    await ship("o1", "kuya-ben");
    await pause(2);
    await ship("o2", "kuya-ben");
    await pause(12);
    say("rider at mika's door");
    await deliver("o1");
    await pause(9);
    say("rider at rhea's door: she does not want it any more");
    await refuse("o2", "changed her mind");
    await pause(6);
    say("next live stream: white sneakers");
    await claim("o4", "sneakers", "mika");
    await pause(2.5);
    await pay("o4");
    await pause(6);
    await ship("o3", "kuya-ben");
    await pause(2);
    await ship("o4", "kuya-ben");
    await pause(10);
    await deliver("o3");
    await pause(8);
    await deliver("o4");
    await pause(5); // let the hub publish the final balances
  } finally {
    sse.close();
  }

  const st1 = await api(base, "GET", "/api/state");
  const mine = st1.orders.filter((o) => Object.values(orders).some((x) => x.id === o.id));
  const count = (s) => mine.filter((o) => o.state === s).length;
  // Secrets of orders that were never delivered: the buyer device's own copy, for the replay's QR.
  const unrevealed = new Map(Object.values(orders).filter((x) => mine.find((o) => o.id === x.id)?.state !== "delivered").map((x) => [x.id, x.preimage]));
  for (const ev of sse.events) if (ev.type === "order.claimed" && unrevealed.has(ev.orderId)) ev.data.buyerSecret = unrevealed.get(ev.orderId);
  const run = {
    recordedAt,
    finishedAt: new Date().toISOString(),
    network: "testnet",
    rate: st1.rate,
    rateLabel: "demo rate",
    riderFeePhp: st1.riderFeePhp,
    riderFeeMode: st1.riderFeeMode,
    nodes: {
      buyer: { pubkey: st1.nodes.buyer.pubkey, label: "demo wallet (server-held, simulated buyer device)" },
      seller: { pubkey: st1.nodes.seller.pubkey, label: "seller node" },
      rider: { pubkey: st1.nodes.rider.pubkey, label: "rider node" },
    },
    channels: st1.channels.map(({ from, to, outpoint, txHash, index, capacityCkb, public: pub }) => ({ from, to, outpoint, txHash, index, capacityCkb, public: pub })),
    catalog,
    summary: { orders: mine.length, delivered: count("delivered"), refused: count("refused"), expired: count("expired"),
      sellerPaidCkb: mine.filter((o) => o.state === "delivered").reduce((s, o) => s + o.amountCkb, 0),
      riderPaidCkb: mine.filter((o) => o.state === "delivered" && o.fiber.riderFeeStatus === "Success").reduce((s, o) => s + o.fiber.riderFeeCkb, 0),
      refundedCkb: mine.filter((o) => o.state === "refused").reduce((s, o) => s + o.amountCkb, 0) },
    events: [...startEvents, ...sse.events],
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(run, null, 1) + "\n");
  say(`wrote ${path.relative(path.join(HUB_DIR, ".."), OUT)}: ${run.events.length} events, ${JSON.stringify(run.summary)}`);
  if (hub) await hub.close();
  const ok = count("delivered") === 3 && count("refused") === 1;
  if (!ok) say("WARNING: unexpected final states", mine.map((o) => `${o.id}=${o.state}`).join(" "));
  process.exit(ok ? 0 : 1);
})().catch(async (e) => { console.error("REC ERROR", e.message); process.exit(1); });
