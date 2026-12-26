# OR-7

Operations-research solvers in one folder — routing, scheduling, packing,
assignment and flow problems from a JSON file, with no dependencies and no
API key. Exact solvers where the problem size allows it, well-known
heuristics where it does not, and every result says which one it is.

Inspired by [google/or-tools](https://github.com/google/or-tools), Google's
operations-research toolkit. OR-7 is an original, much smaller
implementation of the same idea for everyday problem sizes: describe the
problem as JSON, get an answer you can check.

## Quick start

Requires Node.js 18 or newer. There is nothing to install.

```bash
node bin/or7.js demo                                  # solve one of each type
node bin/or7.js solve examples/delivery-routes.json   # solve a problem file
node bin/or7.js example tsp --seed 5 --size 30        # random problem + solution
node bin/or7.js serve                                 # local studio on 127.0.0.1:4187
node --test                                           # run the test suite
```

## Problem types

| Type | Method | Optimal? |
| --- | --- | --- |
| `tsp` | Held–Karp DP up to 16 cities, then nearest-neighbour + 2-opt restarts | exact ≤ 16 |
| `vrp` | Clarke–Wright savings + per-route 2-opt, capacity-checked | heuristic |
| `knapsack` | 0/1 or unbounded dynamic programming | exact |
| `assignment` | Hungarian algorithm, rectangular matrices, minimise or maximise | exact |
| `bin-packing` | First-fit and best-fit decreasing, compared with the volume lower bound | proven when it meets the bound |
| `schedule` | SPT, WSPT (Smith's rule), EDD, Moore–Hodgson max on-time set, LPT across machines | exact for each rule's objective |
| `intervals` | Weighted interval scheduling DP | exact |
| `shortest-path` | Dijkstra, directed or undirected | exact |
| `max-flow` | Dinic's algorithm, with per-edge flows | exact |

Every result carries `optimal: true/false` and the `method` used, so a
heuristic answer is never dressed up as a proven one.

## Problem format

A problem is a JSON object with a `type` field:

```json
{ "type": "tsp", "points": [{ "x": 0, "y": 0 }, { "x": 3, "y": 4 }, { "x": 6, "y": 1 }] }
```

```json
{ "type": "knapsack", "capacity": 10,
  "items": [{ "name": "tent", "weight": 4, "value": 9 }, { "name": "stove", "weight": 3, "value": 7 }] }
```

```json
{ "type": "vrp", "points": [{ "x": 0, "y": 0 }, { "x": 2, "y": 3 }],
  "demands": [0, 5], "capacity": 20 }
```

For `vrp`, the depot is index 0 and `demands[0]` is ignored. Routing
problems accept either `points` (Euclidean distances) or a ready-made
`dist` matrix. See `examples/` for runnable files, and
[docs/methods.md](docs/methods.md) for input shapes per type and the limits
of each solver.

## CLI

```bash
node bin/or7.js solve problem.json --md --out result.md   # Markdown report
node bin/or7.js types                                     # list problem types
node bin/or7.js bench --size 80                           # time each solver
node bin/or7.js mcp                                       # MCP stdio server for AI agents
```

## Local studio

`node bin/or7.js serve` opens a studio on `http://127.0.0.1:4187/` — pick a
problem type, generate a seeded example or paste your own JSON, solve, and
see TSP/VRP routes drawn on a canvas. It binds to 127.0.0.1 only and makes
no external calls.

## Library use

```js
import { solve, randomProblem } from "./src/solvers.js";

const result = solve({ type: "assignment", cost: [[9, 2, 7], [6, 4, 3], [5, 8, 1]] });
console.log(result.totalCost); // 9
```

## MCP

`node bin/or7.js mcp` serves three solve-only tools over stdio
(`solve_problem`, `random_problem`, `list_problem_types`) so an AI agent can
optimise without a browser. Tools return data only — they never write files
or run commands. See [SKILL.md](SKILL.md).

## Limits, stated plainly

- This is not a constraint-programming or MIP solver. There is no general
  modelling language; each problem type has a fixed shape.
- TSP is exact only up to 16 cities (Held–Karp memory grows as n·2ⁿ);
  larger tours use a heuristic that is usually close but not proven.
- VRP and bin packing are heuristics. Bin packing reports the volume lower
  bound so you can see the gap; VRP has no bound.
- Knapsack weights and capacity must be integers, and the DP table is
  capped (capacity ≤ 200,000, items × capacity ≤ 20M cells).
- Shortest path needs non-negative weights (Dijkstra). No negative-cycle
  detection, no time windows, no multi-depot routing.

## Tests

24 tests cover known optima (textbook knapsack, assignment, max-flow/min-cut,
Moore–Hodgson), feasibility invariants (VRP visits each customer once within
capacity, bin packing never overflows), the CLI, the MCP tools and the studio
API. Run them with `node --test`.

## Licence

MIT — see [LICENSE](LICENSE).
