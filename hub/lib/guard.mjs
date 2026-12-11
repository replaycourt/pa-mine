// Public-demo guard: CORS allow-list, client IP and per-IP limits. No dependencies, in memory only.
import crypto from "node:crypto";
import fs from "node:fs";

/** Sliding-window counter per key: at most `max` hits in `windowMs`. max <= 0 turns the limit off. */
export class RateLimiter {
  constructor({ max, windowMs }) {
    this.max = max;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  /** Counts one hit. Returns 0 if allowed, else the seconds until the next hit would be allowed. */
  hit(key, now = Date.now()) {
    if (!(this.max > 0)) return 0;
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (list.length >= this.max) {
      this.hits.set(key, list);
      return Math.max(1, Math.ceil((list[0] + this.windowMs - now) / 1000));
    }
    list.push(now);
    this.hits.set(key, list);
    return 0;
  }

  /** Drops keys with no hit in the window; call now and then so the map cannot grow without bound. */
  prune(now = Date.now()) {
    for (const [k, list] of this.hits) if (!list.length || now - list[list.length - 1] >= this.windowMs) this.hits.delete(k);
  }
}

/** The client's address. Behind the tunnel every connection comes from loopback; the edge adds the real IP. */
export function clientIp(req, trustProxy) {
  if (trustProxy) {
    const cf = req.headers["cf-connecting-ip"];
    if (typeof cf === "string" && cf.length <= 64) return cf.trim();
    const xff = req.headers["x-forwarded-for"];
    if (typeof xff === "string") return xff.split(",").pop().trim().slice(0, 64);
  }
  return req.socket?.remoteAddress ?? "unknown";
}

/** A short hash for logs: enough to tell clients apart, not an address. */
export const ipTag = (ip) => crypto.createHash("sha256").update(ip).digest("hex").slice(0, 8);

const normOrigin = (s) => String(s ?? "").trim().replace(/\/+$/, "").toLowerCase();
const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/** Which browser origins may call the API. "*" in the list means everyone (the lab default). */
export class OriginPolicy {
  constructor({ origins = ["*"], file = "", log } = {}) {
    this.any = origins.includes("*");
    this.fixed = new Set(origins.filter((o) => o !== "*").map(normOrigin));
    this.file = file;
    this.log = log;
    this.fromFile = new Set();
    this.fileStamp = null;
    this.checkedAt = 0;
  }

  loadFile(now) {
    if (!this.file || now - this.checkedAt < 2000) return;
    this.checkedAt = now;
    let st;
    try { st = fs.statSync(this.file); } catch { st = null; }
    const stamp = st ? `${st.mtimeMs}:${st.size}` : null;
    if (stamp === this.fileStamp) return;
    this.fileStamp = stamp;
    try {
      this.fromFile = new Set(st ? fs.readFileSync(this.file, "utf8").split(/\r?\n/).map(normOrigin).filter((l) => /^https?:\/\/[^/\s]+$/.test(l)) : []);
    } catch { this.fromFile = new Set(); }
    this.log?.info("origins file loaded", { origins: [...this.fromFile] });
  }

  /** True if a request with this Origin header (absent = not a browser cross-origin call) may proceed. */
  allows(origin, now = Date.now()) {
    if (origin === undefined || this.any) return true;
    const o = normOrigin(origin);
    if (this.fixed.has(o) || LOOPBACK.test(o)) return true;
    this.loadFile(now);
    return this.fromFile.has(o);
  }

  /** CORS response headers for one request; a listed origin is echoed back, "*" stays "*". */
  headers(origin, now = Date.now()) {
    const h = {
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, last-event-id",
      "access-control-max-age": "600",
    };
    if (this.any) h["access-control-allow-origin"] = "*";
    else if (origin !== undefined && this.allows(origin, now)) { h["access-control-allow-origin"] = origin; h.vary = "Origin"; }
    return h;
  }
}

/** All per-IP limits of the API in one place. Every check returns null (go on) or {status, error, retryAfter}. */
export class Guard {
  constructor(cfg, log) {
    this.cfg = cfg;
    this.log = log;
    this.api = new RateLimiter({ max: cfg.rateApiPerMin, windowMs: 60_000 });
    this.orders = new RateLimiter({ max: cfg.rateOrdersPer10Min, windowMs: 600_000 });
    this.streams = new RateLimiter({ max: cfg.rateStreamsPerMin, windowMs: 60_000 });
    this.poll = new RateLimiter({ max: cfg.ratePollPerMin, windowMs: 60_000 });
    this.health = new RateLimiter({ max: cfg.rateApiPerMin > 0 ? 120 : 0, windowMs: 60_000 });
    this.open = new Map(); // ip -> open event streams
    this.sweeper = setInterval(() => { for (const l of [this.api, this.orders, this.streams, this.poll, this.health]) l.prune(); }, 60_000);
    this.sweeper.unref?.();
  }

  stop() { clearInterval(this.sweeper); }

  deny(ip, what, wait) {
    this.log?.warn("rate limited", { client: ipTag(ip), what, retryAfterSec: wait });
    return { status: 429, error: `too many requests (${what}); try again in ${wait} s`, retryAfter: wait };
  }

  /** A plain API call (not health, not events). `newOrder` adds the stricter order limit. */
  call(ip, { newOrder = false } = {}) {
    let wait = this.api.hit(ip);
    if (wait) return this.deny(ip, "api", wait);
    if (newOrder && (wait = this.orders.hit(ip))) return this.deny(ip, "new orders", wait);
    return null;
  }

  pollCall(ip) {
    const wait = this.poll.hit(ip);
    return wait ? this.deny(ip, "event polling", wait) : null;
  }

  healthCall(ip) {
    const wait = this.health.hit(ip);
    return wait ? this.deny(ip, "health", wait) : null;
  }

  /** A new event stream. Returns {release} when allowed, or {denied}. */
  stream(ip) {
    const wait = this.streams.hit(ip);
    if (wait) return { denied: this.deny(ip, "event streams", wait) };
    const n = this.open.get(ip) ?? 0;
    if (this.cfg.maxStreamsPerIp > 0 && n >= this.cfg.maxStreamsPerIp) return { denied: this.deny(ip, "open event streams", 5) };
    this.open.set(ip, n + 1);
    let done = false;
    return { release: () => { if (done) return; done = true; const m = (this.open.get(ip) ?? 1) - 1; if (m > 0) this.open.set(ip, m); else this.open.delete(ip); } };
  }
}
