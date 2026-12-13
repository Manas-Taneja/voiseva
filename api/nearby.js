import { nearbyHospitals } from "../nearby.mjs";

export async function POST(request) {
  const raw = await request.text();
  if (raw.length > 48000) return Response.json({ error: "too large" }, { status: 413 });
  let body;
  try { body = JSON.parse(raw); }
  catch { return Response.json({ error: "invalid JSON" }, { status: 400 }); }
  try {
    return Response.json(await nearbyHospitals(body), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "map_unavailable" }, { status: 502 });
  }
}
