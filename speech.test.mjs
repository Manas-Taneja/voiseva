import test from "node:test";
import assert from "node:assert/strict";

process.env.STT_PROVIDER = "deepgram";
process.env.DEEPGRAM_API_KEY = "test-only";
process.env.DEEPGRAM_MODEL = "nova-3";
const { POST } = await import("./api/stt.js");

async function exercise(t, params, rejectHints = false) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async url => {
    const query = new URL(url).searchParams;
    calls.push(query);
    if (rejectHints && query.has("keyterm")) return new Response("", { status: 400 });
    return Response.json({ results: { channels: [{ alternatives: [{ transcript: "the first one" }] }] } });
  });
  const request = new Request("http://localhost/api/stt?" + params, {
    method: "POST", headers: { "content-type": "audio/webm" }, body: new Uint8Array([1, 2]),
  });
  const response = await POST(request);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).transcript, "the first one");
  return calls;
}

test("choice mode preserves spoken ordinals and allows only bounded public-label hints", async t => {
  const params = new URLSearchParams({ mode: "choice", lang: "hi-IN" });
  for (const term of ["AIIMS", "AIIMS", "अस्पताल", "123456", "a@b.test", "a".repeat(61)]) params.append("hint", term);
  for (const letter of "abcdefghijklmnopqrstuvwxyz") params.append("hint", "Hospital " + letter);
  const [query] = await exercise(t, params);
  assert.equal(query.get("smart_format"), "false");
  assert.equal(query.get("numerals"), "false");
  const hints = query.getAll("keyterm");
  assert.deepEqual(hints.slice(0, 3), ["AIIMS", "अस्पताल", "Hospital a"]);
  assert.ok(hints.length <= 20 && hints.join("").length <= 300);
});

for (const mode of ["conversation", "formatted", ""]) {
  test((mode || "legacy") + " mode discards hints", async t => {
    const [query] = await exercise(t, "hint=Ignored" + (mode ? "&mode=" + mode : ""));
    assert.equal(query.has("keyterm"), false);
    assert.equal(query.get("numerals"), String(mode !== "conversation"));
    assert.equal(query.get("smart_format"), String(mode !== "conversation"));
  });
}

test("unsupported vocabulary hints fall back once without changing ordinal handling", async t => {
  const calls = await exercise(t, "mode=choice&hint=Hospital", true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].has("keyterm"), false);
  assert.equal(calls[1].get("numerals"), "false");
});
