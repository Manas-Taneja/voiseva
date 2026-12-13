// VoiSeva server: serves the static app and an optional language-model endpoint.
// Runs without any key: /api/interpret then answers 503 "key not set"
// and the browser keeps using its offline interpreter.
//
// Env (all optional):
//   GROQ_API_KEY                   language model on Groq (GROQ_MODEL, default openai/gpt-oss-120b)
//   DEEPGRAM_API_KEY               speech-to-text by Deepgram (nova-3, Hindi model)
//   STT_PROVIDER=sarvam + SARVAM_API_KEY   use Sarvam (saaras:v4, codemix) instead
//   (no speech key: the browser uses Chrome's built-in speech recognition)
//   PORT                           default 8080

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KEY, MODEL, STT, interpret, assist, transcribe, status } from "./core.mjs";
import { nearbyHospitals } from "./nearby.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const STATIC = new Set(["/voiseva.png", "/voiseva-icon.png", "/decision.js", "/index.html", "/app.js", "/interpreter.js", "/locales.js", "/styles.css", "/privacy.html"]);
const TYPES = { ".png": "image/png", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

function send(res, code, body, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/status") return send(res, 200, status());
  if (url.pathname === "/api/nearby" && req.method === "POST") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 48000) return send(res, 413, { error: "too large" }); }
    let body;
    try { body = JSON.parse(raw); }
    catch { return send(res, 400, { error: "invalid JSON" }); }
    try { return send(res, 200, await nearbyHospitals(body)); }
    catch { return send(res, 502, { status: "map_unavailable" }); }
  }
  if (url.pathname === "/api/stt" && req.method === "POST") {
    if (!STT) return send(res, 503, { error: "speech key not set" });
    const parts = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 8e6) return send(res, 413, { error: "too large" }); parts.push(chunk); }
    const type = String(req.headers["content-type"] || "audio/webm").split(";")[0];
    try { return send(res, 200, { transcript: await transcribe(Buffer.concat(parts), type, url.searchParams.get("lang"), url.searchParams) }); }
    catch (e) { console.error(String(e.message || e)); return send(res, 502, { error: String(e.message || e).slice(0, 160) }); }
  }
  if (url.pathname === "/api/assist" && req.method === "OPTIONS") return send(res, 204, "");
  if (url.pathname === "/api/assist" && req.method === "POST") {
    if (!KEY) return send(res, 503, { error: "key not set" });
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 12000) return send(res, 413, { error: "too large" }); }
    try { return send(res, 200, await assist(JSON.parse(raw))); }
    catch (e) { return send(res, 502, { error: String(e.message || e).slice(0, 120) }); }
  }
  if (url.pathname === "/api/interpret" && req.method === "POST") {
    if (!KEY) return send(res, 503, { error: "key not set" });
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 4000) return send(res, 413, { error: "too large" }); }
    try { return send(res, 200, await interpret(JSON.parse(raw))); }
    catch (e) { return send(res, 502, { error: String(e.message || e).slice(0, 120) }); }
  }
  const file = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!STATIC.has(file) && !/^\/forms\/[a-z0-9-]+\.js$/.test(file)) return send(res, 404, "Not found", "text/plain");
  fs.readFile(path.join(root, file), (err, buf) => err ? send(res, 404, "Not found", "text/plain") : send(res, 200, buf, TYPES[path.extname(file)]));
}).listen(PORT, () => console.log(`VoiSeva on http://localhost:${PORT} (language model: ${KEY ? MODEL : "key not set, offline interpreter only"}; speech: ${STT || "Chrome"})`));
