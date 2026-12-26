#!/usr/bin/env node
// OR-7 command line: solve JSON problems, generate examples, benchmark,
// run the local studio, or serve MCP over stdio.
import { readFileSync, writeFileSync } from "node:fs";
import { PROBLEM_TYPES, randomProblem, solve, summarise, toMarkdown } from "../src/solvers.js";
import { serve } from "../src/server.js";
import { serveMcp } from "../src/mcp.js";

const HELP = `OR-7 — operations-research solvers in one folder, zero dependencies.

Usage:
  or7 solve <problem.json> [--md] [--out result.md]   solve a problem file
  or7 example <type> [--seed N] [--size N]            print a random problem + solution
  or7 types                                           list problem types
  or7 demo                                            solve one of each type
  or7 bench [--size N]                                time each solver on a random instance
  or7 serve [--port N]                                local studio (127.0.0.1)
  or7 mcp                                             MCP stdio server

Problem types: ${PROBLEM_TYPES.join(", ")}
A problem is JSON with a "type" field — see examples/ and the README.`;

function flag(args, name, fallback) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
}

function main(argv) {
  const [cmd, ...rest] = argv;
  switch (cmd) {
    case "solve": {
      const file = rest.find((a) => !a.startsWith("--"));
      if (!file) throw new Error("usage: or7 solve <problem.json>");
      const problem = JSON.parse(readFileSync(file, "utf8"));
      const result = solve(problem);
      const out = flag(rest, "--out");
      if (out) writeFileSync(out, toMarkdown(problem, result));
      console.log(rest.includes("--md") ? toMarkdown(problem, result) : JSON.stringify({ summary: summarise(result), result }, null, 2));
      return;
    }
    case "example": {
      const type = rest[0] || "tsp";
      const problem = randomProblem(type, Number(flag(rest, "--seed", 1)), Number(flag(rest, "--size", 12)));
      const result = solve(problem);
      console.log(JSON.stringify({ problem, summary: summarise(result), result }, null, 2));
      return;
    }
    case "types":
      console.log(PROBLEM_TYPES.join("\n"));
      return;
    case "demo":
      for (const type of PROBLEM_TYPES) {
        const problem = randomProblem(type, 42, 12);
        console.log(`${type.padEnd(14)} ${summarise(solve(problem))}`);
      }
      return;
    case "bench": {
      const size = Number(flag(rest, "--size", 60));
      for (const type of PROBLEM_TYPES) {
        const problem = randomProblem(type, 7, size);
        const start = performance.now();
        const result = solve(problem);
        console.log(`${type.padEnd(14)} ${(performance.now() - start).toFixed(1).padStart(8)} ms  ${summarise(result)}`);
      }
      return;
    }
    case "serve":
      serve(Number(flag(rest, "--port", 4187)));
      return;
    case "mcp":
      serveMcp();
      return;
    case undefined:
    case "help":
    case "--help":
      console.log(HELP);
      return;
    default:
      throw new Error(`unknown command "${cmd}"\n\n${HELP}`);
  }
}

try { main(process.argv.slice(2)); }
catch (err) { console.error(`error: ${err.message || err}`); process.exit(1); }
