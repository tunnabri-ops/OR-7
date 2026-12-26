// OR-7 — a small, zero-dependency operations-research toolkit.
// Exact solvers where the problem size allows it, well-known heuristics
// where it does not, and every result says which one it is.

export function rng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const num = (v, name) => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${name} must be a finite number`);
  return v;
};

export function distanceMatrix(points) {
  if (!Array.isArray(points) || points.length < 2) throw new Error("points must contain at least 2 {x,y} entries");
  points.forEach((p, i) => { num(p?.x, `points[${i}].x`); num(p?.y, `points[${i}].y`); });
  return points.map((a) => points.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
}

export function checkMatrix(m, name = "matrix") {
  if (!Array.isArray(m) || m.length === 0 || m.some((r) => !Array.isArray(r))) throw new Error(`${name} must be a 2D array`);
  const w = m[0].length;
  m.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${name} row ${i} has length ${r.length}, expected ${w}`);
    r.forEach((v, j) => { num(v, `${name}[${i}][${j}]`); if (v < 0) throw new Error(`${name}[${i}][${j}] must not be negative`); });
  });
  return m;
}

export function tourLength(dist, tour) {
  let total = 0;
  for (let i = 0; i < tour.length; i++) total += dist[tour[i]][tour[(i + 1) % tour.length]];
  return total;
}

function twoOpt(dist, tour) {
  const t = [...tour];
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < t.length - 1; i++) {
      for (let j = i + 2; j < t.length; j++) {
        if (i === 0 && j === t.length - 1) continue;
        const a = t[i], b = t[i + 1], c = t[j], d = t[(j + 1) % t.length];
        if (dist[a][c] + dist[b][d] + 1e-12 < dist[a][b] + dist[c][d]) {
          const seg = t.slice(i + 1, j + 1).reverse();
          t.splice(i + 1, seg.length, ...seg);
          improved = true;
        }
      }
    }
  }
  return t;
}

function nearestNeighbour(dist, start) {
  const n = dist.length, seen = new Set([start]), tour = [start];
  while (tour.length < n) {
    const last = tour[tour.length - 1];
    let best = -1, bestD = Infinity;
    for (let j = 0; j < n; j++) if (!seen.has(j) && dist[last][j] < bestD) { bestD = dist[last][j]; best = j; }
    seen.add(best); tour.push(best);
  }
  return tour;
}

// Held–Karp dynamic programming: exact, O(n^2 * 2^n). Capped at n = 16.
export function tspExact(dist) {
  checkMatrix(dist, "dist");
  const n = dist.length;
  if (n > 16) throw new Error(`exact TSP is capped at 16 cities (got ${n}); use the heuristic`);
  if (n === 1) return { tour: [0], length: 0, optimal: true, method: "held-karp" };
  const N = 1 << n, dp = new Float64Array(N * n).fill(Infinity), parent = new Int32Array(N * n).fill(-1);
  dp[(1 << 0) * n + 0] = 0;
  for (let mask = 0; mask < N; mask++) {
    if (!(mask & 1)) continue;
    for (let last = 0; last < n; last++) {
      if (!(mask & (1 << last))) continue;
      const cur = dp[mask * n + last];
      if (!Number.isFinite(cur)) continue;
      for (let nxt = 1; nxt < n; nxt++) {
        if (mask & (1 << nxt)) continue;
        const nm = mask | (1 << nxt), idx = nm * n + nxt, val = cur + dist[last][nxt];
        if (val < dp[idx]) { dp[idx] = val; parent[idx] = last; }
      }
    }
  }
  const full = N - 1;
  let end = -1, best = Infinity;
  for (let last = 1; last < n; last++) {
    const val = dp[full * n + last] + dist[last][0];
    if (val < best) { best = val; end = last; }
  }
  const tour = [];
  let mask = full, cur = end;
  while (cur !== -1) { tour.push(cur); const p = parent[mask * n + cur]; mask &= ~(1 << cur); cur = p; }
  tour.reverse();
  return { tour, length: best, optimal: true, method: "held-karp" };
}

