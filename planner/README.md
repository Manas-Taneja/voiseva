# Connect the Android AI planner

The Node relay uses [Groq Chat Completions](https://console.groq.com/docs/text-chat). Put `GROQ_API_KEY=your_key` in the Git-ignored `.env` file at the repository root. Start the relay there with Node 20.6 or later.

```powershell
node --env-file=.env planner/server.mjs
```

The default is `openai/gpt-oss-120b` hosted by Groq. Set `VOISEVA_MODEL` to use another Groq model with [strict structured outputs](https://console.groq.com/docs/structured-outputs), such as `openai/gpt-oss-20b`.

For a USB-connected Android phone or an emulator, run `adb reverse tcp:8093 tcp:8093`. In the app, select **⋮ → AI planner → Connect** with the prefilled `http://127.0.0.1:8093`. Open a flight-search page and say “Find me a flight from Mumbai to Delhi.” Review the goal and tap **Run**. If the agent asks for a date, say or type the answer and tap **Run** again.

For access outside USB debugging, put the loopback relay behind your HTTPS reverse proxy and set `VOISEVA_RELAY_TOKEN` to a private token on the computer running the relay. Enter the HTTPS base address and relay token in the app. The relay token stays in app memory for the session. The provider key belongs only on the relay.

The [contract](contract.md) describes the request and response. The app sends the goal, a bounded snapshot of visible page text and controls, and recent actions. The model returns a proposed action; the app checks the current page and executes allowed actions. Use the website directly to authenticate, pay, or make a final booking.

Run `node --test planner/server.test.mjs` to verify relay behavior with a simulated model provider. The saved Postman collection in this directory exercises the relay contract.
