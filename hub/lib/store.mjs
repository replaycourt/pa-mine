// JSON file store: one file, written atomically (temp file + rename), debounced.
import fs from "node:fs";
import path from "node:path";

export class JsonStore {
  constructor(file, log) {
    this.file = file;
    this.log = log;
    this.data = { version: 1, seq: 1000, orders: [] };
    this.timer = null;
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, "utf8");
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.orders)) this.data = { version: 1, seq: 1000, ...d };
      this.log?.info("store loaded", { file: path.basename(this.file), orders: this.data.orders.length });
    } catch (e) {
      if (e.code !== "ENOENT") {
        const bad = `${this.file}.corrupt-${Date.now()}`;
        try { fs.renameSync(this.file, bad); } catch { /* ignore */ }
        this.log?.error("store unreadable, starting empty", { error: e.message, movedTo: path.basename(bad) });
      } else {
        this.log?.info("store is new", { file: path.basename(this.file) });
      }
    }
    return this;
  }

  nextId() {
    this.data.seq += 1;
    this.save();
    return `PM-${this.data.seq}`;
  }

  get orders() { return this.data.orders; }

  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 50);
  }

  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
      fs.renameSync(tmp, this.file);
    } catch (e) {
      this.log?.error("store write failed", { error: e.message });
    }
  }
}
