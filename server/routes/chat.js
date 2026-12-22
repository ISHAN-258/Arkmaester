import { Router } from "express";
import { GoogleGenAI } from "@google/genai";

const router = Router();

// Change the model in .env / Vercel with GEMINI_MODEL if Google retires this one.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

// Limits so nobody can run up the API bill through this open endpoint
const MAX_MESSAGES = 30;
const MAX_CHARS_PER_MESSAGE = 4000;
const MAX_SYSTEM_CHARS = 8000;

/** POST /api/chat — body: { messages: [{role,content}], systemInstruction? } */
router.post("/", async (req, res, next) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: "GEMINI_API_KEY missing. Add it to .env (local) or Vercel Environment Variables.",
      });
    }

    const { messages = [], systemInstruction } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Request body must include non-empty 'messages' array" });
    }

    // Gemini expects the conversation to start with a user turn
    const recent = messages.slice(-MAX_MESSAGES);
    const firstUser = recent.findIndex((m) => m.role === "user");
    if (firstUser === -1) {
      return res.status(400).json({ error: "No user message found" });
    }

    const contents = recent.slice(firstUser).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content ?? "").slice(0, MAX_CHARS_PER_MESSAGE) }],
    }));

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: String(
          systemInstruction || "You are Arkmaester AI, an intelligent study assistant."
        ).slice(0, MAX_SYSTEM_CHARS),
      },
    });

    res.json({ role: "assistant", content: response.text || "" });
  } catch (err) {
    next(err);
  }
});

export default router;
