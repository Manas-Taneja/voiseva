// VoiSeva server: serves the static app and an optional language-model endpoint.
// No dependencies. Runs without any key: /api/interpret then answers 503 "key not set"
// and the browser keeps using its offline interpreter.
//
// Env (all optional):
//   LLM_API_KEY (or XAI_API_KEY)   key for an OpenAI-compatible chat completions API
//   LLM_BASE_URL                   default https://api.x.ai/v1
//   LLM_MODEL                      default grok-4.7
//   LLM_REASONING_EFFORT           default low (set empty if the model does not support it)
//   DEEPGRAM_API_KEY               speech-to-text by Deepgram (nova-3, Hindi model)
//   STT_PROVIDER=sarvam + SARVAM_API_KEY   use Sarvam (saaras:v4, codemix) instead
//   (no speech key: the browser uses Chrome's built-in speech recognition)
//   PORT                           default 8080
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const KEY = process.env.LLM_API_KEY || process.env.XAI_API_KEY || "";
const BASE = (process.env.LLM_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, "");
const MODEL = process.env.LLM_MODEL || "grok-4.7";
const SARVAM = process.env.SARVAM_API_KEY || "";
const DEEPGRAM = process.env.DEEPGRAM_API_KEY || "";
// Deepgram is the speech provider; Sarvam only when asked for explicitly. No key: Chrome in the browser.
const STT = process.env.STT_PROVIDER === "sarvam" && SARVAM ? "sarvam" : DEEPGRAM ? "deepgram" : null;
const PORT = Number(process.env.PORT || 8080);
const EFFORT = process.env.LLM_REASONING_EFFORT ?? "low";   // keeps replies fast; set empty for models without it
const STATIC = new Set(["/index.html", "/app.js", "/interpreter.js", "/locales.js", "/styles.css"]);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

const HOSPITALS = ["AIIMS New Delhi (Delhi)", "Safdarjung (Delhi)", "AIIMS Patna (Bihar)", "IGIMS Patna (Bihar)", "KGMU Lucknow (Uttar Pradesh)", "SGPGI Lucknow (Uttar Pradesh)"];
const DEPTS = ["General Medicine", "Orthopaedics", "Cardiology", "ENT", "Eye", "Skin", "Paediatrics", "Gynaecology"];
const FIELDS = ["location", "state", "hospital", "department", "confirmLocation", "name", "age", "gender", "date", "slot", "review", "chooseEdit"];

const SYSTEM = `You are the understanding layer of VoiSeva, a Hindi voice assistant that books a government hospital OPD appointment.
You get: the field the assistant just asked about, whether it was asking the user to confirm a read-back value, and the user's reply exactly as Chrome speech recognition wrote it (often Devanagari, Hinglish, English words in Devanagari, filler words, Bhojpuri, self-corrections like "5 नहीं 3").
Decide what the user meant. Use only these values:
- hospitals: ${HOSPITALS.join("; ")}
- departments: ${DEPTS.join(", ")} (map lay terms: bones/joints -> Orthopaedics, heart/chest pain -> Cardiology, ear/nose/throat -> ENT, eyes -> Eye, skin/rash -> Skin, children -> Paediatrics, pregnancy/women's problems -> Gynaecology, fever/general illness -> General Medicine)
- dates: "3 December", "5 December", "8 December" (offered in that order; "first/second/last/middle one" refer to that order)
- slots: "Morning", "Afternoon"; genders: "Male", "Female", "Other"
- states: "Delhi", "Bihar", "Uttar Pradesh"
Rules: when the user corrects themselves, the LAST value wins. If asked to confirm, decide yes or no (a correction with a new value is "no"). Names: return only the person's name, without words like naam/hai/ji/papa, in exactly the script and spelling the user used (do not transliterate). Age: a number 0-120 as a string.
Field "review": the assistant read the whole booking and asked "shall I book?". Agreement, "book it", or "everything is right / nothing to change" is intent "yes"; wanting to change something is "no" (or "edit" if they name the field).
Field "confirmLocation": the assistant read back the hospital and department and asked if it is right: decide yes or no; a different hospital or department is "no".
Field "chooseEdit": the assistant asked which answer to change. "Nothing to change / all correct" is intent "no".
In either, use intent "unknown" with value "repeat" if they ask to hear the details again.
Fields "mobile", "aadhaar", "otp" come only with confirming true and the number hidden as [number]: decide only yes or no; people often add stories or impatience ("हाँ सही है, जल्दी करो, टाइम नहीं है") which does not change a yes.
If the user is asking to change an earlier answer, intent "edit" with "field" one of name, age, gender, department, hospital, date, slot.
If the reply contains extra details for other fields, put them in "also".
Return only JSON: {"intent":"value|yes|no|edit|slow|unknown","value":string|null,"field":string|null,"location":{"state":string|null,"hospital":string|null,"department":string|null}|null,"also":{"name":string|null,"age":string|null,"gender":string|null,"department":string|null,"hospital":string|null,"date":string|null,"slot":string|null}|null}
Use "location" only when the field is "location". Use null for anything not said. Never invent a value the user did not say.
Output by field, so you never need to deliberate about the format:
- "location": intent "value"; fill "location" with whatever was said (any part may be null). A symptom alone gives the department.
- confirming true: intent "yes" or "no" (or "edit"); value null.
- any other field: intent "value" with the value, or "unknown" if the reply has no answer for this field.
Examples:
{"field":"location","reply":"मेरे पापा की हड्डी टूट गई है"} -> {"intent":"value","value":null,"field":null,"location":{"state":null,"hospital":null,"department":"Orthopaedics"},"also":{"gender":null,"name":null,"age":null,"department":null,"hospital":null,"date":null,"slot":null}}
{"field":"age","confirming":true,"reply":"बुखार नहीं उतर रहा हाँ उम्र सही है"} -> {"intent":"yes","value":null,"field":null,"location":null,"also":null}
{"field":"name","reply":"जी मेरा नाम सुनीता देवी है"} -> {"intent":"value","value":"सुनीता देवी","field":null,"location":null,"also":null}
Pick the most likely reading and answer at once.`;