export function tspHeuristic(dist, { restarts = 12, seed = 7 } = {}) {
  checkMatrix(dist, "dist");
  const n = dist.length, rand = rng(seed);
  const starts = new Set([0]);
  while (starts.size < Math.min(restarts, n)) starts.add(Math.floor(rand() * n));
  let bestTour = null, bestLen = Infinity;
  for (const s of starts) {
    const tour = twoOpt(dist, nearestNeighbour(dist, s));
    const len = tourLength(dist, tour);
    if (len < bestLen) { bestLen = len; bestTour = tour; }
  }
  // Rotate so the tour starts at city 0 for a stable presentation.
  const at = bestTour.indexOf(0);
  const tour = [...bestTour.slice(at), ...bestTour.slice(0, at)];
  return { tour, length: bestLen, optimal: false, method: "nearest-neighbour + 2-opt" };
}

export function solveTsp({ points, dist, exactLimit = 16 } = {}) {
  const d = dist ? checkMatrix(dist, "dist") : distanceMatrix(points);
  if (d.length !== d[0].length) throw new Error("dist must be square");
  const r = d.length <= exactLimit ? tspExact(d) : tspHeuristic(d);
  return { type: "tsp", cities: d.length, ...r, length: round(r.length) };
}

// Clarke–Wright savings heuristic for capacitated vehicle routing.
// Depot is index 0; demands[0] is ignored.
export function solveVrp({ points, dist, demands, capacity, vehicles = Infinity } = {}) {
  const d = dist ? checkMatrix(dist, "dist") : distanceMatrix(points);
  const n = d.length;
  if (!Array.isArray(demands) || demands.length !== n) throw new Error("demands must have one entry per location (depot first)");
  num(capacity, "capacity");
  if (capacity <= 0) throw new Error("capacity must be positive");
  demands.forEach((v, i) => { num(v, `demands[${i}]`); if (i > 0 && v > capacity) throw new Error(`demands[${i}] (${v}) exceeds vehicle capacity (${capacity})`); });
  const savings = [];
  for (let i = 1; i < n; i++) for (let j = i + 1; j < n; j++) savings.push({ i, j, s: d[0][i] + d[0][j] - d[i][j] });
  savings.sort((a, b) => b.s - a.s);
  let routes = Array.from({ length: n - 1 }, (_, k) => [k + 1]);
  const load = (r) => r.reduce((a, c) => a + demands[c], 0);
  const routeOf = (c) => routes.findIndex((r) => r.includes(c));
  for (const { i, j } of savings) {
    const ri = routeOf(i), rj = routeOf(j);
    if (ri === rj || ri < 0 || rj < 0) continue;
    const a = routes[ri], b = routes[rj];
    const iEnd = a[0] === i || a[a.length - 1] === i;
    const jEnd = b[0] === j || b[b.length - 1] === j;
    if (!iEnd || !jEnd || load(a) + load(b) > capacity) continue;
    const ra = a[a.length - 1] === i ? a : [...a].reverse();
    const rb = b[0] === j ? b : [...b].reverse();
    routes = routes.filter((_, k) => k !== ri && k !== rj);
    routes.push([...ra, ...rb]);
  }
  if (routes.length > vehicles) throw new Error(`needs ${routes.length} vehicles but only ${vehicles} available`);
  const out = routes.map((stops) => {
    const improved = twoOptRoute(d, stops);
    const full = [0, ...improved, 0];
    let length = 0;
    for (let k = 0; k < full.length - 1; k++) length += d[full[k]][full[k + 1]];
    return { stops: improved, load: load(improved), length: round(length) };
  }).sort((a, b) => b.load - a.load);
  return { type: "vrp", optimal: false, method: "clarke-wright savings + 2-opt", capacity, routes: out, totalLength: round(out.reduce((a, r) => a + r.length, 0)), vehiclesUsed: out.length };
}

function twoOptRoute(dist, stops) {
  if (stops.length < 3) return [...stops];
  const tour = twoOpt(dist, [0, ...stops]);
  const at = tour.indexOf(0);
  const rotated = [...tour.slice(at), ...tour.slice(0, at)];
  return rotated.slice(1);
}

