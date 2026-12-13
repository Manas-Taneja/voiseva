import { campusFeatures } from "../nearby.mjs";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  try {
    const features = await campusFeatures(params.get("name"), params.get("state"));
    return Response.json({ features }, { headers: { "Cache-Control": "public, max-age=600" } });
  } catch {
    return Response.json({ features: [] }, { status: 502 });
  }
}
