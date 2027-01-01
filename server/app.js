import express from "express";
import { connectDb } from "./db.js";
import dataRoutes from "./routes/data.js";
import chatRoutes from "./routes/chat.js";
import planRoutes from "./routes/plan.js";
import roundRoutes from "./routes/round.js";
import trackRoutes from "./routes/track.js";
import tokenRoutes from "./routes/tokens.js";
import studyRoutes from "./routes/study.js";
import authRoutes from "./routes/auth.js";
import orgRoutes from "./routes/org.js";
import rankRoutes from "./routes/rank.js";
import pushRoutes from "./routes/push.js";
import usageRoutes from "./routes/usage.js";
import groupRoutes from "./routes/groups.js";
import liveRoutes from "./routes/live.js";
import statsRoutes from "./routes/stats.js";
import reviewRoutes from "./routes/reviews.js";
import { sessionUid as who } from "./auth.js";
import { requestLog } from "./requestLog.js";
import { dailyBackup } from "./backup.js";
import { apiHeaders, limit, sameSiteOnly } from "./security.js";

/**
 * Builds the Express app. Used by:
 *  - server/index.js  → local dev / long-running server (npm run dev:api)
 *  - api/index.js     → Vercel serverless function (production)
 * MongoDB connects lazily on the first request, so it also works serverless.
 */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.VERCEL) app.use(requestLog);
  app.use(apiHeaders, sameSiteOnly);

  // AI calls cost money: limited per person, before the body is even read
  const MIN = 60e3, slow = "That is a lot of AI requests. Please wait a few minutes and try again.";
  app.use("/api/study", limit("study", 12, 10 * MIN, { who, message: slow }), limit("study-day", 60, 1440 * MIN, { who, message: "Daily limit for Study AI reached. Come back tomorrow." }));
  app.use("/api/chat", limit("chat", 30, 10 * MIN, { who, message: slow }), limit("chat-day", 250, 1440 * MIN, { who, message: "Daily chat limit reached. Come back tomorrow." }));
  app.use("/api/plan", limit("plan", 20, 10 * MIN, { who, message: slow }), limit("plan-day", 120, 1440 * MIN, { who, message: "Daily voice planner limit reached. Come back tomorrow." }));
  app.use("/api/track", limit("track", 8, 10 * MIN, { who, message: slow }), limit("track-day", 80, 1440 * MIN, { who, message: "Daily limit of AI checks reached." }));
  app.use("/api", limit("api", 4000, 5 * MIN, { shared: false }));

  // Study engine uploads (PDF / page photos / audio) need a bigger body than the rest
  app.use(["/api/study", "/api/chat", "/api/tokens"], express.json({ limit: "4.5mb" }));
  app.use(express.json({ limit: "1mb" }));

  // The daily cron (vercel.json) adds ?daily=1, which saves a copy of the data. It runs once a day at most.
  app.get("/api/health", async (req, res) => {
    try {
      const database = await connectDb();
      const ping = await database.command({ ping: 1 });
      let backup;
      if (req.query.daily) backup = await dailyBackup(database, ["users", "appdata", "orgs", "reviews"]).catch((e) => { console.error("[arkmaester] backup:", e.message); return "failed"; });
      res.json({ ok: true, mongodb: ping.ok === 1, backup });
    } catch (e) {
      console.error("[arkmaester] health:", e.message);      // details stay in the server log
      res.status(503).json({ ok: false, mongodb: false });
    }
  });

  app.use("/api/data", async (_req, res, next) => {
    try {
      await connectDb();
      next();
    } catch (e) {
      console.error("[arkmaester] MongoDB connection failed:", e.message);
      res.status(503).json({ error: "MongoDB not connected" });
    }
  }, dataRoutes);

  app.use("/api/auth", async (_req, res, next) => {
    try {
      await connectDb();
      next();
    } catch (e) {
      console.error("[arkmaester] MongoDB connection failed:", e.message);
      res.status(503).json({ error: "Login is unavailable right now. Please try again." });
    }
  }, authRoutes);

  app.use("/api/org", async (_req, res, next) => {
    try { await connectDb(); next(); }
    catch (e) { console.error("[arkmaester] MongoDB connection failed:", e.message); res.status(503).json({ error: "Your organisation cannot be reached right now." }); }
  }, orgRoutes);

  app.use("/api/live", async (_req, res, next) => {
    try { await connectDb(); next(); }
    catch (e) { console.error("[arkmaester] MongoDB connection failed:", e.message); res.status(503).json({ error: "Not available right now." }); }
  }, liveRoutes);

  app.use("/api/rank", async (_req, res, next) => {
    try { await connectDb(); next(); }
    catch (e) { console.error("[arkmaester] MongoDB connection failed:", e.message); res.status(503).json({ error: "The leaderboard cannot be reached right now." }); }
  }, rankRoutes);

  for (const [path, routes] of [["/api/push", pushRoutes], ["/api/usage", usageRoutes], ["/api/groups", groupRoutes], ["/api/stats", statsRoutes]]) app.use(path, async (_req, res, next) => {
    try { await connectDb(); next(); }
    catch (e) { console.error("[arkmaester] MongoDB connection failed:", e.message); res.status(503).json({ error: "Not available right now." }); }
  }, routes);

  app.use("/api/reviews", async (_req, res, next) => {
    try {
      await connectDb();
      next();
    } catch (e) {
      console.error("[arkmaester] MongoDB connection failed:", e.message);
      res.status(503).json({ error: "Reviews are unavailable right now." });
    }
  }, reviewRoutes);

  app.use("/api/chat", chatRoutes);
  app.use("/api/plan", planRoutes);
  app.use("/api/track", trackRoutes);
  app.use("/api/tokens", tokenRoutes);
  app.use("/api/study/round", roundRoutes);
  app.use("/api/study", studyRoutes);

  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

  app.use((err, _req, res, _next) => {
    let status = Number(err.status) || 500;
    console.error(status >= 500 ? err : `[arkmaester] ${status} ${err.message}`);
    let msg = status === 500 ? "Internal server error" : err.message;
    if (err.type) msg = err.type === "entity.too.large" ? "That is too large to send." : "The request could not be read.";   // body parser: no internals
    // Never show raw Google JSON to users
    if (/^\s*\{/.test(String(msg)) || status < 400 || status > 599) { status = 503; msg = "The AI could not answer right now. Please try again in a minute."; }
    res.status(status).json({ error: msg });
  });

  return app;
}