export function solveKnapsack({ items, capacity, unbounded = false } = {}) {
  if (!Array.isArray(items) || items.length === 0) throw new Error("items must be a non-empty array");
  if (!Number.isInteger(capacity) || capacity < 0) throw new Error("capacity must be a non-negative integer");
  items.forEach((it, i) => {
    if (!Number.isInteger(it?.weight) || it.weight <= 0) throw new Error(`items[${i}].weight must be a positive integer`);
    num(it?.value, `items[${i}].value`);
  });
  if (capacity > 200000) throw new Error("capacity is capped at 200000 for the exact DP table");
  if (unbounded) {
    const dp = new Float64Array(capacity + 1);
    const choice = new Int32Array(capacity + 1).fill(-1);
    for (let c = 1; c <= capacity; c++) {
      dp[c] = dp[c - 1];
      items.forEach((it, i) => {
        if (it.weight <= c && dp[c - it.weight] + it.value > dp[c]) { dp[c] = dp[c - it.weight] + it.value; choice[c] = i; }
      });
    }
    const counts = items.map(() => 0);
    for (let c = capacity; c > 0;) {
      if (choice[c] < 0) { c--; continue; }
      const i = choice[c]; counts[i]++; c -= items[i].weight;
    }
    return knapsackResult(items, counts, capacity, "unbounded DP");
  }
  if ((items.length + 1) * (capacity + 1) > 20000000) throw new Error("knapsack table too large (items x capacity); reduce one of them");
  const width = capacity + 1;
  const table = new Float64Array((items.length + 1) * width);
  items.forEach((it, i) => {
    for (let c = 0; c <= capacity; c++) {
      const skip = table[i * width + c];
      const take = c >= it.weight ? table[i * width + c - it.weight] + it.value : -Infinity;
      table[(i + 1) * width + c] = Math.max(skip, take);
    }
  });
  const counts = items.map(() => 0);
  let c = capacity;
  for (let i = items.length; i > 0; i--) {
    if (table[i * width + c] !== table[(i - 1) * width + c]) { counts[i - 1] = 1; c -= items[i - 1].weight; }
  }
  return knapsackResult(items, counts, capacity, "0/1 DP");
}

function knapsackResult(items, counts, capacity, method) {
  const chosen = items.map((it, i) => ({ name: it.name ?? `item-${i}`, weight: it.weight, value: it.value, count: counts[i] })).filter((x) => x.count > 0);
  const totalWeight = chosen.reduce((a, x) => a + x.weight * x.count, 0);
  const totalValue = chosen.reduce((a, x) => a + x.value * x.count, 0);
  return { type: "knapsack", optimal: true, method, capacity, chosen, totalWeight, totalValue: round(totalValue), spareCapacity: capacity - totalWeight };
}

// Hungarian algorithm (O(n^3)) for rectangular cost matrices.
export function solveAssignment({ cost, maximise = false } = {}) {
  checkMatrix(cost, "cost");
  const rows = cost.length, cols = cost[0].length, n = Math.max(rows, cols);
  const maxV = Math.max(...cost.flat());
  const a = Array.from({ length: n + 1 }, () => new Float64Array(n + 1));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) {
    const v = i <= rows && j <= cols ? cost[i - 1][j - 1] : 0;
    a[i][j] = maximise ? maxV - v : v;
  }
  const u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity), used = new Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity, j1 = -1;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = a[i0][j] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) { if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta; }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const pairs = [];
  for (let j = 1; j <= n; j++) {
    const i = p[j];
    if (i >= 1 && i <= rows && j <= cols) pairs.push({ row: i - 1, col: j - 1, cost: cost[i - 1][j - 1] });
  }
  pairs.sort((x, y) => x.row - y.row);
  return { type: "assignment", optimal: true, method: "hungarian", maximise, pairs, totalCost: round(pairs.reduce((s, x) => s + x.cost, 0)), unassignedRows: rows - pairs.length, unassignedCols: cols - pairs.length };
}

