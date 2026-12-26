import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { callTool, handleMessage, TOOLS } from "../src/mcp.js";
import { createStudioServer } from "../src/server.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = (...args) => execFileSync("node", [join(root, "bin/or7.js"), ...args], { encoding: "utf8" });

test("cli demo solves every type", () => {
  const out = cli("demo");
  for (const type of ["tsp", "vrp", "knapsack", "assignment", "bin-packing", "schedule", "intervals", "shortest-path", "max-flow"]) {
    assert.match(out, new RegExp(type));
  }
});

test("cli solve reads a problem file and can emit markdown", () => {
  const dir = mkdtempSync(join(tmpdir(), "or7-"));
  const file = join(dir, "problem.json");
  writeFileSync(file, JSON.stringify({ type: "knapsack", capacity: 5, items: [{ name: "a", weight: 2, value: 3 }, { name: "b", weight: 3, value: 4 }] }));
  const parsed = JSON.parse(cli("solve", file));
  assert.equal(parsed.result.totalValue, 7);
  assert.match(cli("solve", file, "--md"), /# OR-7 result — knapsack/);
});

test("cli example is seeded and reproducible", () => {
  assert.equal(cli("example", "tsp", "--seed", "5"), cli("example", "tsp", "--seed", "5"));
});

test("mcp tools list, call and error paths", () => {
  assert.equal(TOOLS.length, 3);
  const list = handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal(list.result.tools.length, 3);
  const solved = callTool("solve_problem", { problem: { type: "assignment", cost: [[1, 9], [9, 1]] } });
  assert.equal(solved.result.totalCost, 2);
  const bad = handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "solve_problem", arguments: { problem: { type: "nope" } } } });
  assert.equal(bad.result.isError, true);
  assert.equal(handleMessage({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
});

test("studio server serves the page and solves over the API", async () => {
  const server = createStudioServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await (await fetch(base + "/")).text();
    assert.match(page, /OR-7 studio/);
    const types = await (await fetch(base + "/api/types")).json();
    assert.equal(types.types.length, 9);
    const example = await (await fetch(base + "/api/example?type=vrp&seed=3&size=10")).json();
    assert.equal(example.result.type, "vrp");
    const solved = await (await fetch(base + "/api/solve", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "max-flow", source: "s", sink: "t", edges: [{ from: "s", to: "t", capacity: 4 }] }),
    })).json();
    assert.equal(solved.result.maxFlow, 4);
    assert.match(solved.markdown, /max-flow/);
    const missing = await fetch(base + "/../src/solvers.js");
    assert.equal(missing.status, 404);
    const invalid = await fetch(base + "/api/solve", { method: "POST", body: JSON.stringify({ type: "nope" }) });
    assert.equal(invalid.status, 400);
  } finally {
    server.close();
  }
});
