import test from "node:test";
import assert from "node:assert/strict";
import { boot } from "./replay.mjs";

test("patient answers advance immediately and edits resume at the missing field", async t => {
  const { w, close } = boot();
  t.after(close);
  const { say, state } = w.voiseva;
  for (const reply of ["AIIMS Delhi Orthopedics","yes","Rahul Kumar","25"]) await say(reply);
  assert.equal(state().field, "gender");
  await say("Actually, the name is Aditya Mani");
  assert.equal(state().values.name, "Aditya Mani");
  assert.equal(state().values.age, "25");
  assert.equal(state().field, "gender");
  await say("go back");
  assert.equal(state().field, "age");
  await say("26");
  assert.equal(state().field, "gender");
  await say("Male");
  assert.equal(state().field, "mobile");
  assert.equal(state().values.age, "26");
});