const clean = s => String(s ?? "").replace(/\d(?:[\s,-]*\d){3,}/g, "[number]").slice(0, 600);

async function interpret({ field, confirming, transcript }) {
  if (!FIELDS.includes(field) && !(confirming && ["mobile", "aadhaar", "otp"].includes(field))) return { intent: "unknown" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 11000);
  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST", signal: ctrl.signal,
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, temperature: 0, response_format: { type: "json_object" }, ...(EFFORT ? { reasoning_effort: EFFORT } : {}),
        messages: [{ role: "system", content: SYSTEM },
          { role: "user", content: JSON.stringify({ field, confirming: Boolean(confirming), reply: clean(transcript) }) }],
      }),
    });
    if (!res.ok) throw new Error(`model ${res.status}`);
    const data = await res.json();
    if (process.env.LOG_TIMING) console.log(`${field} ${Date.now() - t0}ms reasoning=${data.usage?.completion_tokens_details?.reasoning_tokens}`);
    return JSON.parse(data.choices[0].message.content);
  } finally { clearTimeout(timer); }
}

// Speech-to-text: the browser posts the recorded clip; we forward it to the provider and return the transcript.
async function transcribe(audio, type, lang) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    if (STT === "sarvam") {
      const form = new FormData();
      form.append("file", new Blob([audio], { type }), type.includes("ogg") ? "audio.ogg" : type.includes("mp4") ? "audio.mp4" : "audio.webm");
      form.append("model", process.env.SARVAM_STT_MODEL || "saaras:v4");
      form.append("mode", "codemix");          // Hinglish as spoken: "मेरा phone number है 9840950950"
      form.append("language_code", lang || "hi-IN");
      const res = await fetch("https://api.sarvam.ai/speech-to-text", { method: "POST", signal: ctrl.signal, headers: { "api-subscription-key": SARVAM }, body: form });
      if (!res.ok) throw new Error(`sarvam ${res.status} ${(await res.text()).slice(0, 160)}`);
      return (await res.json()).transcript || "";
    }
    // Hindi model for hi-IN (better on place names than "multi"), English (India) for en-IN, code-switching model otherwise.
    const dgLang = (lang || "hi-IN").startsWith("hi") ? "hi" : (lang || "").startsWith("en") ? "en-IN" : "multi";
    const res = await fetch(`https://api.deepgram.com/v1/listen?model=${process.env.DEEPGRAM_MODEL || "nova-3"}&language=${dgLang}&smart_format=true&numerals=true`,
      { method: "POST", signal: ctrl.signal, headers: { Authorization: `Token ${DEEPGRAM}`, "Content-Type": type }, body: audio });
    if (!res.ok) throw new Error(`deepgram ${res.status} ${(await res.text()).slice(0, 160)}`);
    return (await res.json()).results?.channels?.[0]?.alternatives?.[0]?.transcript || "";
  } finally { clearTimeout(timer); }
}

function send(res, code, body, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/status") return send(res, 200, { llm: Boolean(KEY), model: KEY ? MODEL : null, stt: STT });
  if (url.pathname === "/api/stt" && req.method === "POST") {
    if (!STT) return send(res, 503, { error: "speech key not set" });
    const parts = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 8e6) return send(res, 413, { error: "too large" }); parts.push(chunk); }
    const type = String(req.headers["content-type"] || "audio/webm").split(";")[0];
    try { return send(res, 200, { transcript: await transcribe(Buffer.concat(parts), type, url.searchParams.get("lang")) }); }
    catch (e) { console.error(String(e.message || e)); return send(res, 502, { error: String(e.message || e).slice(0, 160) }); }
  }
  if (url.pathname === "/api/interpret" && req.method === "POST") {
    if (!KEY) return send(res, 503, { error: "key not set" });
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 4000) return send(res, 413, { error: "too large" }); }
    try { return send(res, 200, await interpret(JSON.parse(raw))); }
    catch (e) { return send(res, 502, { error: String(e.message || e).slice(0, 120) }); }
  }
  const file = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!STATIC.has(file)) return send(res, 404, "Not found", "text/plain");
  fs.readFile(path.join(root, file), (err, buf) => err ? send(res, 404, "Not found", "text/plain") : send(res, 200, buf, TYPES[path.extname(file)]));
}).listen(PORT, () => console.log(`VoiSeva on http://localhost:${PORT} (language model: ${KEY ? MODEL : "key not set, offline interpreter only"}; speech: ${STT || "Chrome"})`));
