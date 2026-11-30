# VoiSeva

VoiSeva lets people speak their way through a public-service form. The demo uses a mock outpatient appointment at a government hospital to show how a person can go from asking for a specialist to reviewing and confirming a booking.

Built for Build for Bharat (Wispr Flow × Scaler) under the **Public infrastructure and civic services** theme.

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

## Keys (all optional)

VoiSeva starts and works with no keys and no `.env` file. Each key you add turns on a better layer; copy `.env.example` to `.env` to set them.

| Key | What it adds | Without it |
|---|---|---|
| `DEEPGRAM_API_KEY` | Deepgram speech-to-text (Hindi model), more accurate on Indian speech | Chrome's built-in speech recognition |
| `GROQ_API_KEY` | A language model (Groq, about half a second a reply) understands every reply: stories, corrections, mixed Hindi and English | The offline interpreter in the browser |
| `LLM_API_KEY` | A second language model (any OpenAI-compatible API, xAI Grok by default), used when Groq fails or times out | Groq alone, or the offline interpreter |

The tag next to the mic shows which speech option is active. Mobile, Aadhaar and OTP digits never reach a language model: the browser replaces them with `[number]` before sending.

## Speech options

Microphone access requires localhost or HTTPS. If Chrome reports a microphone or connection error, follow the message under **VoiSeva** and tap the mic to retry. If Chrome cannot reach its speech service, VoiSeva may offer **Install on-device speech** or **Use on-device speech** for your selected language. Follow the on-screen instructions and tap the mic again when it’s ready.

## Demo data

Use sample patient details throughout. The appointment and verification code are simulated. Form entries clear when you reset or reload the page. The WhatsApp share text contains the mock booking reference, hospital, specialty, date, and time slot.

## Optional local preview

For a quick local preview without Docker, serve the folder with any static server. For example, run `python3 -m http.server 8000` from the repository root, then open [localhost:8000](http://localhost:8000). On Windows, use `python` if `python3` is unavailable.

For an Android phone connected over USB, run `adb reverse tcp:8080 tcp:8080` and open [localhost:8080](http://localhost:8080) on the phone while the Docker demo is running.