export function solveBinPacking({ items, capacity } = {}) {
  if (!Array.isArray(items) || items.length === 0) throw new Error("items must be a non-empty array of sizes");
  num(capacity, "capacity");
  items.forEach((s, i) => { num(s, `items[${i}]`); if (s <= 0 || s > capacity) throw new Error(`items[${i}] (${s}) does not fit in a bin of ${capacity}`); });
  const sorted = items.map((size, index) => ({ size, index })).sort((a, b) => b.size - a.size);
  const pack = (choose) => {
    const bins = [];
    for (const it of sorted) {
      const at = choose(bins, it.size);
      if (at < 0) bins.push({ items: [it], used: it.size });
      else { bins[at].items.push(it); bins[at].used += it.size; }
    }
    return bins;
  };
  const strategies = {
    "first-fit-decreasing": pack((bins, s) => bins.findIndex((b) => b.used + s <= capacity)),
    "best-fit-decreasing": pack((bins, s) => {
      let best = -1, bestLeft = Infinity;
      bins.forEach((b, i) => { const left = capacity - b.used - s; if (left >= 0 && left < bestLeft) { bestLeft = left; best = i; } });
      return best;
    }),
  };
  const lowerBound = Math.ceil(items.reduce((a, s) => a + s, 0) / capacity);
  const results = Object.entries(strategies).map(([name, bins]) => ({
    strategy: name, binCount: bins.length,
    bins: bins.map((b) => ({ items: b.items.map((x) => x.index), sizes: b.items.map((x) => x.size), used: round(b.used), fillPercent: round((b.used / capacity) * 100) })),
  }));
  const best = results.reduce((a, b) => (b.binCount < a.binCount ? b : a));
  return { type: "bin-packing", optimal: best.binCount === lowerBound, method: best.strategy, capacity, lowerBound, binCount: best.binCount, bins: best.bins, compared: results.map((r) => ({ strategy: r.strategy, binCount: r.binCount })) };
}

// Single-machine scheduling: SPT (min mean flow), WSPT/Smith (min weighted
// completion), EDD (min max lateness), Moore–Hodgson (max on-time jobs),
// plus LPT list scheduling across identical machines.
export function solveSchedule({ jobs, machines = 1 } = {}) {
  if (!Array.isArray(jobs) || jobs.length === 0) throw new Error("jobs must be a non-empty array");
  jobs.forEach((j, i) => {
    num(j?.duration, `jobs[${i}].duration`);
    if (j.duration <= 0) throw new Error(`jobs[${i}].duration must be positive`);
    if (j.due !== undefined) num(j.due, `jobs[${i}].due`);
    if (j.weight !== undefined) num(j.weight, `jobs[${i}].weight`);
  });
  const named = jobs.map((j, i) => ({ name: j.name ?? `job-${i}`, duration: j.duration, due: j.due ?? Infinity, weight: j.weight ?? 1 }));
  const sequence = (ordered) => {
    let t = 0;
    return ordered.map((j) => { const start = t; t += j.duration; return { name: j.name, start: round(start), finish: round(t), due: j.due === Infinity ? null : j.due, lateBy: j.due === Infinity ? 0 : round(Math.max(0, t - j.due)) }; });
  };
  const metrics = (seq) => ({
    makespan: seq.length ? seq[seq.length - 1].finish : 0,
    meanFlowTime: round(seq.reduce((a, s) => a + s.finish, 0) / Math.max(1, seq.length)),
    maxLateness: round(Math.max(0, ...seq.map((s) => s.lateBy))),
    lateJobs: seq.filter((s) => s.lateBy > 0).length,
  });
  const by = (fn) => [...named].sort(fn);
  const rules = {
    spt: sequence(by((a, b) => a.duration - b.duration)),
    wspt: sequence(by((a, b) => a.duration / a.weight - b.duration / b.weight)),
    edd: sequence(by((a, b) => a.due - b.due)),
  };
  // Moore–Hodgson: EDD order, drop the longest job whenever one runs late.
  const kept = [], dropped = [];
  let t = 0;
  for (const j of by((a, b) => a.due - b.due)) {
    kept.push(j); t += j.duration;
    if (t > j.due) {
      let longest = 0;
      kept.forEach((k, i) => { if (k.duration > kept[longest].duration) longest = i; });
      const [removed] = kept.splice(longest, 1);
      dropped.push(removed.name); t -= removed.duration;
    }
  }
  const result = {
    type: "schedule", optimal: true,
    method: "spt / wspt (smith) / edd / moore-hodgson",
    rules: Object.fromEntries(Object.entries(rules).map(([k, seq]) => [k, { sequence: seq, ...metrics(seq) }])),
    maxOnTime: { sequence: sequence(kept), onTimeJobs: kept.length, dropped },
  };
  if (machines > 1) {
    if (!Number.isInteger(machines)) throw new Error("machines must be an integer");
    const loads = new Float64Array(machines);
    const assign = Array.from({ length: machines }, () => []);
    for (const j of by((a, b) => b.duration - a.duration)) {
      let m = 0;
      loads.forEach((l, i) => { if (l < loads[m]) m = i; });
      assign[m].push(j.name); loads[m] += j.duration;
    }
    result.parallel = { method: "lpt list scheduling", machines: assign.map((list, i) => ({ machine: i, jobs: list, load: round(loads[i]) })), makespan: round(Math.max(...loads)), lowerBound: round(Math.max(named.reduce((a, j) => a + j.duration, 0) / machines, Math.max(...named.map((j) => j.duration)))) };
  }
  return result;
}

