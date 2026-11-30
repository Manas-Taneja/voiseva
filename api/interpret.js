// Vercel function: POST /api/interpret (the language-model call; digits arrive already masked by the browser)
import { KEY, interpret } from "../core.mjs";
export async function POST(request) {
  if (!KEY) return Response.json({ error: "key not set" }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 4000) return Response.json({ error: "too large" }, { status: 413 });
  try { return Response.json(await interpret(JSON.parse(raw)), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { return Response.json({ error: String(e.message || e).slice(0, 120) }, { status: 502 }); }
}
