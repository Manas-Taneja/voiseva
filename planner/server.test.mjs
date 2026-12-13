import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { createPlannerServer } from "./server.mjs";

const request = {
  goal: "Find me a flight from Mumbai to Delhi",
  today: "2026-12-13",
  page: { title: "Flight finder", controls: [{ id: "1", label: "From" }, { id: "2", label: "To" }] },
  history: [],
};
const question = { action: "ask", target: "", value: "", message: "What date do you want to depart?" };

function completion(plan, finishReason = "stop") {
  return { choices: [{ finish_reason: finishReason, message: { content: JSON.stringify(plan) } }] };
}

async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

function post(base, body, headers = {}) {
  return fetch(`${base}/v1/plan`, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
  });
}

test("the HTTP relay sends a strict Groq chat completion and returns a clarification", async t => {
  let seen;
  const upstream = await listen(t, createServer(async (req, res) => {
    const chunks = [];
    for await (const data of req) chunks.push(data);
    seen = { url: req.url, authorization: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks)) };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(completion(question)));
  }));
  const base = await listen(t, createPlannerServer({
    apiKey: "test-provider-key", token: "test-relay-token",
    fetchModel: (url, options) => {
      assert.equal(new URL(url).host, "api.groq.com");
      return fetch(upstream + new URL(url).pathname, options);
    },
  }));
  const response = await post(base, request, { Authorization: "Bearer test-relay-token" });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), question);
  assert.equal(seen.url, "/openai/v1/chat/completions");
  assert.equal(seen.authorization, "Bearer test-provider-key");
  assert.equal(seen.body.model, "openai/gpt-oss-120b");
  assert.equal(seen.body.response_format.type, "json_schema");
  assert.equal(seen.body.response_format.json_schema.strict, true);
  assert.deepEqual(seen.body.messages.map(message => message.role), ["system", "user"]);
  assert.deepEqual(JSON.parse(seen.body.messages[1].content), request);
});

test("rejects unauthenticated/native-cross-origin and malformed requests", async t => {
  const base = await listen(t, createPlannerServer({ token: "test-token" }));
  assert.equal((await post(base, request)).status, 401);
  assert.equal((await post(base, request, { Authorization: "Bearer test-token", Origin: "https://example.com" })).status, 401);
  assert.equal((await post(base, {}, { Authorization: "Bearer test-token" })).status, 400);
  const withoutKey = await post(base, request, { Authorization: "Bearer test-token" });
  assert.equal(withoutKey.status, 503);
  assert.match((await withoutKey.json()).error, /GROQ_API_KEY/);
});

test("blocks a model action pointing outside the current snapshot and reports rate limits", async t => {
  const invented = { action: "click", target: "999", value: "", message: "Clicking." };
  let mode = "invalid-target";
  const upstream = await listen(t, createServer((_, res) => {
    res.writeHead(mode === "rate-limit" ? 429 : 200, { "Content-Type": "application/json", "Retry-After": "12" });
    res.end(JSON.stringify(mode === "truncated" ? completion(question, "length") : completion(invented)));
  }));
  const base = await listen(t, createPlannerServer({
    apiKey: "test-provider-key", fetchModel: (_, options) => fetch(upstream, options),
  }));
  const { token } = await (await fetch(base + "/v1/session", { method: "POST" })).json();
  const plan = () => post(base, request, { Authorization: "Bearer " + token });
  assert.equal((await plan()).status, 502);
  mode = "truncated";
  const incomplete = await plan();
  assert.equal(incomplete.status, 502);
  assert.match((await incomplete.json()).error, /complete browser action/);
  mode = "rate-limit";
  const unavailable = await plan();
  assert.equal(unavailable.status, 429);
  assert.equal(unavailable.headers.get("retry-after"), "12");
  assert.match((await unavailable.json()).error, /rate limit/);
});

test("anonymous sessions, service details and daily quota across sessions", async t => {
  const route = { origin: "BOM", destination: "DEL", date: "2026-12-14",
    hospital: "", centre: "", department: "", visit: "", question: "" };
  const base = await listen(t, createPlannerServer({
    apiKey: "test-provider-key", dailyLimit: 1,
    fetchModel: async (_, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.response_format.json_schema.name, "service_search");
      return Response.json(completion(route));
    },
  }));
  assert.equal((await fetch(base + "/health")).status, 200);
  assert.equal((await post(base, request)).status, 401);
  async function session() {
    const response = await fetch(base + "/v1/session", { method: "POST" });
    return { Authorization: "Bearer " + (await response.json()).token };
  }
  const auth = await session();
  const input = { goal: request.goal, today: request.today, service: "flight" };
  assert.equal((await post(base, { ...input, service: "other" }, auth)).status, 400);
  assert.deepEqual(await (await post(base, input, auth)).json(), route);
  assert.equal((await post(base, input, await session())).status, 429);
});

test("home forwards Hinglish unchanged and returns intent and fields in one Groq call", async t => {
  const input = { service: "home", today: request.today, goal: "papa ki haddi toot gayi" };
  const result = { intent: "urgent", provider: "default", origin: "", destination: "",
    date: "", hospital: "", centre: "", department: "", visit: "", question: "" };
  let count = 0;
  const base = await listen(t, createPlannerServer({
    apiKey: "test", fetchModel: async (_, options) => {
      count++;
      const body = JSON.parse(options.body);
      assert.equal(body.response_format.json_schema.name, "home_intent");
      assert.deepEqual(JSON.parse(body.messages[1].content), input);
      assert.ok(!body.messages[0].content.includes(input.goal));
      return Response.json(completion(result));
    },
  }));
  const response = await fetch(base + "/v1/session", { method: "POST" });
  const auth = { Authorization: "Bearer " + (await response.json()).token };
  assert.deepEqual(await (await post(base, input, auth)).json(), result);
  assert.equal(count, 1);
  result.intent = "open_url";
  assert.equal((await post(base, input, auth)).status, 502);
});

test("backup replaces a rejected credential and respects upstream cooldown", async t => {
  const seen = [];
  const base = await listen(t, createPlannerServer({
    apiKey: "primary", backupApiKey: "backup", token: "relay",
    fetchModel: async (_, options) => {
      seen.push(options.headers.Authorization);
      if (seen.length === 1) return new Response(null, { status: 401 });
      if (seen.length === 2) return Response.json(completion(question));
      return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
    },
  }));
  const plan = () => post(base, request, { Authorization: "Bearer relay" });
  assert.equal((await plan()).status, 200);
  assert.equal((await plan()).status, 429);
  assert.equal((await plan()).status, 429);
  assert.deepEqual(seen, ["Bearer primary", "Bearer backup", "Bearer backup"]);
});

test("a rate-limited primary never invokes the backup", async t => {
  const seen = [];
  const base = await listen(t, createPlannerServer({
    apiKey: "primary", backupApiKey: "backup", token: "relay",
    fetchModel: async (_, options) => {
      seen.push(options.headers.Authorization);
      return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
    },
  }));
  const plan = () => post(base, request, { Authorization: "Bearer relay" });
  assert.equal((await plan()).status, 429);
  assert.equal((await plan()).status, 429);
  assert.deepEqual(seen, ["Bearer primary"]);
});