// Weighted interval scheduling: exact DP after sorting by finish time.
export function solveIntervals({ intervals } = {}) {
  if (!Array.isArray(intervals) || intervals.length === 0) throw new Error("intervals must be a non-empty array");
  const list = intervals.map((iv, i) => {
    num(iv?.start, `intervals[${i}].start`); num(iv?.end, `intervals[${i}].end`);
    if (iv.end <= iv.start) throw new Error(`intervals[${i}] must end after it starts`);
    return { name: iv.name ?? `interval-${i}`, start: iv.start, end: iv.end, weight: iv.weight ?? 1 };
  }).sort((a, b) => a.end - b.end);
  const n = list.length, dp = new Float64Array(n + 1), take = new Array(n + 1).fill(false);
  const prev = list.map((iv, i) => {
    let lo = 0, hi = i;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].end <= iv.start) lo = mid + 1; else hi = mid; }
    return lo;
  });
  for (let i = 1; i <= n; i++) {
    const withIt = list[i - 1].weight + dp[prev[i - 1]];
    if (withIt > dp[i - 1]) { dp[i] = withIt; take[i] = true; } else dp[i] = dp[i - 1];
  }
  const chosen = [];
  for (let i = n; i > 0;) { if (take[i]) { chosen.push(list[i - 1]); i = prev[i - 1]; } else i--; }
  chosen.reverse();
  return { type: "intervals", optimal: true, method: "weighted interval DP", chosen, totalWeight: round(dp[n]) };
}

// Dijkstra over an adjacency list: edges = [{from,to,weight}] with node ids.
export function solveShortestPath({ edges, source, target, directed = false } = {}) {
  if (!Array.isArray(edges) || edges.length === 0) throw new Error("edges must be a non-empty array");
  const adj = new Map();
  const add = (a, b, w) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push({ to: b, w }); };
  edges.forEach((e, i) => {
    if (e?.from === undefined || e?.to === undefined) throw new Error(`edges[${i}] needs from and to`);
    num(e.weight, `edges[${i}].weight`);
    if (e.weight < 0) throw new Error("dijkstra needs non-negative weights");
    add(String(e.from), String(e.to), e.weight);
    if (!directed) add(String(e.to), String(e.from), e.weight);
  });
  const src = String(source), dst = String(target);
  if (!adj.has(src)) throw new Error(`source "${src}" is not in the graph`);
  const dist = new Map([[src, 0]]), prev = new Map(), done = new Set();
  while (true) {
    let u = null, best = Infinity;
    for (const [node, d] of dist) if (!done.has(node) && d < best) { best = d; u = node; }
    if (u === null) break;
    done.add(u);
    if (u === dst) break;
    for (const { to, w } of adj.get(u) ?? []) {
      const nd = best + w;
      if (nd < (dist.get(to) ?? Infinity)) { dist.set(to, nd); prev.set(to, u); }
    }
  }
  if (!dist.has(dst)) return { type: "shortest-path", optimal: true, method: "dijkstra", reachable: false, path: [], distance: null };
  const path = [];
  for (let cur = dst; cur !== undefined; cur = prev.get(cur)) { path.push(cur); if (cur === src) break; }
  path.reverse();
  return { type: "shortest-path", optimal: true, method: "dijkstra", reachable: true, path, distance: round(dist.get(dst)) };
}

