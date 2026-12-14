// Vercel serverless entry point. vercel.json sends every /api/* request here.
// Environment variables (MONGODB_*, GEMINI_API_KEY) come from
// Vercel → Project → Settings → Environment Variables.
import { createApp } from "../server/app.js";

export default createApp();
