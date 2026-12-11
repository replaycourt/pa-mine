// Event bus with Server-Sent Events fan-out. Every event is {type, at, orderId?, data} (SPEC).
// SSE frames carry "id: <seq>" so a reconnecting EventSource gets missed events (Last-Event-ID).
export class EventBus {
  constructor({ keep = 1000, log } = {}) {
    this.seq = 0;
    this.ring = [];
    this.keep = keep;
    this.clients = new Set();
    this.listeners = new Set();
    this.log = log;
    this.heartbeat = setInterval(() => { for (const c of this.clients) c.write(": keep-alive\n\n"); }, 15000);
    this.heartbeat.unref?.();
  }

  publish(type, orderId, data) {
    const ev = { type, at: new Date().toISOString(), ...(orderId ? { orderId } : {}), data };
    const seq = ++this.seq;
    this.ring.push({ seq, ev });
    if (this.ring.length > this.keep) this.ring.shift();
    const frame = `id: ${seq}\ndata: ${JSON.stringify(ev)}\n\n`;
    for (const c of this.clients) c.write(frame);
    for (const fn of this.listeners) { try { fn(ev, seq); } catch (e) { this.log?.warn("listener failed", { error: e.message }); } }
    return ev;
  }

  /** Events after `last` as [{seq, ev}], for clients that cannot hold a stream open (quick tunnels do not pass SSE). */
  since(last) {
    return this.ring.filter(({ seq }) => seq > last);
  }

  onEvent(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /** Attach an HTTP response as an SSE client. */
  attach(req, res, headers = {}) {
    res.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
      ...headers,
    });
    res.write("retry: 3000\n: connected\n\n");
    const last = Number(req.headers["last-event-id"] ?? new URL(req.url, "http://x").searchParams.get("since") ?? NaN);
    if (Number.isFinite(last)) for (const { seq, ev } of this.ring) if (seq > last) res.write(`id: ${seq}\ndata: ${JSON.stringify(ev)}\n\n`);
    this.clients.add(res);
    const drop = () => this.clients.delete(res);
    req.on("close", drop);
    res.on("error", drop);
  }

  close() {
    clearInterval(this.heartbeat);
    for (const c of this.clients) { try { c.end(); } catch { /* ignore */ } }
    this.clients.clear();
  }
}