// Dinic max-flow.
export function solveMaxFlow({ edges, source, sink } = {}) {
  if (!Array.isArray(edges) || edges.length === 0) throw new Error("edges must be a non-empty array");
  const ids = new Map();
  const id = (x) => { const k = String(x); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); };
  const parsed = edges.map((e, i) => { num(e?.capacity, `edges[${i}].capacity`); if (e.capacity < 0) throw new Error("capacity must not be negative"); return { from: id(e.from), to: id(e.to), cap: e.capacity, fromName: String(e.from), toName: String(e.to) }; });
  const s = id(source), t = id(sink), n = ids.size;
  const graph = Array.from({ length: n }, () => []);
  const addEdge = (fr, to, cap) => { graph[fr].push({ to, rev: graph[to].length, cap }); graph[to].push({ to: fr, rev: graph[fr].length - 1, cap: 0 }); return graph[fr][graph[fr].length - 1]; };
  const refs = parsed.map((e) => ({ ...e, edge: addEdge(e.from, e.to, e.cap) }));
  let flow = 0;
  while (true) {
    const level = new Int32Array(n).fill(-1); level[s] = 0;
    const queue = [s];
    while (queue.length) { const u = queue.shift(); for (const e of graph[u]) if (e.cap > 0 && level[e.to] < 0) { level[e.to] = level[u] + 1; queue.push(e.to); } }
    if (level[t] < 0) break;
    const it = new Int32Array(n);
    const dfs = (u, f) => {
      if (u === t) return f;
      for (; it[u] < graph[u].length; it[u]++) {
        const e = graph[u][it[u]];
        if (e.cap > 0 && level[e.to] === level[u] + 1) {
          const pushed = dfs(e.to, Math.min(f, e.cap));
          if (pushed > 0) { e.cap -= pushed; graph[e.to][e.rev].cap += pushed; return pushed; }
        }
      }
      return 0;
    };
    let pushed;
    while ((pushed = dfs(s, Infinity)) > 0) flow += pushed;
  }
  return { type: "max-flow", optimal: true, method: "dinic", maxFlow: round(flow), flows: refs.map((r) => ({ from: r.fromName, to: r.toName, flow: round(r.cap - r.edge.cap), capacity: r.cap })).filter((f) => f.flow > 0) };
}

export const PROBLEM_TYPES = ["tsp", "vrp", "knapsack", "assignment", "bin-packing", "schedule", "intervals", "shortest-path", "max-flow"];

export function solve(problem) {
  if (!problem || typeof problem !== "object") throw new Error("problem must be a JSON object with a type field");
  switch (problem.type) {
    case "tsp": return solveTsp(problem);
    case "vrp": return solveVrp(problem);
    case "knapsack": return solveKnapsack(problem);
    case "assignment": return solveAssignment(problem);
    case "bin-packing": return solveBinPacking(problem);
    case "schedule": return solveSchedule(problem);
    case "intervals": return solveIntervals(problem);
    case "shortest-path": return solveShortestPath(problem);
    case "max-flow": return solveMaxFlow(problem);
    default: throw new Error(`unknown problem type "${problem.type}"; use one of: ${PROBLEM_TYPES.join(", ")}`);
  }
}

