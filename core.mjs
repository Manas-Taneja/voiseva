// VoiSeva core: the language-model and speech-to-text calls, shared by the Node server (server.mjs)
// and the Vercel functions (api/*.mjs). No dependencies. Env vars are listed in server.mjs.
// Language models, tried in order: Groq first (fastest, ~0.7 s), then the other model (xAI Grok by default)
// when Groq fails, times out or its key has expired. Any OpenAI-compatible chat completions API works.
const EFFORT_ENV = process.env.LLM_REASONING_EFFORT ?? "low";
const PROVIDERS = [
  { name: "groq", key: process.env.GROQ_API_KEY || "", base: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b", effort: process.env.GROQ_REASONING_EFFORT ?? "low", timeout: 6000 },
  { name: "primary", key: process.env.LLM_API_KEY || process.env.XAI_API_KEY || "", base: process.env.LLM_BASE_URL || "https://api.x.ai/v1",
    model: process.env.LLM_MODEL || "grok-4.7", effort: EFFORT_ENV, timeout: 8000 },
].filter(p => p.key).map(p => ({ ...p, base: p.base.replace(/\/$/, "") }));
export const KEY = PROVIDERS.length ? "set" : "";
export const MODEL = PROVIDERS.map(p => p.model).join(" → ");
const SARVAM = process.env.SARVAM_API_KEY || "";
const DEEPGRAM = process.env.DEEPGRAM_API_KEY || "";
// Deepgram is the speech provider; Sarvam only when asked for explicitly. No key: Chrome in the browser.
export const STT = process.env.STT_PROVIDER === "sarvam" && SARVAM ? "sarvam" : DEEPGRAM ? "deepgram" : null;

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
"known" holds answers already given; use it (field "hospital" with known state Delhi and reply "एम्स" means "AIIMS New Delhi"; with Bihar, "AIIMS Patna").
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

export async function interpret({ field, confirming, transcript, known }) {
  if (!FIELDS.includes(field) && !(confirming && ["mobile", "aadhaar", "otp"].includes(field))) return { intent: "unknown" };
  const user = JSON.stringify({ field, confirming: Boolean(confirming), known: known || {}, reply: clean(transcript) });
  let lastError;
  for (const p of PROVIDERS) {
    try { return await ask(p, field, user); }
    catch (e) { lastError = e; if (process.env.LOG_TIMING) console.log(`${p.name} failed: ${String(e.message || e).slice(0, 80)}`); }
  }
  throw lastError || new Error("no language model");
}

async function ask(p, field, user) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), p.timeout);
  const t0 = Date.now();
  try {
    const res = await fetch(`${p.base}/chat/completions`, {
      method: "POST", signal: ctrl.signal,
      headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: p.model, temperature: 0, response_format: { type: "json_object" }, ...(p.effort ? { reasoning_effort: p.effort } : {}),
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }],
      }),
    });
    if (!res.ok) throw new Error(`${p.name} ${res.status} ${(await res.text()).slice(0, 120)}`);
    const data = await res.json();
    if (process.env.LOG_TIMING) console.log(`${field} ${p.name} ${Date.now() - t0}ms reasoning=${data.usage?.completion_tokens_details?.reasoning_tokens ?? "-"}`);
    return JSON.parse(data.choices[0].message.content);
  } finally { clearTimeout(timer); }
}

// Speech-to-text: the browser posts the recorded clip; we forward it to the provider and return the transcript.
// Deepgram sometimes stalls on a request: give each try 6 s and retry once, instead of one 15 s wait.
export async function transcribe(audio, type, lang) {
  try { return await transcribeOnce(audio, type, lang); }
  catch { return await transcribeOnce(audio, type, lang); }
}

async function transcribeOnce(audio, type, lang) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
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

export const status = () => ({ llm: Boolean(KEY), model: KEY ? MODEL : null, stt: STT });
