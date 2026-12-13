import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script, createContext } from "node:vm";

const files = ["site/data.js", "site/app.js", "extension/decision.js", "extension/ors-adapter.js"];
const scripts = files.map(filename => new Script(readFileSync(new URL(filename, import.meta.url), "utf8"), { filename }));
const decode = value => value.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

// Run the actual page and adapter with a fixed clock, using only rendered markup
// and registered event handlers. No duplicated scheduling or ranking logic.
function replica(now) {
  const nodes = new Map();
  function element(id) {
    if (!nodes.has(id)) nodes.set(id, {
      dataset: {}, focus() {}, querySelector() { return null; },
      addEventListener(type, fn) { this[type] = fn; },
    });
    return nodes.get(id);
  }
  const panel = element("panel");
  const document = {
    getElementById: element,
    querySelector(selector) {
      if (selector === "header") return element("header");
      assert.equal(selector, "[data-demo-schedule]");
      const match = panel.innerHTML.match(/data-demo-schedule="([^"]+)"/);
      return match ? { dataset: { demoSchedule: decode(match[1]) } } : null;
    },
    querySelectorAll(selector) {
      assert.equal(selector, "[data-pick]");
      return Array.from(panel.innerHTML.matchAll(/data-pick="([^"]+)"/g), m => ({ dataset: { pick: decode(m[1]) } }));
    }
  };
  const context = createContext({
    document, structuredClone, window: {},
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [now])); }
    },
  });
  for (const script of scripts) script.runInContext(context);
  const click = dataset => panel.click({ target: { closest: () => ({ dataset }) } });
  const choices = () => document.querySelectorAll("[data-pick]").map(el => el.dataset.pick);
  const pick = pick => {
    assert.ok(choices().includes(pick), `Missing ${pick} in ${panel.dataset.screen}`);
    click({ pick });
  };
  pick("Delhi");
  return { panel, choices, click, pick, adapter: context.orsCandidates, decision: context.VoiSevaDecision };
}

for (const [instant, today] of [
  ["2026-12-13T04:00:00Z", "2026-12-13"],
  ["2026-12-24T18:31:00Z", "2026-12-25"],
  ["2026-12-31T10:00:00Z", "2026-12-31"],
]) {
  for (const department of ["Medicine", "Orthopedics"]) {
    test(`${today} ${department} preview matches enabled dates, including across month boundaries`, () => {
      const { panel, choices, click, pick, adapter, decision } = replica(instant);
      const options = choices();
      const before = panel.innerHTML;
      const result = decision.plan(adapter(options, [], department, false), { order: ["date"], limit: options.length });
      assert.equal(result.count, options.length);
      assert.equal(panel.innerHTML, before);
      assert.equal(panel.dataset.screen, "stateHospitals");
      const dates = result.options.map(row => row.attributes.date);
      assert.deepEqual(dates, dates.slice().sort());
      assert.ok(new Set(dates).size > 1, "demo should provide different dates to compare");
      for (const row of result.options) {
        const expected = row.attributes.date;
        assert.ok(expected >= today);
        assert.ok(!["12-25", "01-01"].includes(expected.slice(5)));
        const weekday = new Date(expected).getUTCDay();
        assert.notEqual(weekday, 0);
        if (department === "Orthopedics") assert.ok(![1, 2].includes(weekday));
        pick(row.id);
        pick("Appointment");
        pick("New Appointment");
        if (panel.dataset.screen === "center") pick(choices()[0]);
        pick(department);
        pick(department);
        assert.equal(panel.dataset.screen, "calendar");
        if (!panel.innerHTML.includes("data-date=")) click({ action: "month1" });
        const first = panel.innerHTML.match(/data-date="([^"]+)"/)?.[1];
        assert.equal(first, expected, row.id);
        click({ date: first });
        assert.equal(panel.dataset.screen, "login");
        click({ action: "restart" });
        pick("Delhi");
      }
    });
  }
}

test("live ORS and unknown department never claim cross-hospital date coverage", () => {
  const { choices, adapter, decision } = replica("2026-12-13T04:00:00Z");
  for (const source of [adapter(choices(), [], "Medicine", true), adapter(choices(), [], null, false)]) {
    assert.equal(decision.plan(source, { order: ["date"] }).status, "unsupported");
  }
});

test("only mapped, listed candidates enter nearby comparisons and stale choices fail revalidation", () => {
  const { choices, adapter, decision, panel } = replica("2026-12-13T04:00:00Z");
  const options = choices();
  const nearby = [options[0], options[1], "Unlisted"].map((choice, index) => ({ choice, name: choice, km: 3 - index }));
  const source = adapter(options, nearby, "Medicine", false);
  const visit = decision.session();
  const result = visit.propose(source, { order: ["distance"] });
  assert.equal(result.count, 2);
  assert.equal(result.options[0].id, options[1]);
  panel.input({ target: { dataset: { role: "search" }, value: options[0] } });
  assert.equal(visit.accept(options[1], source), undefined);
});
