import test from "node:test";
import assert from "node:assert/strict";
process.env.GROQ_API_KEY = "test-only";
process.env.GROQ_MODEL = "openai/gpt-oss-120b";
process.env.GROQ_BASE_URL = "https://api.groq.com/openai/v1";
const { assist } = await import("./core.mjs");
test("throttled model falls back once and keeps the response format during cooldown", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (_, req) => {
    const body = JSON.parse(req.body);
    calls.push(body.model);
    assert.equal(body.response_format.type, "json_object");
    return calls.length === 1 ? new Response("", {status:429}) :
      Response.json({choices:[{message:{content:'{"yes":true}'}}]});
  });
  for (let i=0;i<2;i++) assert.equal((await assist({task:"yesno",reply:"yes"})).yes,true);
  assert.deepEqual(calls, ["openai/gpt-oss-120b","openai/gpt-oss-20b","openai/gpt-oss-20b"]);
});
