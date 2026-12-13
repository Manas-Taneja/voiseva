// Full-conversation simulator: an LLM plays an Indian user booking an OPD appointment,
// talking to the real VoiSeva page (index.html and its scripts) running in jsdom.
// Usage: node tools/sim/sim.mjs --personas 40 --concurrency 12 --out runs.jsonl [--model openai/gpt-oss-120b]
// Reads GROQ_API_KEY (and optional GROQ_BASE_URL) from env or ../../.env.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = { ...process.env };
const envFile = path.join(root, ".env");
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const KEY = env.GROQ_API_KEY;
const BASE = (env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");
const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const MODEL = arg("model", "openai/gpt-oss-120b");
const N = Number(arg("personas", 20));
const CONC = Number(arg("concurrency", 10));
const OUT = arg("out", "sim-runs.jsonl");
const MAX_TURNS = 40;

const page = fs.readFileSync(path.join(root, "index.html"), "utf8");
const html = page.replace(/<script[^>]*src=[^>]*><\/script>/g, "");
// The page's own scripts (interpreter, locales, forms, app), in the order index.html lists them.
const sources = [...page.matchAll(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g)].map(m => fs.readFileSync(path.join(root, m[1]), "utf8"));

async function llm(messages, { json = false, temperature = 0.9 } = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: MODEL, messages, temperature, ...(json ? { response_format: { type: "json_object" } } : {}) }),
      });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const text = data.choices[0].message.content;
      return json ? JSON.parse(text) : text;
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
}

const HOSPITALS = ["AIIMS New Delhi", "Safdarjung", "AIIMS Patna", "IGIMS Patna", "KGMU Lucknow", "SGPGI Lucknow"];
const DEPTS = ["General Medicine", "Orthopaedics", "Cardiology", "ENT", "Eye", "Skin", "Paediatrics", "Gynaecology"];

async function makePersonas(n) {
  const out = [];
  while (out.length < n) {
    const batch = Math.min(20, n - out.length);
    const data = await llm([{ role: "user", content:
      `Create ${batch} varied Indian users who will book a government hospital OPD appointment by talking to a Hindi voice assistant. ` +
      `Mix: elderly patients booking for themselves, sons/daughters booking for parents, mothers booking for children, hurried people, ` +
      `people from Bihar, UP, Delhi, Rajasthan, MP, Haryana; some speak pure Hindi, some Hinglish, some Bhojpuri-tinged Hindi; ` +
      `some mumble, add filler, repeat themselves, say numbers in chunks, say a wrong value then correct it, or answer a different question first. ` +
      `Return JSON {"personas":[{"who":"one line description and speaking style","patient_name":"name in Devanagari","age":number,"gender":"Male|Female",` +
      `"mobile":"10 digits starting 6-9","aadhaar_last4":"4 digits","hospital":one of ${JSON.stringify(HOSPITALS)},` +
      `"department":one of ${JSON.stringify(DEPTS)},"date":one of ["3 December","5 December","8 December"],"slot":"Morning|Afternoon"}]}` }],
      { json: true, temperature: 1.0 });
    out.push(...(data.personas || []).filter(p => HOSPITALS.includes(p.hospital) && DEPTS.includes(p.department)));
  }
  return out.slice(0, n);
}

