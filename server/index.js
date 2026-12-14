import "./env.js";
import { connectDb, closeDb } from "./db.js";
import { createApp } from "./app.js";

const PORT = Number(process.env.PORT) || 3001;

async function main() {
  try {
    await connectDb();
    console.log("Writes go to Atlas → database arkmaester → collection appdata");
  } catch (e) {
    console.error("\n[arkmaester] MongoDB connection failed:", e.message);
    console.error("Fix MONGODB_PASSWORD in .env, then restart. The API will retry on each request.\n");
  }

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`Arkmaester API listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await closeDb();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("Failed to start server:", err.message);
  process.exit(1);
});
