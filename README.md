# VoiSeva

VoiSeva lets people speak their way through a public-service form. The demo uses a mock outpatient appointment at a government hospital to show how a person can go from asking for a specialist to reviewing and confirming a booking.

Built for Build for Bharat (Wispr Flow × Scaler) under the **Public infrastructure and civic services** theme.

**Live demo:** [voiseva.vercel.app](https://voiseva.vercel.app) (Chrome, with mic access) · **Test results:** [docs/metrics.html](docs/metrics.html) · **Pitch deck:** [docs/VoiSeva-pitch-deck.pdf](docs/VoiSeva-pitch-deck.pdf)

## What the demo shows

Online public-service forms can be difficult to complete if you are more comfortable speaking than typing, or if the form is in an unfamiliar language. VoiSeva asks for one detail at a time, reads back answers so you can correct them, and shows the completed form before you confirm. You can switch to typing or tapping during the booking.

The assistant supports Hindi, Hinglish, English, Tamil, Telugu, Bengali, Marathi, and Malayalam. Voice availability varies by browser and language.

## Run with Docker

Start Docker, then run this command from the repository root.

```sh
docker compose up --build
```

Open [localhost:8080](http://localhost:8080) in Chrome.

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

Without Docker, run the same server with Node 20 or newer (no dependencies):

```sh
node server.mjs            # http://localhost:8080; reads keys from the environment if set
```

A plain static server also works (`python3 -m http.server 8000`, then open [localhost:8000](http://localhost:8000)); the app then runs in offline mode with Chrome speech and the offline interpreter. On Windows, use `python` if `python3` is unavailable.

For an Android phone connected over USB, run `adb reverse tcp:8080 tcp:8080` and open [localhost:8080](http://localhost:8080) on the phone while the Docker demo is running.

## Project layout

| Path | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js`, `locales.js` | The mock OPD portal and the voice assistant (conversation, read-backs, mic, speech output) |
| `interpreter.js` | Offline interpreter: understands replies without any key; also the in-browser number and privacy pass |
| `core.mjs` | Language-model and speech-to-text calls, shared by both servers |
| `server.mjs` | Node server used by Docker: static files plus `/api/status`, `/api/interpret`, `/api/stt` |
| `api/` | The same three endpoints as Vercel functions |
| `tools/sim/` | Conversation simulator: a model plays an Indian user (Hindi, Hinglish, Bhojpuri-tinged; stories, corrections) against the real page in jsdom |
| `tools/stress/` | Generates Chrome-style transcripts for every field and scores the offline interpreter |
| `docs/` | Pitch deck and the test metrics page |

## Testing

```sh
cd tools/sim && npm install && cd ../..
node server.mjs &                                     # with GROQ_API_KEY set
VOISEVA_SERVER=http://localhost:8080 node tools/sim/sim.mjs --personas 30 --out runs.jsonl

python3 tools/stress/generate.py cases.jsonl --model openai/gpt-oss-120b --per 40
node tools/stress/score.mjs cases.jsonl
```

Results so far are in [docs/metrics.html](docs/metrics.html): across 190 simulated users the build had never seen, 182 booked correctly and none were booked with a wrong detail; the offline interpreter scores 94.6% on 3,040 unseen transcripts.
