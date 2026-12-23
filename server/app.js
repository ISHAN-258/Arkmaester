import express from "express";
import cors from "cors";
import { connectDb } from "./db.js";
import dataRoutes from "./routes/data.js";
import chatRoutes from "./routes/chat.js";
import planRoutes from "./routes/plan.js";
import studyRoutes from "./routes/study.js";
import authRoutes from "./routes/auth.js";
import reviewRoutes from "./routes/reviews.js";

/**
 * Builds the Express app. Used by:
 *  - server/index.js  → local dev / long-running server (npm run dev:api)
 *  - api/index.js     → Vercel serverless function (production)
 * MongoDB connects lazily on the first request, so it also works serverless.
 */
export function createApp() {
  const app = express();
  app.use(cors({ origin: true }));
  // Study engine uploads (PDF / page photos / audio) need a bigger body than the rest
  app.use("/api/study", express.json({ limit: "4.5mb" }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", async (_req, res) => {
    try {
      const database = await connectDb();
      const ping = await database.command({ ping: 1 });
      res.json({ ok: true, mongodb: ping.ok === 1 });
    } catch (e) {
      res.status(503).json({ ok: false, error: e.message });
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
  app.use("/api/study", studyRoutes);

  app.use((err, _req, res, _next) => {
    let status = Number(err.status) || 500;
    console.error(err);
    let msg = status === 500 ? "Internal server error" : err.message;
    // Never show raw Google JSON to users
    if (/^\s*\{/.test(String(msg)) || status < 400 || status > 599) { status = 503; msg = "The AI could not answer right now. Please try again in a minute."; }
    res.status(status).json({ error: msg });
  });

  return app;
}
