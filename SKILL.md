---
name: or-7
description: Solve operations-research problems (TSP, vehicle routing, knapsack, assignment, bin packing, scheduling, weighted intervals, shortest path, max flow) from JSON, locally and exactly where size allows. Use when a user asks for an optimal route, schedule, packing, assignment or flow, or wants to check a heuristic answer against a proven optimum.
---

# OR-7

Zero-dependency Node.js toolkit. No install, no API key.

## Solve a problem

Write the problem as JSON with a `type` field, then:

```bash
node bin/or7.js solve problem.json          # JSON result + one-line summary
node bin/or7.js solve problem.json --md     # Markdown report
node bin/or7.js example vrp --seed 5        # seeded random problem + solution
node bin/or7.js demo                        # one solved example of each type
```

Types: `tsp`, `vrp`, `knapsack`, `assignment`, `bin-packing`, `schedule`,
`intervals`, `shortest-path`, `max-flow`. Input shapes are documented in
`docs/methods.md`; runnable files are in `examples/`.

## MCP

```bash
node bin/or7.js mcp
```

Tools: `solve_problem` (problem JSON in, result + summary out),
`random_problem` (seeded example with solution), `list_problem_types`.
Solve-only: tools never write files or run commands.

## Rules for reporting results

- Always relay the `optimal` flag honestly: TSP above 16 cities, VRP and
  (usually) bin packing are heuristics, not proven optima.
- For bin packing, quote the lower bound next to the bin count.
- Knapsack weights/capacity must be integers; scale decimals first.
- This is not a general MIP/CP solver — if the user's problem does not fit
  one of the nine shapes, say so instead of forcing it.
