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

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, last-event-id",
  "access-control-max-age": "600",
};
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".webm": "video/webm", ".mp4": "video/mp4", ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };

function sendJson(res, status, body) {
  const s = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...CORS });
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

function serveStatic(cfg, req, res, pathname) {
  if (!cfg.serveWeb || !fs.existsSync(cfg.webDir)) return false;
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(cfg.webDir, "." + rel);
  if (!file.startsWith(cfg.webDir + path.sep)) return false;
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache", ...CORS });
  fs.createReadStream(file).pipe(res);
  return true;
}

/** Start the hub. Returns {url, engine, bus, close()}. Used by the CLI entry, the e2e test and the recorder. */
export async function startHub(overrides = {}, { log = createLogger(overrides.logLevel ?? process.env.HUB_LOG_LEVEL ?? "info") } = {}) {
  const cfg = loadConfig(overrides);
  const store = new JsonStore(cfg.dataFile, log.child("store")).load();
  const bus = new EventBus({ log });
  const engine = new Engine(cfg, { store, bus, log: log.child("engine") });
  const httpLog = log.child("http");

  const routes = [
    ["GET", /^\/api\/health$/, () => ({ ok: true, ready: engine.ready, nodes: engine.health })],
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

  const server = http.createServer(async (req, res) => {
    const t0 = Date.now();
    const url = new URL(req.url, "http://hub");
    if (req.method === "OPTIONS") { res.writeHead(204, CORS); res.end(); return; }
    if (req.method === "GET" && url.pathname === "/api/events") { bus.attach(req, res, CORS); return; }
    const route = routes.find(([m, re]) => m === req.method && re.test(url.pathname));
    if (!route) {
      if (req.method === "GET" && !url.pathname.startsWith("/api/") && serveStatic(cfg, req, res, url.pathname)) return;
      sendJson(res, 404, { error: `no route ${req.method} ${url.pathname}` });
      return;
    }
    const [, re, fn, okStatus = 200] = route;
    try {
      const body = req.method === "POST" ? await readBody(req) : undefined;
      const out = await fn(url.pathname.match(re), body);
      sendJson(res, okStatus, out);
      if (req.method === "POST") httpLog.info(`${req.method} ${url.pathname}`, { status: okStatus, ms: Date.now() - t0, state: out?.state });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : e.code === "UNREACHABLE" ? 503 : e.rpcMessage ? 502 : 500;
      if (status >= 500) httpLog.error(`${req.method} ${url.pathname} failed`, { status, ms: Date.now() - t0, error: e.message });
      else httpLog.warn(`${req.method} ${url.pathname} rejected`, { status, error: e.message });
      sendJson(res, status, { error: e.message, ...(e.extra ?? {}) });
    }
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
