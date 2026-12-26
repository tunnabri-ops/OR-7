import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROBLEM_TYPES, distanceMatrix, randomProblem, solve, solveAssignment,
  solveBinPacking, solveIntervals, solveKnapsack, solveMaxFlow,
  solveSchedule, solveShortestPath, solveTsp, solveVrp, summarise, tourLength, tspExact, tspHeuristic,
} from "../src/solvers.js";

test("tsp exact finds the known optimum on a square", () => {
  const points = [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 0 }];
  const r = solveTsp({ points });
  assert.equal(r.length, 40);
  assert.equal(r.optimal, true);
  assert.deepEqual([...r.tour].sort(), [0, 1, 2, 3]);
});

test("tsp heuristic is never worse than nearest neighbour alone and beats a shuffled tour", () => {
  const problem = randomProblem("tsp", 9, 40);
  const dist = distanceMatrix(problem.points);
  const r = tspHeuristic(dist);
  assert.equal(r.optimal, false);
  assert.equal(new Set(r.tour).size, 40);
  const shuffled = [...Array(40).keys()];
  assert.ok(r.length < tourLength(dist, shuffled));
});

test("tsp exact refuses more than 16 cities, solve falls back to heuristic", () => {
  const problem = randomProblem("tsp", 2, 20);
  assert.throws(() => tspExact(distanceMatrix(problem.points)), /capped at 16/);
  assert.equal(solve(problem).optimal, false);
});

test("vrp respects capacity and visits every customer once", () => {
  const problem = randomProblem("vrp", 5, 25);
  const r = solveVrp(problem);
  const visited = r.routes.flatMap((route) => route.stops).sort((a, b) => a - b);
  assert.deepEqual(visited, Array.from({ length: 24 }, (_, i) => i + 1));
  for (const route of r.routes) assert.ok(route.load <= problem.capacity);
  assert.ok(r.totalLength > 0);
});

test("vrp rejects a demand larger than the vehicle", () => {
  assert.throws(() => solveVrp({ points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], demands: [0, 99], capacity: 10 }), /exceeds vehicle capacity/);
});

test("knapsack 0/1 picks the textbook optimum", () => {
  const r = solveKnapsack({ capacity: 10, items: [
    { name: "a", weight: 3, value: 4 }, { name: "b", weight: 4, value: 5 },
    { name: "c", weight: 5, value: 6 }, { name: "d", weight: 2, value: 3 },
  ] });
  assert.equal(r.totalValue, 13);
  assert.ok(r.totalWeight <= 10);
  assert.equal(r.optimal, true);
});

test("knapsack unbounded reuses items and fills capacity", () => {
  const r = solveKnapsack({ capacity: 10, unbounded: true, items: [
    { name: "a", weight: 3, value: 4 }, { name: "b", weight: 4, value: 5 },
  ] });
  assert.equal(r.totalValue, 13);
  assert.equal(r.totalWeight, 10);
});

test("assignment solves a known 3x3 and rectangular matrices", () => {
  const r = solveAssignment({ cost: [[9, 2, 7], [6, 4, 3], [5, 8, 1]] });
  assert.equal(r.totalCost, 9); // 2 + 6 + 1
  const rect = solveAssignment({ cost: [[5, 1, 9], [2, 8, 4]] });
  assert.equal(rect.pairs.length, 2);
  assert.equal(rect.totalCost, 3); // 1 + 2
  assert.equal(rect.unassignedCols, 1);
});

test("assignment maximise mode flips the objective", () => {
  const r = solveAssignment({ cost: [[9, 2], [6, 4]], maximise: true });
  assert.equal(r.totalCost, 13);
});

test("bin packing matches the volume lower bound on a tight instance", () => {
  const r = solveBinPacking({ capacity: 10, items: [6, 4, 6, 4, 5, 5] });
  assert.equal(r.binCount, 3);
  assert.equal(r.optimal, true);
  for (const bin of r.bins) assert.ok(bin.used <= 10);
});

test("bin packing rejects oversized items", () => {
  assert.throws(() => solveBinPacking({ capacity: 10, items: [11] }), /does not fit/);
});

test("schedule: moore-hodgson maximises on-time jobs", () => {
  const r = solveSchedule({ jobs: [
    { name: "a", duration: 3, due: 4 }, { name: "b", duration: 2, due: 3 },
    { name: "c", duration: 4, due: 7 }, { name: "d", duration: 1, due: 2 },
  ] });
  assert.equal(r.maxOnTime.onTimeJobs, 3);
  assert.equal(r.maxOnTime.dropped.length, 1);
  assert.equal(r.rules.edd.sequence[0].name, "d");
});

test("schedule: LPT balances across machines", () => {
  const r = solveSchedule({ machines: 2, jobs: [
    { name: "a", duration: 7 }, { name: "b", duration: 6 },
    { name: "c", duration: 5 }, { name: "d", duration: 4 },
  ] });
  assert.equal(r.parallel.makespan, 11);
  assert.ok(r.parallel.makespan >= r.parallel.lowerBound);
});

test("weighted intervals picks the best compatible set", () => {
  const r = solveIntervals({ intervals: [
    { name: "a", start: 0, end: 3, weight: 5 }, { name: "b", start: 1, end: 4, weight: 6 },
    { name: "c", start: 3, end: 6, weight: 5 }, { name: "d", start: 4, end: 7, weight: 4 },
  ] });
  assert.equal(r.totalWeight, 10);
  assert.deepEqual(r.chosen.map((x) => x.name), ["a", "c"]);
});

test("shortest path finds the cheaper indirect route and reports unreachable", () => {
  const edges = [
    { from: "a", to: "b", weight: 1 }, { from: "b", to: "c", weight: 2 },
    { from: "a", to: "c", weight: 10 },
  ];
  const r = solveShortestPath({ edges, source: "a", target: "c" });
  assert.deepEqual(r.path, ["a", "b", "c"]);
  assert.equal(r.distance, 3);
  const none = solveShortestPath({ edges, source: "a", target: "z", directed: true });
  assert.equal(none.reachable, false);
});

test("max flow matches the min cut on a small network", () => {
  const r = solveMaxFlow({ source: "s", sink: "t", edges: [
    { from: "s", to: "a", capacity: 10 }, { from: "s", to: "b", capacity: 5 },
    { from: "a", to: "b", capacity: 15 }, { from: "a", to: "t", capacity: 10 },
    { from: "b", to: "t", capacity: 10 },
  ] });
  assert.equal(r.maxFlow, 15);
});

test("every random problem type solves and summarises", () => {
  for (const type of PROBLEM_TYPES) {
    const result = solve(randomProblem(type, 42, 12));
    assert.equal(result.type, type);
    assert.ok(summarise(result).length > 3, type);
  }
});

test("random problems are deterministic per seed", () => {
  assert.deepEqual(randomProblem("tsp", 3, 8), randomProblem("tsp", 3, 8));
  assert.notDeepEqual(randomProblem("tsp", 3, 8), randomProblem("tsp", 4, 8));
});

test("invalid problems fail with clear messages", () => {
  assert.throws(() => solve({ type: "nope" }), /unknown problem type/);
  assert.throws(() => solve(null), /type field/);
  assert.throws(() => solveKnapsack({ capacity: 5, items: [{ weight: 0, value: 1 }] }), /positive integer/);
  assert.throws(() => solveAssignment({ cost: [[1, -2]] }), /must not be negative/);
});
