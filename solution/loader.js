// MODULE LOADER for a micro-frontend portal.
// Each module: { id: string, ms: number (load time), deps: string[] }
// Run with: node loader.js        Change STAGE as you progress.
const STAGE = 3;

// ---------- reference solution ----------
function loadOrder(modules, entry) { // iterative DFS
  const byId = new Map(modules.map((m) => [m.id, m]));
  const need = (id) => {
    const mod = byId.get(id);
    if (!mod) throw new Error("missing module " + id);
    return mod;
  };
  const state = new Map(); // 1 = on the current path, 2 = done
  const order = [];
  const stack = [[need(entry), 0]];
  state.set(entry, 1);
  while (stack.length) {
    const top = stack[stack.length - 1];
    const [mod, i] = top;
    if (i === mod.deps.length) {
      state.set(mod.id, 2);
      order.push(mod.id);
      stack.pop();
      continue;
    }
    top[1]++;
    const dep = mod.deps[i];
    if (state.get(dep) === 1) throw new Error("cycle at " + dep);
    if (!state.has(dep)) {
      state.set(dep, 1);
      stack.push([need(dep), 0]);
    }
  }
  return order;
}

class Heap {
  constructor(before) { this.a = []; this.before = before; }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x) {
    const a = this.a;
    let i = a.push(x) - 1;
    while (i && this.before(a[i], a[(i - 1) >> 1])) {
      const p = (i - 1) >> 1;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ; ) {
        let c = 2 * i + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && this.before(a[c + 1], a[c])) c++;
        if (!this.before(a[c], a[i])) break;
        [a[i], a[c]] = [a[c], a[i]];
        i = c;
      }
    }
    return top;
  }
}

function schedule(modules, entry, k) {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const order = loadOrder(modules, entry);
  const waiting = new Map(), dependents = new Map(order.map((id) => [id, []]));
  for (const id of order) {
    const deps = new Set(byId.get(id).deps);
    waiting.set(id, deps.size);
    for (const d of deps) dependents.get(d).push(id);
  }
  const chain = new Map(); // longest remaining chain, filled in reverse order
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i];
    let best = 0;
    for (const n of dependents.get(id)) best = Math.max(best, chain.get(n));
    chain.set(id, byId.get(id).ms + best);
  }
  const ready = new Heap((a, b) => chain.get(a) > chain.get(b) || (chain.get(a) === chain.get(b) && a < b));
  const running = new Heap((a, b) => a.end < b.end);
  for (const id of order) if (!waiting.get(id)) ready.push(id);
  const starts = {};
  let now = 0;
  while (ready.size || running.size) {
    while (ready.size && running.size < k) {
      const id = ready.pop();
      starts[id] = now;
      running.push({ id, end: now + byId.get(id).ms });
    }
    now = running.peek().end;
    while (running.size && running.peek().end === now)
      for (const n of dependents.get(running.pop().id)) {
        waiting.set(n, waiting.get(n) - 1);
        if (!waiting.get(n)) ready.push(n);
      }
  }
  return { totalMs: now, starts };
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
