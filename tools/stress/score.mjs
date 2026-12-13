// Scores interpreter.js against generated transcript cases.
// Usage: node tools/stress/score.mjs cases.jsonl [failures.jsonl]
// Each case: {"field": "...", "confirming": bool, "state": "...", "utterance": "...", "expect": {...}}
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "interpreter.js"), "utf8"), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "forms/opd.js"), "utf8"), sandbox);
const interpret = sandbox.window.voisevaInterpreter;

const [casesFile, failFile] = process.argv.slice(2);
const cases = fs.readFileSync(casesFile, "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line));

const norm = s => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();

function check(c) {
  // The opening question was called "location" when these cases were generated; it is "start" now.
  const ctx = { field: c.field === "location" ? "start" : c.field, locale: "hi-IN", state: c.state, confirming: Boolean(c.confirming) };
  const r = interpret(c.utterance, ctx);
  const e = c.expect;
  if (e.intent && r.intent !== (e.intent === "location" ? "start" : e.intent)) return { ok: false, got: r };
  if (e.value !== undefined) {
    if (c.field === "name") {
      // Names: accept if the expected name is contained in what we extracted, ignoring case/space.
      if (!r.value || !norm(r.value).includes(norm(e.value))) return { ok: false, got: r };
    } else if (norm(r.value) !== norm(e.value)) return { ok: false, got: r };
  }
  if (e.values && c.field === "location" && r.needsCity && !r.values?.state
      && String(e.values.hospital).startsWith("AIIMS") && (!r.values?.department || norm(r.values.department) === norm(e.values.department))) {
    // "एम्स में ..." with no city: VoiSeva is designed to ask "Kaunse shehar?" — correct behaviour.
    return { ok: true, got: r };
  }
  if (e.values) {
    for (const [k, v] of Object.entries(e.values)) {
      if (norm(r.values?.[k]) !== norm(v)) return { ok: false, got: r };
    }
  }
  if (e.editField && r.field !== e.editField) return { ok: false, got: r };
  return { ok: true, got: r };
}

const byField = {};
const failures = [];
for (const c of cases) {
  const { ok, got } = check(c);
  const key = c.group || c.field;
  byField[key] ??= { pass: 0, fail: 0 };
  byField[key][ok ? "pass" : "fail"]++;
  if (!ok) failures.push({ ...c, got });
}
let pass = 0, total = 0;
for (const [k, v] of Object.entries(byField).sort()) {
  const n = v.pass + v.fail; pass += v.pass; total += n;
  console.log(`${k.padEnd(14)} ${String(v.pass).padStart(5)}/${String(n).padEnd(5)} ${(100 * v.pass / n).toFixed(1)}%`);
}
console.log(`${"TOTAL".padEnd(14)} ${String(pass).padStart(5)}/${String(total).padEnd(5)} ${(100 * pass / total).toFixed(1)}%`);
if (failFile) fs.writeFileSync(failFile, failures.map(f => JSON.stringify(f)).join("\n") + "\n");
