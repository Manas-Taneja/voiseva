// Vercel function for the Android app's planner: /v1/session, /v1/plan and /planner/health are rewritten here (vercel.json).
// Same handler as planner/server.mjs; uses the site's GROQ_API_KEY.
import { createPlannerHandler } from "../planner/server.mjs";

const handler = createPlannerHandler({
  apiKey: process.env.GROQ_API_KEY, backupApiKey: process.env.GROQ_API_KEY_BACKUP,
  model: process.env.VOISEVA_MODEL, intentModel: process.env.VOISEVA_INTENT_MODEL,
  dailyLimit: Number(process.env.VOISEVA_DAILY_LIMIT || 500), reasoning: process.env.VOISEVA_REASONING || "low",
});

export default handler;
