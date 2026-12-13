import test from "node:test";
import assert from "node:assert/strict";
import "./decision.js";

const { plan, intent, resolve, session } = globalThis.VoiSevaDecision;

function candidate(id, date, distance, region = "north") {
  return { id, label: id, source: "demo list", attributes: { date, distance, region } };
}
const adapter = rows => ({ capabilities: ["date", "distance", "region"], discover: () => rows });

test("ordinals refer only to the active list, including speech formatting artifacts", () => {
  const list = ["A", "B", "C"];
  for (const text of ["The 1st 1.", "the first one", "वन", "१", "option 1"]) assert.equal(resolve(text, list), "A", text);
  for (const text of ["2nd 1,", "दूसरी", "number two"]) assert.equal(resolve(text, list), "B", text);
  assert.equal(resolve("तीसरा", list), "C");
  assert.equal(resolve("तीसरा", list.slice(0, 2)), undefined);
  assert.equal(resolve("Sanjay Van", list), undefined);
  assert.equal(resolve("not the first one", list), undefined);
});

test("help, timing, distance, rejection and explanations stay distinct", () => {
  assert.equal(intent("pata nahi aap batao"), "recommend");
  assert.equal(intent("anywhere is fine"), "recommend");
  assert.equal(intent("jo sabse jaldi mil jaye"), "earliest");
  assert.equal(intent("whatever is available"), "earliest");
  assert.equal(intent("जो सबसे पास है"), "nearest");
  assert.equal(intent("no", "recommend", "earliest_available"), "reject");
  assert.equal(intent("why", "recommend"), "explain");
  assert.equal(intent("other phrasing", "recommend"), "recommend");
  assert.equal(intent("other phrasing", "compare", "shorter_travel"), "nearest");
});

test("unsupported criteria short-circuit discovery", () => {
  const unavailable = { capabilities: ["distance"], discover: () => assert.fail("unexpected discovery") };
  const result = plan(unavailable, { order: ["date"] });
  assert.equal(result.status, "unsupported");
  assert.deepEqual(result.missing, ["date"]);
  assert.deepEqual(result.options, []);
});

test("rank supported evidence by priority with stable ties and no input mutation", () => {
  const rows = [
    candidate("far", "2026-12-14", 5),
    candidate("close", "2026-12-16", 0),
    candidate("unknown distance", "2026-12-14", null),
    candidate("first", "2026-12-14", 2),
    candidate("tie", "2026-12-14", 2),
    candidate("outside", "2026-12-13", 1, "south"),
    candidate("unknown date", undefined, 1),
    { ...candidate("unverified", "2026-12-13", 1), source: "" },
  ];
  const before = structuredClone(rows);
  const result = plan(adapter(rows), { order: ["date", "distance"], constraints: { region: "north" } });
  assert.equal(result.count, 5);
  assert.deepEqual(result.options.map(r => r.id), ["first", "tie", "far"]);
  assert.deepEqual(rows, before);
  assert.equal(plan(adapter(rows), { order: ["distance"] }).options[0].id, "close");
  assert.equal(plan(adapter(rows), { constraints: { region: "other" } }).status, "empty");
});

test("proposals require acceptance, rejection is scoped, and acceptance is single-use", () => {
  const a = adapter([candidate("A", "2026-12-16", 1), candidate("B", "2026-12-17", 2)]);
  const s = session();
  assert.equal(s.accept("A", a), undefined);
  s.propose(a);
  s.reject();
  assert.equal(s.propose(a).options[0].id, "B");
  assert.equal(s.accept("A", a), undefined);
  s.propose(a);
  assert.equal(s.accept("B", a).id, "B");
  assert.equal(s.accept("B", a), undefined);
  assert.equal(session().propose(a).options[0].id, "A");
});

test("changed or withdrawn offers cannot be accepted", () => {
  const rows = [candidate("A", "2026-12-16", 1)];
  const a = adapter(rows);
  const s = session();
  s.propose(a);
  rows[0].attributes.date = "2026-12-17";
  assert.equal(s.accept("A", a), undefined);
  s.propose(a);
  rows.length = 0;
  assert.equal(s.accept("A", a), undefined);
});

test("edits have a target, preserve case, and leave ordinary replies alone", () => {
  const fields = { name: ["name", "patient name", "नाम"], age: ["age"], relativeName: ["father's name"] };
  const parse = text => globalThis.VoiSevaDecision.correction(text, fields, "age");
  for (const reply of ["Actually, the name is Aditya Mani", "change patient name to Aditya Mani", "नाम Aditya Mani है"]) {
    assert.deepEqual(parse(reply), { field: "name", value: "Aditya Mani" });
  }
  for (const reply of ["नाम गलत है", "I gave the wrong patient name", "change my name"]) {
    assert.deepEqual(parse(reply), { field: "name" });
  }
  assert.deepEqual(parse("go back"), { field: "age" });
  assert.deepEqual(parse("father's name is Jay"), { field: "relativeName", value: "Jay" });
  for (const reply of ["female", "34", "yes", "no", "change state to Delhi", "Yes, book it"]) assert.equal(parse(reply), null);
});
