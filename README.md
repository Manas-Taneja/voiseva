# VoiSeva

VoiSeva helps people fill public-service forms by speaking. In the ORS appointment demo, you can name a neighbourhood, choose a nearby hospital by number and ask which dates are open. You can switch to typing at any step.

**[Try the live demo](https://voiseva.vercel.app/)** · [Chrome extension](ors-replica/README.md) · [Test results](docs/metrics.html) · [Pitch deck](docs/VoiSeva-pitch-deck.pdf)

[![VoiSeva’s ORS demo with the state selector on the left and voice and typing controls on the right](docs/images/ors-demo.png)](https://voiseva.vercel.app/)

## Try a hospital search

Open the demo and choose **Bolna shuru karein** to speak or **Likhkar shuru karein** to type. Start with **“Delhi”**, then try these two replies.

| “Near New Delhi railway station” | “The first one” |
| --- | --- |
| ![Three listed hospitals ranked by straight-line distance from New Delhi railway station](docs/images/station-list.png) | ![The assistant keeps the selected hospital and search area and asks whether this is a first visit](docs/images/station-selected.png) |
| VoiSeva matches nearby hospitals to the portal list. Distances are straight-line estimates. | The assistant selects the first result, shows a map link and continues to the next question. |

At the calendar, ask **“कौन से कौन से दिन हैं?”** to hear the available dates before choosing one.

The hosted demo works without an extension. Use fictional details and demo OTP `123456`. It sends no SMS and creates no real appointments.

Built for Build for Bharat (Wispr Flow × Scaler) under the **Public infrastructure and civic services** theme.

## Chrome extension and ORS replica

[Try the extension and local replica](ors-replica/README.md) · [Extension source](ors-replica/extension/) · [Replica source](ors-replica/site/)

The extension guides users through the live ORS appointment portal. The local replica lets you test with sample data without creating an appointment.

## What the demo shows

Online public-service forms can be difficult to complete if you are more comfortable speaking than typing, or if the form is in an unfamiliar language. VoiSeva asks for one detail at a time, reads back answers so you can correct them, and shows the completed form before you confirm. You can switch to typing or tapping during the booking.

The assistant supports Hindi, Hinglish, English, Tamil, Telugu, Bengali, Marathi, and Malayalam. Voice availability varies by browser and language.

## Hosted demo

Run `node build-demo.mjs` to generate the hosted assets in `dist/`. Vercel serves the API functions from `api/`. The [standalone forms demo](https://voiseva.vercel.app/forms-demo/) includes the ration card application.

## Run with Docker

Start Docker, then run this command from the repository root.

```sh
docker compose up --build
```

Open [localhost:8080](http://localhost:8080) in Chrome.

## Forms

| Form | Open it |
|---|---|
| OPD appointment at a government hospital | [localhost:8080](http://localhost:8080) |
| New ration card application | [localhost:8080/?form=ration](http://localhost:8080/?form=ration) |

The switcher in the page header moves between them. To add a form, copy `forms/ration.js` and follow [forms/README.md](forms/README.md): a form file holds its steps, fields, the words people use for each answer, the questions in each language and the notes for the language model, so the app, the offline interpreter and the model all pick it up.

## Try it by voice

Tap the mic, allow access, and say “पापा के लिए एम्स दिल्ली में हड्डी के डॉक्टर का अपॉइंटमेंट चाहिए” (“I need an orthopaedic appointment at AIIMS Delhi for my father”). VoiSeva fills in the hospital and specialty, then walks you through the remaining details. Answer “हाँ” to confirm or “नहीं” to correct an answer. Use sample patient details and enter `123456` when asked for the verification code.

After entering the verification code, choose an available date and time. On the review screen, use **Change an answer** to correct any details before selecting **Book appointment**. The demo then shows a mock booking reference with a **Share on WhatsApp** option.

## How the assistant works

After reading back an answer in voice mode, VoiSeva listens for the next response. Select the speaker button to hear the current prompt again, or say “dheere boliye” in Hindi to hear it more slowly. If a hospital or specialty is unclear, you can choose from the suggestions on screen.

If you prefer to skip the microphone or it stops working, select **Use form** or **Demo tools → Type instead of speaking**. You can switch input methods during a booking. For the text option, enter one answer at a time and select **Send**. The form and typed input work offline after the page loads.

## How a reply is understood

1. **Speech to text.** The browser records one reply and stops after about 1.3 s of silence. With a Deepgram key the clip goes to Deepgram's Hindi model through `/api/stt`; without one, Chrome's built-in recogniser is used.
2. **Privacy pass, in the browser.** Hindi number words become digits ("बासठ" → 62), and any run of 4 or more digits (mobile, Aadhaar, OTP) is replaced with `[number]` before anything leaves the page. Those digits are read on the device only.
3. **Understanding.** With a Groq key, a language model reads every reply through `/api/interpret`, together with the answers given so far, so "पापा की हड्डी टूट गई है, दिल्ली जाना पड़ेगा" becomes Delhi + Orthopaedics and "एम्स" then means AIIMS New Delhi. Without a key, or when the model is unavailable (rate limit, outage, timeout), the offline interpreter (`interpreter.js`) decides, so a booking never stalls.
4. **Read-back.** Every value is read back and saved only after "हाँ"; nothing is booked without a final spoken summary and an explicit yes.

## Keys (all optional)

VoiSeva starts and works with no keys and no `.env` file. Each key you add turns on a better layer; copy `.env.example` to `.env` to set them.

| Key | What it adds | Without it |
|---|---|---|
| `DEEPGRAM_API_KEY` | Deepgram speech-to-text (Hindi model), more accurate on Indian speech | Chrome's built-in speech recognition |
| `GROQ_API_KEY` | A language model (Groq, about half a second a reply) understands every reply: stories, corrections, mixed Hindi and English | The offline interpreter in the browser |

The tag next to the mic shows which speech option is active. Mobile, Aadhaar and OTP digits never reach a language model: the browser replaces them with `[number]` before sending.

## Speech options

Microphone access requires localhost or HTTPS. If Chrome reports a microphone or connection error, follow the message under **VoiSeva** and tap the mic to retry. If Chrome cannot reach its speech service, VoiSeva may offer **Install on-device speech** or **Use on-device speech** for your selected language. Follow the on-screen instructions and tap the mic again when it’s ready.

## Demo data

Use sample patient details throughout. The appointment and verification code are simulated. Form entries clear when you reset or reload the page. The WhatsApp share text contains the mock booking reference, hospital, specialty, date, and time slot.

## Optional local preview

Without Docker, run the same server with Node 22 or newer:

```sh
npm ci
node server.mjs            # http://localhost:8080; reads keys from the environment if set
```

A plain static server also works (`python3 -m http.server 8000`, then open [localhost:8000](http://localhost:8000)); the app then runs in offline mode with Chrome speech and the offline interpreter. On Windows, use `python` if `python3` is unavailable.

For an Android phone connected over USB, run `adb reverse tcp:8080 tcp:8080` and open [localhost:8080](http://localhost:8080) on the phone while the Docker demo is running.

## Project layout

| Path | What it is |
|---|---|
| `forms/` | One file per form (OPD appointment, ration card); see [forms/README.md](forms/README.md) |
| `index.html`, `styles.css`, `app.js`, `locales.js` | The mock portal and the voice assistant (conversation, read-backs, mic, speech output); messages shared by all forms |
| `interpreter.js` | Offline interpreter: understands replies without any key; also the in-browser number and privacy pass |
| `core.mjs` | Language-model and speech-to-text calls, shared by both servers; builds the model's instructions from the form files |
| `server.mjs` | Node server used by Docker: static files plus `/api/status`, `/api/interpret`, `/api/stt` |
| `api/` | The same three endpoints as Vercel functions |
| `tools/sim/` | Conversation simulator: a model plays an Indian user (Hindi, Hinglish, Bhojpuri-tinged; stories, corrections) against the real page in jsdom |
| `tools/stress/` | Generates Chrome-style transcripts for every field and scores the offline interpreter |
| `tools/replay/` | Replays recorded conversations through the page and compares every question, spoken line and form value with a saved recording |
| `docs/` | Pitch deck and the test metrics page |

## Testing

```sh
cd tools/sim && npm install && cd ../..
npm ci
node server.mjs &                                     # with GROQ_API_KEY set
VOISEVA_SERVER=http://localhost:8080 node tools/sim/sim.mjs --personas 30 --out runs.jsonl

python3 tools/stress/generate.py cases.jsonl --model openai/gpt-oss-120b --per 40
node tools/stress/score.mjs cases.jsonl

# Before a change: record how the app answers earlier simulated conversations. After it: compare.
node tools/replay/replay.mjs record runs.jsonl > golden.json      # add --model to test the model code path with a stand-in model
node tools/replay/replay.mjs check golden.json runs.jsonl
```

Results so far are in [docs/metrics.html](docs/metrics.html): across 190 simulated users the build had never seen, 182 booked correctly and none were booked with a wrong detail; the offline interpreter scores 94.6% on 3,040 unseen transcripts.

### Shared decisions

`decision.js` exposes `VoiSevaDecision` in both the standalone app and ORS extension. A read-only adapter advertises `capabilities` and implements `discover()`. Each row has a stable id, label, source, and scalar attributes. Use numbers for distance or cost and ISO dates for chronological sorting. Missing values are unknown. `plan(adapter, { constraints, order, limit })` applies exact constraints, then ascending priorities, keeping original order on ties. An unsupported priority returns an explicit unsupported status.

Use a session per decision. `propose` snapshots the options, `reject` excludes the top suggestion and `accept` checks the selected ID against freshly discovered data. Only the host application may fill a field or commit an action. For factual choices like ration card type, show options and ask for the user's answer. Never rank by presumed eligibility.

Chrome requires local extension scripts. When both checkouts are siblings, run `node tools/sync-decision.mjs` after editing the engine, then reload the unpacked extension. Run `node tools/sync-decision.mjs --check` to verify the packaged copy. Run `node --test *.test.mjs tools/replay/ration.test.mjs` after installing the simulator dependencies under tools/sim.
