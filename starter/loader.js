// MODULE LOADER for a micro-frontend portal.
// Each module: { id: string, ms: number (load time), deps: string[] }
// Run with: node loader.js        Change STAGE as you progress.
const STAGE = 1;

// ---------- Stage 1: this has bugs ----------
// Return the ids needed to load `entry`: every dependency before the module
// that needs it, each id once. Throw on a real cycle or a missing module.
function loadOrder(modules, entry) {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const seen = new Set();
  const order = [];
  function visit(id) {
    if (seen.has(id)) throw new Error("cycle at " + id);
    seen.add(id);
    const mod = byId.get(id);
    order.push(id);
    for (const dep of mod.deps) visit(dep);
  }
  visit(entry);
  return order;
}

// ---------- Stage 2: implement ----------
// At most `k` modules load at once. A module can start once all its deps have
// finished. When a slot is free, start the ready module with the longest
// remaining chain (its own ms plus the slowest path through the modules that
// wait for it, up to entry). Ties: smaller id first.
// Return { totalMs, starts: { [id]: startMs } }
function schedule(modules, entry, k) {
  throw new Error("not implemented");
}

// ---------- tests (do not change) ----------
const assert = require("assert");
const m = (id, ms, deps = []) => ({ id, ms, deps });
const APP = [
  m("shell", 10), m("auth", 30, ["shell"]), m("ui", 20, ["shell"]),
  m("charts", 50, ["ui"]), m("dashboard", 10, ["auth", "charts", "ui"]),
  m("analytics", 99),
];
function checkOrder(mods, order) {
  const at = new Map(order.map((id, i) => [id, i]));
  assert.strictEqual(at.size, order.length, "duplicate ids");
  for (const x of mods) if (at.has(x.id))
    for (const d of x.deps) assert(at.get(d) < at.get(x.id), `${d} must load before ${x.id}`);
}
const tests = {
  1: {
    "shared dependency is not a cycle": () => {
      const o = loadOrder(APP, "dashboard");
      assert.strictEqual(o.length, 5);
      checkOrder(APP, o);
    },
    "real cycle throws": () =>
      assert.throws(() => loadOrder([m("a", 1, ["b"]), m("b", 1, ["a"])], "a"), /cycle/),
    "missing module is named": () =>
      assert.throws(() => loadOrder([m("a", 1, ["ghost"])], "a"), /missing.*ghost/),
  },
  2: {
    "one slot": () => {
      const r = schedule(APP, "dashboard", 1);
      assert.strictEqual(r.totalMs, 120);
      assert.strictEqual(r.starts.charts, 30);
      assert.strictEqual(r.starts.auth, 80);
    },
    "two slots": () =>
      assert.deepStrictEqual(schedule(APP, "dashboard", 2), {
        totalMs: 90,
        starts: { shell: 0, ui: 10, auth: 10, charts: 30, dashboard: 80 },
      }),
  },
  3: {
    "50,000-deep chain": () => {
      const mods = Array.from({ length: 50000 }, (_, i) => m("c" + i, 1, i ? ["c" + (i - 1)] : []));
      assert.strictEqual(schedule(mods, "c49999", 4).totalMs, 50000);
    },
    "50,000 siblings": () => {
      const kids = Array.from({ length: 50000 }, (_, i) => m("k" + i, 1, ["root"]));
      const mods = [m("root", 1), ...kids, m("sink", 1, kids.map((x) => x.id))];
      assert.strictEqual(schedule(mods, "sink", 100).totalMs, 502);
    },
  },
};
for (let s = 1; s <= STAGE; s++)
  for (const [name, fn] of Object.entries(tests[s])) {
    const t = Date.now();
    try {
      fn();
      const took = Date.now() - t;
      console.log(took > 1500 ? "SLOW" : "PASS", "stage " + s + ": " + name + " (" + took + " ms)");
    } catch (e) {
      console.log("FAIL", "stage " + s + ": " + name + ": " + e.message.split("\n")[0]);
    }
  }