function boot() {
  const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true, url: "http://localhost/" });
  const w = dom.window;
  const spoken = [];
  w.Element.prototype.scrollIntoView = () => {};
  // Route the page's fetch() to a running VoiSeva server (for /api/status and /api/interpret).
  const server = process.env.VOISEVA_SERVER;
  w.AbortController = AbortController;
  w.fetch = server ? (u, o) => fetch(new URL(u, server), o) : () => Promise.reject(new Error("no server"));
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  w.speechSynthesis = { speak(u) { spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }, cancel() {}, getVoices: () => [] };
  w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  w.HTMLMediaElement && (w.HTMLMediaElement.prototype.play = () => Promise.resolve());
  // Classic <script> tags share one global lexical scope; evaluate them as one script to match.
  w.eval(sources.join("\n;\n"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  return { w, spoken };
}

const USER_RULES =
  "You are role-playing a real Indian person talking to a Hindi voice assistant on a phone to book a government hospital OPD appointment. " +
  "Reply with ONLY the text that Google Chrome's speech recognition (hi-IN) would produce from what you say next: mostly Devanagari, " +
  "English words often in Devanagari (मेल, मॉर्निंग, अपॉइंटमेंट), numbers as digits or words, no quotes, no stage directions, no translation. " +
  "Stay in character and in your speaking style. Answer the assistant's latest question. If the assistant reads back a wrong value, say so. " +
  "The OTP that arrived on your phone is 123456. When asked to confirm booking, agree only if everything read back is right.";

async function runPersona(p, idx) {
  const { w, spoken } = boot();
  let heard = 0;
  await new Promise(r => setTimeout(r, process.env.VOISEVA_SERVER ? 400 : 0));
  const prompt = () => w.document.getElementById("prompt").textContent.trim();
  const body = () => w.document.body.textContent.replace(/\s+/g, " ");
  const history = [];
  let reviewText = "";
  let lastValues = {};
  const turns = [];
  let first = `Tumhe ${p.patient_name} (${p.age}, ${p.gender}) ke liye ${p.hospital} mein ${p.department} ka appointment chahiye, ${p.date} ${p.slot === "Morning" ? "subah" : "dopahar"}. Mobile ${p.mobile}, Aadhaar last 4 ${p.aadhaar_last4}.`;
  const sys = `${USER_RULES}\nYour character: ${p.who}\nFacts you know: ${first}`;
  for (let t = 0; t < MAX_TURNS; t++) {
    const fresh = spoken.slice(heard).join(" ").trim(); heard = spoken.length;
    const said = fresh || prompt();
    if (/Book kar doon|बुक कर दूँ|Shall I book/i.test(said)) reviewText = body();
    const st = w.voiseva.state?.(); if (st && Object.keys(st.values).length) lastValues = st.values;
    if (/OPD-2026-\d+/.test(body())) break;
    history.push({ role: "user", content: `ASSISTANT SAYS: ${said}` });
    let reply;
    try { reply = (await llm([{ role: "system", content: sys }, ...history.slice(-12)], { temperature: 0.9 })).trim().replace(/^["“]|["”]$/g, ""); }
    catch (e) { turns.push({ said, error: String(e).slice(0, 120) }); break; }
    history.push({ role: "assistant", content: reply });
    turns.push({ said, user: reply });
    try { await w.voiseva.say(reply); } catch (e) { turns.push({ crash: String(e).slice(0, 200) }); break; }
    await new Promise(r => setTimeout(r, 5));
  }
  const booked = body().match(/OPD-2026-\d+/)?.[0] || null;
  const confirm = booked ? body() : "";
  const v = lastValues;
  const clean = x => String(x ?? "").replace(/\s+/g, " ").trim();
  const checks = booked ? {
    hospital: v.hospital === p.hospital,
    department: v.department === p.department,
    date: v.date === p.date,
    slot: v.slot === p.slot,
    name: clean(v.name).includes(clean(p.patient_name)) || clean(p.patient_name).includes(clean(v.name)) && clean(v.name).length > 2,
    age: String(v.age) === String(p.age),
    gender: v.gender === p.gender,
    mobile: v.mobile === p.mobile,
    aadhaar: v.aadhaar === p.aadhaar_last4,
  } : {};
  const correct = booked && Object.values(checks).every(Boolean);
  const noiseCount = turns.filter(x => /saaf nahi|phir se boliye|Ye nahi mila/i.test(x.said || "")).length;
  w.close();
  return { idx, persona: p, booked: Boolean(booked), correct, checks, values: v, turns: turns.length, noiseCount, transcript: turns };
}

async function main() {
  if (!KEY) { console.error("No GROQ_API_KEY"); process.exit(1); }
  const reuse = arg("reuse", "");   // reuse the personas from an earlier runs file, for a like-for-like comparison
  const personas = reuse ? fs.readFileSync(reuse, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l).persona).filter(Boolean).slice(0, N)
                         : await makePersonas(N);
  console.log(`personas: ${personas.length}`);
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: CONC }, async () => {
    while (next < personas.length) {
      const i = next++;
      const r = await runPersona(personas[i], i).catch(e => ({ idx: i, persona: personas[i], error: String(e) }));
      results.push(r);
      fs.appendFileSync(OUT, JSON.stringify(r) + "\n");
      console.log(`#${i} ${r.correct ? "CORRECT" : r.booked ? "BOOKED-WRONG" : "NOT-BOOKED"} turns=${r.turns} retries=${r.noiseCount} ${r.persona?.hospital}/${r.persona?.department}`);
    }
  }));
  const n = results.length, ok = results.filter(r => r.correct).length, wrong = results.filter(r => r.booked && !r.correct).length;
  const avgTurns = (results.reduce((a, r) => a + (r.turns || 0), 0) / n).toFixed(1);
  console.log(`\nSUMMARY: ${ok}/${n} booked correctly (${(100 * ok / n).toFixed(1)}%), ${wrong} booked with a wrong field, ${n - ok - wrong} never booked; avg ${avgTurns} user turns`);
}
main();
