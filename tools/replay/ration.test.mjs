import { test } from "node:test";
import assert from "node:assert/strict";
import { boot } from "./replay.mjs";

function demo(t, fetch) {
  const { w, close } = boot("http://localhost/?form=ration", fetch);
  t.after(close);
  return { ...w.voiseva, prompt: () => w.document.querySelector("#prompt").textContent };
}

test("delegating a factual choice shows the actual choices and never fills it", async t => {
  const { say, state, prompt } = demo(t);
  await say("you pick");
  assert.match(prompt(), /1. Delhi, 2. Bihar/);
  assert.equal(state().values.state, undefined);
  await say("option two");
  await say("pata nahi aap batao");
  assert.match(prompt(), /1. Patna, 2. Gaya, 3. Muzaffarpur/);
  assert.equal(state().values.district, undefined);
  await say("Lucknow");
  assert.equal(state().values.state, "Bihar");
  await say("The 1st 1.");
  assert.equal(state().values.district, "Patna");
  await say("you decide");
  assert.match(prompt(), /1. PHH.*2. Antyodaya/);
  await say("third");
  assert.equal(state().values.cardType, undefined);
  await say("दो");
  assert.equal(state().values.cardType, "Antyodaya (AAY)");
  assert.equal(state().field, "confirmStart");
  await say("yes");
  await say("you pick");
  assert.match(prompt(), /Yeh naam/);
  assert.equal(state().values.name, undefined);
});

test("ordinal references follow the displayed fuzzy suggestions", async t => {
  const { say, state, prompt } = demo(t);
  await say("Bihar");
  await say("muzaffrpur");
  assert.match(prompt(), /1. Muzaffarpur/);
  await say("वन");
  assert.equal(state().values.district, "Muzaffarpur");
});

test("neither hardship nor an unsolicited model guess selects a category", async t => {
  const { say, state } = demo(t);
  await say("हम पटना में रहते हैं बहुत गरीब हैं");
  assert.equal(state().field, "cardType");
  await say("PHH or AAY?");
  assert.equal(state().values.cardType, undefined);
  const online = demo(t, async url => ({ ok: true, json: async () => url === "/api/status"
    ? { llm: true } : { intent: "value", opening: { district: "Patna", cardType: "Antyodaya (AAY)" } } }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(online.state().llm, true);
  await online.say("Patna, I need help");
  assert.equal(online.state().field, "cardType");
  assert.equal(online.state().values.cardType, undefined);
});

test("completes the original Hindi demonstration", async t => {
  const { say, state } = demo(t);
  for (const reply of ["हम पटना में रहते हैं, पीला कार्ड बनवाना है", "हाँ", "राकेश वर्मा", "हाँ", "मोहन वर्मा", "हाँ", "बासठ साल", "हाँ", "पुरुष", "हाँ", "9876501234", "हाँ", "4321", "हाँ", "पाँच", "हाँ", "एक लाख तक", "हाँ", "123456", "हाँ", "हाँ जमा कर दो"]) await say(reply);
  assert.equal(state().field, "booked");
});
