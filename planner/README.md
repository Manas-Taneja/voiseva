# VoiSeva planner

**Hosted:** the planner runs on `https://voiseva.vercel.app` (Vercel function `api/planner.js`, same handler as `planner/server.mjs`, the site's `GROQ_API_KEY`). Build the app with `-PVOISEVA_PLANNER_URL=https://voiseva.vercel.app`. Health: `https://voiseva.vercel.app/planner/health`.

- Browser steps use `openai/gpt-oss-120b` at low reasoning (`VOISEVA_REASONING`). When Groq rate-limits it (8k tokens a minute, 200k a day on the free tier), the step goes to `openai/gpt-oss-20b`, which has its own quota. A 429 reaches the app only when both are limited.
- gpt-oss-20b sometimes returns its JSON as a tool call (Groq 400 `tool_use_failed`); the planner recovers those arguments and validates them like any answer.
- Sessions are signed tokens (15 minutes), so any serverless instance accepts them. The 40-call session limit and the daily limit are counted per instance.

The Render setup below still works for a separate deployment.

## Deploy the VoiSeva planner on Render

1. In Render choose **New → Blueprint**, connect this GitHub repository, select branch `codex/voice-first-india` and use the root `render.yaml`. For a manual Node web service use root directory `planner`, build command `node --test server.test.mjs`, start command `node server.mjs` and health check `/health`.
2. Set `GROQ_API_KEY` in Render. Leave `VOISEVA_RELAY_TOKEN` unset so the app can open anonymous sessions. The browser planner defaults to `openai/gpt-oss-120b`. Intent and detail extraction default to `openai/gpt-oss-20b`. Set `VOISEVA_MODEL` or `VOISEVA_INTENT_MODEL` to override them with models supporting strict structured outputs.
3. Open the assigned HTTPS URL with `/health` appended. Expect `{"ready":true}`. This checks the presence of the key. Run a real planner request to verify provider access.
4. From the repository root in PowerShell, replace the example origin with the actual Render address, without a path.

```powershell
cd android
.\gradlew.bat :app:assembleDebug "-PVOISEVA_PLANNER_URL=https://YOUR-SERVICE.onrender.com"
```

Install `android/app/build/outputs/apk/debug/app-debug.apk` for testing. Use the same property for a signed release. The APK contains the public URL. Changing it requires rebuilding. Rotating the provider key only requires updating Render. The home assistant requires this URL. Local browser demo commands remain available.

## Optional backup key

Add `GROQ_API_KEY_BACKUP` as a secret in the Render service’s **Environment** settings. Use a key authorized for the same Groq project. When Groq rejects the primary credential with HTTP 401, the server tries the backup and keeps using it after a successful response. HTTP 429 applies a shared cooldown for that model on the running server.

## Usage and privacy

Anonymous sessions expire after 15 minutes and allow 40 calls. Anyone can obtain another session. This does not verify the APK or identify a person. The default global limit is 500 upstream attempts per UTC day **per running instance**. Set `VOISEVA_DAILY_LIMIT` to a positive integer. Counters reset on restart or redeployment. Use provider-side limits and persistent shared quotas before distributing widely. A browser task may take multiple calls.

Online assistance can send a goal, visible page text, controls and recent actions via Render to Groq. Avoid sensitive data. Authenticate, pay and confirm bookings directly on the website. See the [API contract](contract.md).

## Local testing

With Node 22, put `GROQ_API_KEY` in the ignored root `.env`. From the repository root run `node --env-file=.env planner/server.mjs`. Without `PORT` the server listens on loopback port 8093. For USB debugging use `adb reverse tcp:8093 tcp:8093` and build with `-PVOISEVA_PLANNER_URL=http://127.0.0.1:8093`.

Run `node --test planner/server.test.mjs` for simulated model tests. For the Postman collection use the session token as `relayToken`. A private server may instead set `VOISEVA_RELAY_TOKEN` for fixed-token clients, disabling Android sessions.
