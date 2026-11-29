# VoiSeva

Speak to a government website, and VoiSeva fills the form for you. This prototype books a mock government hospital OPD appointment entirely by voice, in Hindi, Hinglish, English, Tamil, Telugu, Bengali, Marathi or Malayalam.

Built for Build for Bharat (Wispr Flow × Scaler), theme: Healthcare access.

## Run it

```sh
docker compose up --build
```

Open http://localhost:8080 in Chrome and tap the mic. No `.env` file or API keys are needed: `.env.example` lists the (currently unused) variables. Speech recognition and speech synthesis use Chrome's built-in Web Speech API, and the interpreter runs in the browser.

Without Docker, serve the folder with any static server, for example `python3 -m http.server 8000`, and open http://localhost:8000.

For an Android phone connected over USB, forward the port with `adb reverse tcp:8080 tcp:8080` and open the same URL on the phone. Microphone access requires a secure context such as localhost or HTTPS.

## Try it by voice

Tap the mic and say: "पापा के लिए एम्स दिल्ली में हड्डी के डॉक्टर का अपॉइंटमेंट चाहिए" ("I need a bone doctor's appointment at AIIMS Delhi for my father"). VoiSeva fills the hospital and department, then asks for each detail in Hindi and reads it back. Answer "हाँ" to confirm or "नहीं" to say it again. The demo OTP is always `123456`.

## How it works

Tap the mic to start. After each readback, VoiSeva listens for the next answer. Chrome may require a tap before it will play the opening prompt. The speaker button reads the current prompt aloud. Speech recognition and synthesis depend on Chrome's speech services and installed voices. The interpreter, demo text input and tap controls work offline after the page loads.

Open **Demo tools** and enter one line at a time in **Type instead of speaking**. You can also call `window.voiseva.say("Haan")` in the Chrome console. Both use the same transcript pipeline. To change the interpreter, replace `window.voisevaInterpreter(text, context)` with a function that returns the same intent and value shape as the default in `interpreter.js`.

Use sample data. The OTP is always `123456`. The app keeps patient data in page memory and clears it on reset or reload. The WhatsApp link includes only the mock booking ID, hospital, department, date and slot.

## Happy path

Run **Reset demo**, then type each line separately.

```text
Papa ke liye AIIMS Delhi mein haddi ke doctor ka appointment chahiye.
Haan
Rajesh Kumar
Haan
baasath
Haan
purush
Haan
nine eight seven six five four three two one zero
Haan
ek do teen chaar
Haan
123456
Haan
Paanch wali
Subah
Haan
```

Expect AIIMS New Delhi and Orthopaedics, green ticks on confirmed fields, six OTP boxes, 5 December in the morning, and a review of all 11 fields before the last `Haan`. The confirmation shows an ID matching `OPD-2026-48213` in format and a **Share on WhatsApp** button. You can use `doosri wali` in place of `Paanch wali` or tap **Book appointment** in place of the last `Haan`.

## Error and recovery checks

Reset between independent checks. Follow the happy path up to the prompt named in each row. Type phrases in order, one per submission.

| Check | Exact input or action | Expected result |
| --- | --- | --- |
| Missing city | Start with `Papa ke liye AIIMS mein hadi ke doctor ka appointment chahiye.` then `Delhi` | Asks for the city, then reads back AIIMS Delhi and Orthopaedics. |
| Unmatched hospital | Start with `Apollo Hospital Mumbai` | Reads three hospital suggestions. Tap a suggestion to proceed. |
| Unmatched department | Start with `Safdarjung` then `Neurosurgery` | Reads three department suggestions. Type `bone doctor` to select Orthopaedics. |
| Accent and mixed language | Start with `Papa ke liye AIIMS Delhi mein hadi ka appointment chahiye.` | Accepts Hindi and English together and maps `hadi` to Orthopaedics. `orthopedic` also works in place of `hadi`. |
| Slower speech | At any question, type `dheere boliye` | Repeats the current question more slowly. |
| Tamil switch | Start with `AIIMS Delhi எலும்பு மருத்துவர் வேண்டும்` then `சரி` | Switches to Tamil and asks for the patient's name in Tamil. |
| Bengali switch | Start with `AIIMS Delhi হাড়ের ডাক্তার চাই` then `হ্যাঁ` | Switches to Bengali and asks for the patient's name in Bengali. |
| Misheard age | At age, type `63`, `Nahi`, `62`, `Haan` | Re-asks age only, then moves to gender. |
| Single-digit correction | At mobile, type `9896543210`, `teesra number 7 hai`, `Haan` | Reads back 9876543210, one digit at a time. |
| Wrong OTP | At OTP, type `654321`, then `123456`, `Haan` | Says the first code is wrong. Reads the correct code in pairs and moves to dates after confirmation. |
| Noise | At Aadhaar, tap **Simulate noise** twice. Tap **1**, **2**, **3**, **4** on the number pad, then **Continue**, **Yes, correct**. | Prompts a retry after each failure and shows the pad after the second. |
| Silence | At any question, tap **Test 8s silence** and wait without input. | Repeats the question once after eight seconds, then leaves the mic ready. |
| Blocked mic | At OTP, tap **Simulate blocked mic**. Enter **1**, **2**, **3**, **4**, **5**, **6** on the pad, then tap **Continue**, **Yes, correct**, **5 December**, **Morning**, **Book appointment**. | Completes the booking with tap controls. For a real permission check, block the mic in Chrome when prompted. |
| Change an earlier answer | At review, type `department badlo`, `cardiology`, `Haan`. Then type `naam galat hai`, `Ramesh Kumar`, `Haan`. | Reopens only the requested field and returns to review each time. Booking waits for a separate confirmation. |
