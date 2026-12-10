// Small line logger: "2026-12-10T11:30:00.123Z INFO  [scope] message key=value ...".
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger(level = "info", write = (line) => process.stdout.write(line + "\n")) {
  const min = LEVELS[level] ?? 20;
  const fmt = (v) => {
    if (v === null || v === undefined) return String(v);
    if (typeof v === "string") return /\s/.test(v) ? JSON.stringify(v) : v;
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  };
  const out = (lvl, scope, msg, fields) => {
    if (LEVELS[lvl] < min) return;
    const kv = fields ? Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${fmt(v)}`).join(" ") : "";
    write(`${new Date().toISOString()} ${lvl.toUpperCase().padEnd(5)} [${scope}] ${msg}${kv ? " " + kv : ""}`);
  };
  const scoped = (scope) => ({
    debug: (m, f) => out("debug", scope, m, f),
    info: (m, f) => out("info", scope, m, f),
    warn: (m, f) => out("warn", scope, m, f),
    error: (m, f) => out("error", scope, m, f),
    child: (s) => scoped(`${scope} ${s}`),
  });
  return scoped("hub");
}

export const short = (h) => (typeof h === "string" && h.length > 20 ? `${h.slice(0, 10)}…${h.slice(-6)}` : h);
