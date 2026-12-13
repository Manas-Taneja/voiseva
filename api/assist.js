// Vercel function: POST /api/assist (one voice step for the VoiSeva Chrome extension; digits arrive masked)
import { KEY, assist } from "../core.mjs";
export async function POST(request) {
  if (!KEY) return Response.json({ error: "key not set" }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 12000) return Response.json({ error: "too large" }, { status: 413 });
  try { return Response.json(await assist(JSON.parse(raw)), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { return Response.json({ error: String(e.message || e).slice(0, 120) }, { status: 502 }); }
}
