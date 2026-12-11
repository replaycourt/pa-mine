// Pa-Mine hub: HTTP API + Server-Sent Events over three Fiber testnet nodes (buyer demo wallet, seller, rider).
// Node 24, no dependencies. Run: node server.mjs   (see README.md for the environment variables)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./lib/config.mjs";
import { createLogger } from "./lib/log.mjs";
import { JsonStore } from "./lib/store.mjs";
import { EventBus } from "./lib/events.mjs";
import { Engine, HttpError } from "./lib/engine.mjs";
import { Guard, OriginPolicy, clientIp } from "./lib/guard.mjs";

const BASE_HEADERS = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".webm": "video/webm", ".mp4": "video/mp4", ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };

function sendJson(res, status, body, headers = {}) {
  const s = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...BASE_HEADERS, ...headers });
  res.end(s);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 64 * 1024) throw new HttpError(413, "request body too large");
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw new HttpError(400, "body must be JSON"); }
}

function serveStatic(cfg, req, res, pathname, headers) {
  if (!cfg.serveWeb || !fs.existsSync(cfg.webDir)) return false;
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return false; } // a bad %-escape is a 404, not a crash
  if (rel.includes("\0")) return false;
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(cfg.webDir, "." + rel);
  if (!file.startsWith(cfg.webDir + path.sep)) return false;
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache", ...BASE_HEADERS, ...headers });
  fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  return true;
}

/** Start the hub. Returns {url, engine, bus, close()}. Used by the CLI entry, the e2e test and the recorder. */
export async function startHub(overrides = {}, { log = createLogger(overrides.logLevel ?? process.env.HUB_LOG_LEVEL ?? "info") } = {}) {
  const cfg = loadConfig(overrides);
  const store = new JsonStore(cfg.dataFile, log.child("store")).load();
  const bus = new EventBus({ log });
  const engine = new Engine(cfg, { store, bus, log: log.child("engine") });
  const httpLog = log.child("http");
  const policy = new OriginPolicy({ origins: cfg.corsOrigins, file: cfg.originsFile, log: log.child("cors") });
  const guard = new Guard(cfg, log.child("guard"));
  // Errors of the hub itself are explained; anything unexpected (a 500) is not, so no internals leave the machine.
  const publicError = (status, e) => (status === 500 && cfg.public ? "internal error" : String(e.message).slice(0, 300));

  const routes = [
    ["GET", /^\/api\/catalog$/, () => engine.catalog()],
    ["GET", /^\/api\/state$/, () => engine.state()],
    ["GET", /^\/api\/orders$/, () => engine.store.orders],
    ["GET", /^\/api\/orders\/([\w-]+)$/, (m) => engine.get(m[1])],
    ["POST", /^\/api\/orders$/, (m, b) => engine.createOrder(b), 201],
    ["POST", /^\/api\/orders\/([\w-]+)\/pay$/, (m) => engine.pay(m[1])],
    ["POST", /^\/api\/orders\/([\w-]+)\/ship$/, (m, b) => engine.ship(m[1], b)],
    ["POST", /^\/api\/orders\/([\w-]+)\/deliver$/, (m, b) => engine.deliver(m[1], b)],
    ["POST", /^\/api\/orders\/([\w-]+)\/refuse$/, (m, b) => engine.refuse(m[1], b)],
  ];

  const handle = async (req, res) => {
    const t0 = Date.now();
    let url;
    try { url = new URL(req.url, "http://hub"); } catch { sendJson(res, 400, { error: "bad request" }); return; }
    const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
    const cors = policy.headers(origin);
    const isApi = url.pathname.startsWith("/api/");
    // A browser page on a foreign origin may neither read nor trigger anything (a simple POST needs no preflight).
    if (isApi && !policy.allows(origin)) { sendJson(res, 403, { error: "origin not allowed" }); return; }
    if (req.method === "OPTIONS") { res.writeHead(204, { ...BASE_HEADERS, ...cors }); res.end(); return; }
    const ip = clientIp(req, cfg.trustProxy);
    const limited = (g) => { if (!g) return false; sendJson(res, g.status, { error: g.error }, { ...cors, "retry-after": String(g.retryAfter) }); return true; };
    if (req.method === "GET" && url.pathname === "/api/health") {
      if (limited(guard.healthCall(ip))) return;
      const h = engine.healthReport();
      sendJson(res, h.ok ? 200 : 503, h, cors);
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/events/poll") {
      // The same events as the stream, for pages behind a tunnel that does not pass SSE: ?since=<seq> returns what came after.
      if (limited(guard.pollCall(ip))) return;
      const since = Number(url.searchParams.get("since"));
      sendJson(res, 200, { seq: bus.seq, events: Number.isFinite(since) && url.searchParams.has("since") ? bus.since(since).map(({ seq, ev }) => ({ seq, ev })) : [] }, cors);
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/events") {
      const s = guard.stream(ip);
      if (s.denied) { limited(s.denied); return; }
      res.on("close", s.release);
      bus.attach(req, res, { ...BASE_HEADERS, ...cors });
      return;
    }
    const route = routes.find(([m, re]) => m === req.method && re.test(url.pathname));
    if (!route) {
      if (req.method === "GET" && !isApi && serveStatic(cfg, req, res, url.pathname, cors)) return;
      sendJson(res, 404, { error: `no route ${req.method} ${url.pathname}` }, cors);
      return;
    }
    if (limited(guard.call(ip, { newOrder: req.method === "POST" && url.pathname === "/api/orders" }))) return;
    const [, re, fn, okStatus = 200] = route;
    try {
      const body = req.method === "POST" ? await readBody(req) : undefined;
      const out = await fn(url.pathname.match(re), body);
      sendJson(res, okStatus, out, cors);
      if (req.method === "POST") httpLog.info(`${req.method} ${url.pathname}`, { status: okStatus, ms: Date.now() - t0, state: out?.state });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : e.code === "UNREACHABLE" ? 503 : e.rpcMessage ? 502 : 500;
      if (status >= 500) httpLog.error(`${req.method} ${url.pathname} failed`, { status, ms: Date.now() - t0, error: e.message });
      else httpLog.warn(`${req.method} ${url.pathname} rejected`, { status, error: e.message });
      sendJson(res, status, { error: publicError(status, e), ...(e.extra ?? {}) }, cors);
    }
  };

  const server = http.createServer((req, res) => {
    // Nothing a client sends may take the hub down: an unexpected error ends in a 500.
    handle(req, res).catch((e) => {
      httpLog.error("request handler failed", { error: e.message });
      if (!res.headersSent) sendJson(res, 500, { error: "internal error" });
      else res.destroy();
    });
  });

  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(cfg.port, cfg.host, resolve); });
  const addr = server.address();
  const url = `http://${addr.address}:${addr.port}`;
  log.info("listening", { url, web: cfg.serveWeb && fs.existsSync(cfg.webDir) ? `${url}/` : "off", store: path.basename(cfg.dataFile) });
  const initDone = engine.init().catch((e) => { log.error("engine init failed", { error: e.message }); throw e; });

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    engine.stop();
    guard.stop();
    bus.close();
    await new Promise((r) => { server.close(() => r()); server.closeAllConnections?.(); });
    store.flush();
    log.info("hub stopped");
  };
  return { url, cfg, engine, bus, server, ready: initDone, close };
}

// CLI entry
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hub = await startHub();
  hub.ready.catch(() => process.exit(1));
  const shutdown = async (sig) => { await hub.close(); process.exit(sig === "SIGTERM" || sig === "SIGINT" ? 0 : 1); };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
