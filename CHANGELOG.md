# Changelog

## 1.0.0

- Nine solvers from one JSON problem format: TSP (Held–Karp exact ≤ 16
  cities, nearest-neighbour + 2-opt above), capacitated VRP (Clarke–Wright
  savings + 2-opt), 0/1 and unbounded knapsack DP, Hungarian assignment
  (rectangular, maximise mode), bin packing (first/best-fit decreasing with
  volume lower bound), single-machine scheduling rules (SPT, WSPT, EDD,
  Moore–Hodgson) plus LPT across machines, weighted interval scheduling,
  Dijkstra shortest path, Dinic max flow.
- Every result states its method and whether it is proven optimal.
- CLI (`solve`, `example`, `types`, `demo`, `bench`, `serve`, `mcp`),
  local studio with route plotting, MCP stdio server with three solve-only
  tools, seeded random problem generator, Markdown reports.
- 24 tests, zero dependencies.
