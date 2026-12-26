// MCP stdio server: lets an AI agent solve optimisation problems.
// Solve-only — tools return data, they never write files or run commands.
import { PROBLEM_TYPES, randomProblem, solve, summarise } from "./solvers.js";

export const TOOLS = [
  { name: "solve_problem", description: "Solve an operations-research problem given as JSON with a type field (tsp, vrp, knapsack, assignment, bin-packing, schedule, intervals, shortest-path, max-flow). Exact where the size allows; the result says whether it is proven optimal.", inputSchema: { type: "object", properties: { problem: { type: "object" } }, required: ["problem"] } },
  { name: "random_problem", description: "Generate a seeded random problem of a type, with its solution — useful for examples and benchmarks.", inputSchema: { type: "object", properties: { type: { type: "string", enum: PROBLEM_TYPES }, seed: { type: "number" }, size: { type: "number" } }, required: ["type"] } },
  { name: "list_problem_types", description: "List the problem types OR-7 can solve, with the method used for each.", inputSchema: { type: "object", properties: {} } },
];

const METHODS = {
  tsp: "Held-Karp exact up to 16 cities, then nearest-neighbour + 2-opt",
  vrp: "Clarke-Wright savings + 2-opt (heuristic)",
  knapsack: "exact 0/1 or unbounded DP",
  assignment: "Hungarian algorithm (exact, rectangular ok)",
  "bin-packing": "first/best-fit decreasing, compared against the volume lower bound",
  schedule: "SPT, WSPT (Smith), EDD, Moore-Hodgson, LPT across machines",
  intervals: "weighted interval DP (exact)",
  "shortest-path": "Dijkstra (exact, non-negative weights)",
  "max-flow": "Dinic (exact)",
};

export function callTool(name, args = {}) {
  switch (name) {
    case "solve_problem": {
      const result = solve(args.problem);
      return { result, summary: summarise(result) };
    }
    case "random_problem": {
      const problem = randomProblem(args.type, args.seed ?? 1, args.size ?? 12);
      const result = solve(problem);
      return { problem, result, summary: summarise(result) };
    }
    case "list_problem_types": return { types: PROBLEM_TYPES.map((type) => ({ type, method: METHODS[type] })) };
    default: throw new Error(`unknown tool: ${name}`);
  }
}

export function handleMessage(msg) {
  if (!msg || typeof msg !== "object") return null;
  const { id, method, params } = msg;
  if (method === "initialize") {
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "or-7", version: "1.0.0" } } };
  }
  if (method === "notifications/initialized") return null;
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    try {
      const result = callTool(params?.name, params?.arguments || {});
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } };
    } catch (err) {
      return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: String(err.message || err) }] } };
    }
  }
  if (id === undefined) return null;
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `method not found: ${method}` } };
}

export function serveMcp(input = process.stdin, output = process.stdout) {
  let buffer = "";
  input.setEncoding("utf8");
  input.on("data", (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      let reply = null;
      try { reply = handleMessage(JSON.parse(line)); }
      catch { reply = { jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }; }
      if (reply) output.write(JSON.stringify(reply) + "\n");
    }
  });
}
