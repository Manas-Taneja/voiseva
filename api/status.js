// Vercel function: GET /api/status
import { status } from "../core.mjs";
export function GET() {
  return Response.json(status(), { headers: { "Cache-Control": "no-store" } });
}
