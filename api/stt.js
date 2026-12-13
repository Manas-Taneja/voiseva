// Vercel function: POST /api/stt (speech-to-text; the browser posts one recorded reply)
import { STT, transcribe } from "../core.mjs";
export async function POST(request) {
  if (!STT) return Response.json({ error: "speech key not set" }, { status: 503 });
  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.length > 4e6) return Response.json({ error: "too large" }, { status: 413 });
  const type = (request.headers.get("content-type") || "audio/webm").split(";")[0];
  const params = new URL(request.url).searchParams;
  try { return Response.json({ transcript: await transcribe(audio, type, params.get("lang"), params) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { return Response.json({ error: String(e.message || e).slice(0, 160) }, { status: 502 }); }
}