export function randomProblem(type, seed = 1, size = 12) {
  const rand = rng(seed);
  const points = (count, spread = 100) => Array.from({ length: count }, () => ({ x: Math.round(rand() * spread), y: Math.round(rand() * spread) }));
  switch (type) {
    case "tsp": return { type, points: points(size) };
    case "vrp": return { type, points: points(size), demands: [0, ...Array.from({ length: size - 1 }, () => 1 + Math.floor(rand() * 9))], capacity: 25 };
    case "knapsack": return { type, capacity: size * 4, items: Array.from({ length: size }, (_, i) => ({ name: `item-${i}`, weight: 1 + Math.floor(rand() * 15), value: 1 + Math.floor(rand() * 40) })) };
    case "assignment": return { type, cost: Array.from({ length: Math.min(size, 8) }, () => Array.from({ length: Math.min(size, 8) }, () => 1 + Math.floor(rand() * 50))) };
    case "bin-packing": return { type, capacity: 100, items: Array.from({ length: size * 2 }, () => 5 + Math.floor(rand() * 55)) };
    case "schedule": return { type, machines: 3, jobs: Array.from({ length: size }, (_, i) => ({ name: `job-${i}`, duration: 1 + Math.floor(rand() * 10), due: 5 + Math.floor(rand() * 30), weight: 1 + Math.floor(rand() * 5) })) };
    case "intervals": return { type, intervals: Array.from({ length: size }, (_, i) => { const start = Math.floor(rand() * 40); return { name: `slot-${i}`, start, end: start + 1 + Math.floor(rand() * 8), weight: 1 + Math.floor(rand() * 10) }; }) };
    case "shortest-path": {
      const edges = [];
      for (let i = 0; i < size - 1; i++) edges.push({ from: `n${i}`, to: `n${i + 1}`, weight: 1 + Math.floor(rand() * 9) });
      for (let i = 0; i < size; i++) edges.push({ from: `n${Math.floor(rand() * size)}`, to: `n${Math.floor(rand() * size)}`, weight: 1 + Math.floor(rand() * 15) });
      return { type, edges: edges.filter((e) => e.from !== e.to), source: "n0", target: `n${size - 1}` };
    }
    case "max-flow": {
      const edges = [];
      for (let i = 1; i < size; i++) { edges.push({ from: "source", to: `n${i}`, capacity: 1 + Math.floor(rand() * 10) }); edges.push({ from: `n${i}`, to: "sink", capacity: 1 + Math.floor(rand() * 10) }); }
      for (let i = 1; i < size - 1; i++) edges.push({ from: `n${i}`, to: `n${i + 1}`, capacity: 1 + Math.floor(rand() * 6) });
      return { type, edges, source: "source", sink: "sink" };
    }
    default: throw new Error(`unknown problem type "${type}"`);
  }
}

export function summarise(result) {
  switch (result.type) {
    case "tsp": return `tour ${result.tour.join(" → ")} → ${result.tour[0]} · length ${result.length} · ${result.optimal ? "optimal" : "heuristic"}`;
    case "vrp": return `${result.vehiclesUsed} route(s) · total length ${result.totalLength}`;
    case "knapsack": return `value ${result.totalValue} · weight ${result.totalWeight}/${result.capacity} · ${result.chosen.length} item kind(s)`;
    case "assignment": return `${result.pairs.length} pair(s) · total cost ${result.totalCost}`;
    case "bin-packing": return `${result.binCount} bin(s) · lower bound ${result.lowerBound}${result.optimal ? " · optimal" : ""}`;
    case "schedule": return `max on-time ${result.maxOnTime.onTimeJobs} job(s), dropped ${result.maxOnTime.dropped.length}`;
    case "intervals": return `${result.chosen.length} interval(s) · total weight ${result.totalWeight}`;
    case "shortest-path": return result.reachable ? `${result.path.join(" → ")} · distance ${result.distance}` : "no path";
    case "max-flow": return `max flow ${result.maxFlow}`;
    default: return JSON.stringify(result);
  }
}

export function toMarkdown(problem, result) {
  return [`# OR-7 result — ${result.type}`, "", `- Method: ${result.method}`, `- Optimal: ${result.optimal ? "yes (proven)" : "no (heuristic)"}`, `- Summary: ${summarise(result)}`, "", "## Result", "", "```json", JSON.stringify(result, null, 2), "```", "", "## Problem", "", "```json", JSON.stringify(problem, null, 2), "```", ""].join("\n");
}

export function round(v) { return Math.round(v * 1000) / 1000; }
