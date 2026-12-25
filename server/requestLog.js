// One JSON line for every API request: easy to search in the Vercel logs, and enough to work out
// slow routes (p95). Never logs the query, the body, names, emails or tokens.
import { randomUUID } from "node:crypto";

export function requestLog(req, res, next) {
  const start = process.hrtime.bigint(), id = String(req.headers["x-vercel-id"] || randomUUID()).slice(0, 80);
  res.setHeader("X-Request-Id", id);
  res.on("finish", () => {
    const ms = Math.round(Number(process.hrtime.bigint() - start) / 1e6), status = res.statusCode;
    const path = String(req.originalUrl || req.url).split("?")[0].replace(/[0-9a-f]{24}|[\w-]{20,}/gi, ":id");
    console.log(JSON.stringify({ level: status >= 500 ? "error" : ms > 3000 ? "warn" : "info", msg: "request", id, method: req.method, path, status, ms }));
  });
  next();
}
