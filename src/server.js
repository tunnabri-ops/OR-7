// Local studio server. Binds 127.0.0.1 only; solving happens in-process,
// nothing leaves the machine.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PROBLEM_TYPES, randomProblem, solve, summarise, toMarkdown } from "./solvers.js";

const publicDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error("request body too large (1 MB limit)");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

export function createStudioServer() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const q = Object.fromEntries(url.searchParams);
      if (url.pathname === "/" || url.pathname === "/index.html") {
        return send(res, 200, await readFile(join(publicDir, "index.html"), "utf8"), "text/html; charset=utf-8");
      }
      if (url.pathname === "/api/types") return send(res, 200, JSON.stringify({ types: PROBLEM_TYPES }));
      if (url.pathname === "/api/example") {
        const type = q.type || "tsp";
        const problem = randomProblem(type, Number(q.seed || 1), Number(q.size || 12));
        return send(res, 200, JSON.stringify({ problem, result: solve(problem) }));
      }
      if (url.pathname === "/api/solve" && req.method === "POST") {
        const problem = await readJson(req);
        const result = solve(problem);
        return send(res, 200, JSON.stringify({ result, summary: summarise(result), markdown: toMarkdown(problem, result) }));
      }
      return send(res, 404, JSON.stringify({ error: "not found" }));
    } catch (err) {
      return send(res, 400, JSON.stringify({ error: String(err.message || err) }));
    }
  });
}

export function serve(port = 4187) {
  const server = createStudioServer();
  server.listen(port, "127.0.0.1", () => console.log(`OR-7 studio: http://127.0.0.1:${port}/`));
  return server;
}
