// Replay test: feeds the user replies of earlier simulator runs into the real page (jsdom, offline
// interpreter, no keys) and records every prompt and the form values after each turn.
// Record a baseline, change the code, then compare: any difference is printed.
// Usage: node tools/replay/replay.mjs record runs1.jsonl [runs2.jsonl ...] > golden.json
//        node tools/replay/replay.mjs check golden.json runs1.jsonl [...]
// Needs tools/sim/node_modules (cd tools/sim && npm install).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { JSDOM } = await import(path.join(root, "tools/sim/node_modules/jsdom/lib/api.js"));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
// Load the page's own scripts, in the order index.html lists them.
const scripts = [...html.matchAll(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g)].map(m => m[1]);
const source = scripts.map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n;\n");
const bare = html.replace(/<script[^>]*src=[^>]*><\/script>/g, "");

export function boot(url = "http://localhost/", fetchImpl = () => Promise.reject(new Error("offline"))) {
  const dom = new JSDOM(bare, { runScripts: "outside-only", pretendToBeVisual: true, url });
  const w = dom.window, spoken = [];
  w.Element.prototype.scrollIntoView = () => {};
  w.AbortController = AbortController;
  w.fetch = fetchImpl;
  w.ResizeObserver = w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.speechSynthesis = { speak(u) { spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); }, cancel() {}, getVoices: () => [] };
  w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  w.eval(source);
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  return { w, spoken, close: () => w.close() };
}

const tick = () => new Promise(r => setTimeout(r, 0));

// --model: the page runs as if a language-model key were set, and a stand-in "model" answers each
// /api/interpret call from the page's own offline interpreter. Deterministic, no API calls; it
// exercises the model code path (request, fromModel, routing) rather than a real model's skill.
const MODEL = process.argv.includes("--model");
function fakeModel(w, body) {
  const r = w.voisevaInterpreter(body.transcript, { field: body.field, state: body.known?.state, confirming: body.confirming, locale: "hi-IN" });
  const out = { intent: r.intent, value: null, field: null, location: null, opening: null, also: null };
  if (["location", "start"].includes(r.intent)) { out.intent = "value"; out.location = out.opening = r.values; }
  else if (r.intent === "value") out.value = r.value;
  else if (r.intent === "edit") out.field = r.field;
  else if (r.intent === "repeat") { out.intent = "unknown"; out.value = "repeat"; }
  else if (!["yes", "no", "slow"].includes(r.intent)) out.intent = "unknown";
  return out;
}
const json = x => Promise.resolve({ ok: true, status: 200, json: async () => x });

async function replay(replies) {
  let page;
  const { w, spoken, close } = page = boot("http://localhost/", MODEL ? (url, opts) => String(url).endsWith("/api/status")
    ? json({ llm: true, stt: null }) : json(fakeModel(page.w, JSON.parse(opts.body))) : undefined);
  await tick();
  const trace = [];
  for (const reply of replies) {
    const before = spoken.length;
    await w.voiseva.say(reply);
    await tick();
    const st = w.voiseva.state();
    trace.push({ reply, speech: spoken.slice(before).join(" ").replace(/(?:\b[A-Z0-9] ){6,}[A-Z0-9]\b/g, "<id>"), prompt: w.document.getElementById("prompt").textContent.trim().replace(/[A-Z]+-\d{4}-\d+/g, "<id>"), field: st.field, values: st.values });
    if (st.field === "booked") break;
  }
  close();
  return trace;
}

function loadRuns(files) {
  return files.flatMap(f => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)))
    .map(r => (r.transcript || []).map(t => t.user).filter(Boolean)).filter(x => x.length);
}

const [mode, ...rest] = process.argv.slice(2).filter(a => a !== "--model");
if (mode === "record") {
  const out = [];
  for (const replies of loadRuns(rest)) out.push(await replay(replies));
  process.stdout.write(JSON.stringify(out) + "\n");
} else if (mode === "check") {
  // Recordings made before the opening question was renamed ("location" -> "start") still compare.
  const renamed = { location: "start", confirmLocation: "confirmStart" };
  const golden = JSON.parse(fs.readFileSync(rest[0], "utf8")).map(trace => trace.map(t => ({ ...t, field: renamed[t.field] || t.field })));
  const runs = loadRuns(rest.slice(1));
  let same = 0, diff = 0, booked = 0;
  for (const [i, replies] of runs.entries()) {
    const got = await replay(replies);
    if (got.at(-1)?.field === "booked") booked++;
    const want = golden[i];
    const at = want.findIndex((t, j) => JSON.stringify(t) !== JSON.stringify(got[j]));
    if (at < 0 && want.length === got.length) { same++; continue; }
    diff++;
    const j = at < 0 ? Math.min(want.length, got.length) : at;
    console.log(`run ${i} differs at turn ${j}: reply ${JSON.stringify(replies[j])}`);
    console.log(`  was: ${JSON.stringify(want[j])}`);
    console.log(`  now: ${JSON.stringify(got[j])}`);
  }
  console.log(`${same}/${runs.length} conversations identical, ${diff} differ; ${booked} reach a booking`);
  process.exit(diff ? 1 : 0);
}
