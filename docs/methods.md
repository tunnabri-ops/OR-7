# Methods and input shapes

Each problem is a JSON object with a `type` field. Unknown fields are
ignored; missing or invalid fields fail with a message naming the field.

## tsp — travelling salesperson

```json
{ "type": "tsp", "points": [{ "x": 0, "y": 0 }] }
{ "type": "tsp", "dist": [[0, 5], [5, 0]] }
```

Held–Karp dynamic programming up to 16 cities (`optimal: true`). Above
that, nearest-neighbour tours from several seeded starts, each improved by
2-opt; the best is returned with `optimal: false`. The tour starts at city 0
and the return leg is included in `length`.

## vrp — capacitated vehicle routing

```json
{ "type": "vrp", "points": [{ "x": 0, "y": 0 }, { "x": 2, "y": 3 }],
  "demands": [0, 5], "capacity": 20, "vehicles": 4 }
```

Depot is index 0. Clarke–Wright savings merges routes while capacity
allows, then each route is improved with 2-opt. `vehicles` is optional; if
the heuristic needs more vehicles than given, solving fails rather than
returning an infeasible plan. A single demand above `capacity` is an error.

## knapsack

```json
{ "type": "knapsack", "capacity": 10, "unbounded": false,
  "items": [{ "name": "tent", "weight": 4, "value": 9 }] }
```

Weights and capacity are integers. 0/1 mode uses a full DP table (capped at
20M cells); `unbounded: true` allows repeats of each item.

## assignment

```json
{ "type": "assignment", "cost": [[9, 2], [6, 4]], "maximise": false }
```

Hungarian algorithm, O(n³). Rectangular matrices are padded; unmatched rows
or columns are reported as `unassignedRows` / `unassignedCols`.

## bin-packing

```json
{ "type": "bin-packing", "capacity": 10, "items": [6, 4, 5, 5] }
```

First-fit decreasing and best-fit decreasing both run; the better result is
returned with the volume lower bound `ceil(total / capacity)`. When the bin
count equals the bound, `optimal: true`.

## schedule

```json
{ "type": "schedule", "machines": 3,
  "jobs": [{ "name": "a", "duration": 3, "due": 4, "weight": 2 }] }
```

Returns four single-machine views — SPT (shortest first, minimises mean flow
time), WSPT (Smith's rule, minimises weighted completion time), EDD
(earliest due date, minimises maximum lateness) and Moore–Hodgson (largest
set of jobs that all finish on time, with the dropped jobs named). With
`machines > 1`, LPT list scheduling assigns jobs to identical machines and
reports the makespan next to its lower bound.

## intervals — weighted interval scheduling

```json
{ "type": "intervals", "intervals": [{ "name": "a", "start": 0, "end": 3, "weight": 5 }] }
```

Exact DP over intervals sorted by end time. Touching intervals
(`end == start`) are compatible.

## shortest-path

```json
{ "type": "shortest-path", "source": "a", "target": "c", "directed": false,
  "edges": [{ "from": "a", "to": "b", "weight": 1 }] }
```

Dijkstra; weights must be non-negative. An unreachable target returns
`reachable: false` instead of throwing.

## max-flow

```json
{ "type": "max-flow", "source": "s", "sink": "t",
  "edges": [{ "from": "s", "to": "t", "capacity": 4 }] }
```

Dinic's algorithm. Returns the flow value and the per-edge flows that carry
flow, so the result can be audited against the capacities.
