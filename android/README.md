# Android prototype

VoiSeva starts on an animated map of India. Tap the microphone and say “Find a flight from Mumbai to Delhi tomorrow”. If the request leaves the mode of travel open, VoiSeva asks which one you want.

The app can parse these requests on the phone without a Groq key. The websites still need internet access.

- “Find a flight from Bombay to Delhi in two days”
- “Find a train from Mumbai Central to New Delhi tomorrow” (answer “MMCT” if asked)
- “Find a bus from Mumbai to Pune today”
- “Show the Medicine calendar for a new appointment at AIIMS New Delhi Main Hospital”

Local support covers simple English phrases, selected cities and stations, and a limited AIIMS calendar format. For other requests or unrecognized page controls, the app can use the configured planner, which remains subject to provider limits.

Flights default to IRCTC Air, trains to IRCTC, buses to IRCTC Bus, and hospital appointments to ORS. You can request IndiGo, Air India, MakeMyTrip flights, redBus, AbhiBus, or Practo by name. Tap the keyboard icon beside the microphone to type a request. The browser restricts navigation to supported providers and local demos. Unsupported requests get “I can’t help with that.” Tap **Home** in the browser to start another request.

The offline map uses simplified public-domain [Natural Earth country boundaries](https://www.naturalearthdata.com/about/terms-of-use/). Routes illustrate the request using an offline city list. No GPS permission is required.

## Build and run

Open this directory in Android Studio with JDK 17 or later, Android SDK 35, and Android SDK Build Tools 35.0.0. Run the `app` configuration on an API 26+ emulator or phone with an up-to-date Android System WebView. The build bundles the repo’s `site/` directory as the ORS demo.

From this directory, build a debug APK with `.\gradlew.bat :app:assembleDebug` on Windows or `sh ./gradlew :app:assembleDebug` on macOS or Linux. The APK is at `app/build/outputs/apk/debug/app-debug.apk`.

## Try a multi-page task

1. Say “Find a train from Mumbai Central to New Delhi tomorrow” or tap the keyboard icon and enter the request.
2. Answer any station or date questions. VoiSeva selects stations and a travel date on IRCTC.
3. Review the results before proceeding. To interrupt a task, tap **Stop** or touch the webpage.
4. Say or type “Read this page” and tap **Run** to hear the page title, headings, and a short excerpt when available. To interrupt a task, tap **Stop** or touch the webpage.

The browser agent uses visible controls in the main document. The same actions work on other sites when their controls are recognizable. This version understands chained search, click, and read requests in English and Hindi. It pauses when labels are ambiguous or when a step cannot be verified. Searches support standard GET forms and search regions with a recognizable button. Use the website directly for payments, confirmations, and controls the agent cannot identify.

## Online assistance

[Deploy the planner and build with its HTTPS URL](../planner/README.md). The app opens an anonymous session when needed. Users never enter credentials. Without a URL the app uses local commands only.

Online requests may send your goal, visible page text, controls and recent actions through the planner to Groq. Avoid sensitive data.

## Try both form demos

| Browser menu | Highlight | Fill |
| --- | --- | --- |
| **ORS demo** → **Register/Login** | `highlight Mobile Number` | `fill Mobile Number = 9000000000` |
| **Sample form** | `highlight Attendee name` | `fill Attendee name = Asha Rao` |

Enter each command in the **Command** field and select **Run**. The outline appears for three seconds. Commands match full field labels case-insensitively and accept a unique partial label. They target the current page's main document. Complete verification codes, CAPTCHAs, passwords, and final submission directly on the page.

## Try voice

1. Open **⋮ → Sample form**. Tap **Speak** and allow microphone access.
2. Say “Highlight attendee name” or “Fill attendee name with Asha Rao.” The transcript appears in the command box. The command runs automatically. The result appears on screen and is read aloud.
3. For Hindi, tap **⋮ → Voice language** and try “Attendee name में आशा राव भरें।” Use the label printed on the page. If recognition changes that label, type the corrected command and tap **Run**.

Voice uses the phone’s Android speech recognition service, which can require an internet connection depending on the provider. Typed commands work without a recognition service.

To check playback independently of the microphone and website, open **⋮ → Test speaker**. VoiSeva uses Android’s text-to-speech engine and prefers installed voices. If playback fails, the app shows a message below the result.

## Browser smoke test

After building the debug APK, run `python android/tests/default_sites.py flight --local` from the repo root and repeat with `train`, `bus`, and `hospital`. This uses the compiled Kotlin parser with Java, Python Playwright and Chrome. Set `KOTLIN_STDLIB` to your Kotlin standard library JAR if Gradle is outside `android/.gradle-user-home`. Omit `--local` to test Groq extraction with Node 20.6+ and a Groq key in the environment or root `.env`. The tests stop at search results or the ORS appointment calendar. Android speech input, WebView touch handling, and the native UI require device verification.

With Python and Playwright installed, run `python -m playwright install chromium` once. From the repo root, run `python android/tests/form_smoke.py` for the two bundled forms and `python android/tests/browser_agent_smoke.py` for the live multi-page task. The latter accepts `--channel chrome` to use an installed Chrome.

Run `gradlew.bat :app:testDebugUnitTest` from this directory on Windows, or `sh ./gradlew :app:testDebugUnitTest` on macOS or Linux, to test English, Hindi, and typed command parsing.
