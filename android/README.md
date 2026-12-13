# Android prototype

VoiSeva opens Google Search in its embedded browser. Enter a search query or an HTTPS address in the top bar. You can then give the agent a spoken or typed goal on that page.

## Build and run

Open this directory in Android Studio with JDK 17 or later, Android SDK 35, and Android SDK Build Tools 35.0.0. Run the `app` configuration on an API 26+ emulator or phone with an up-to-date Android System WebView. The build bundles the repo’s `site/` directory as the ORS demo.

From this directory, build a debug APK with `.\gradlew.bat :app:assembleDebug` on Windows or `sh ./gradlew :app:assembleDebug` on macOS or Linux. The APK is at `app/build/outputs/apk/debug/app-debug.apk`.

## Try a multi-page task

1. Open `www.gutenberg.org` in the top bar.
2. Tap **Speak** and say “Search for Pride and Prejudice, then open the first result, then click Read online.” You can type the same request in **Goal or command**.
3. Review the transcript and tap **Run** once. VoiSeva discovers the search control, follows the result, then finds the reading link on the next page.
4. Say or type “Read this page” and tap **Run** to hear the page title, headings, and a short excerpt when available. To interrupt a task, tap **Stop** or touch the webpage.

The browser agent uses visible controls in the main document. The same actions work on other sites when their controls are recognizable. This version understands chained search, click, and read requests in English and Hindi. It pauses when labels are ambiguous or when a step cannot be verified. Searches support standard GET forms and search regions with a recognizable button. Use the website directly for payments, confirmations, and controls the agent cannot identify.

## Use Groq directly on your phone

Install the APK, open **⋮ → AI planner**, enter your Groq API key, and tap **Connect**. If a relay address is displayed, select **Use Groq directly** first. The app holds the key in memory for the session. Enter it again after restarting the app.

Open a website, tap **Speak**, review your goal, and tap **Run**. The app sends Groq your goal, a snapshot of page text and controls, and recent actions over HTTPS. It can ask for missing details such as a departure date. Answer in the same command box and tap **Run** again. This mode requires internet access. The [relay](../planner/README.md) is optional.

## Try both form demos

| Browser menu | Highlight | Fill |
| --- | --- | --- |
| **ORS demo** → **Register/Login** | `highlight Mobile Number` | `fill Mobile Number = 9000000000` |
| **Sample form** | `highlight Attendee name` | `fill Attendee name = Asha Rao` |

Enter each command in the **Command** field and select **Run**. The outline appears for three seconds. Commands match full field labels case-insensitively and accept a unique partial label. They target the current page's main document. Complete verification codes, CAPTCHAs, passwords, and final submission directly on the page.

## Try voice

1. Open **⋮ → Sample form**. Tap **Speak** and allow microphone access.
2. Say “Highlight attendee name” or “Fill attendee name with Asha Rao.” The transcript appears in the command box. Review it and tap **Run**. The result appears on screen and is read aloud.
3. For Hindi, tap **⋮ → Voice language** and try “Attendee name में आशा राव भरें।” Use the label printed on the page. If recognition changes that label, edit the command before running it.

Voice uses the phone’s Android speech recognition service, which can require an internet connection depending on the provider. Typed commands work without a recognition service.

To check playback independently of the microphone and website, open **⋮ → Test speaker**. VoiSeva uses Android’s text-to-speech engine and prefers installed voices. If playback fails, the app shows a message below the result.

## Browser smoke test

With Python and Playwright installed, run `python -m playwright install chromium` once. From the repo root, run `python android/tests/form_smoke.py` for the two bundled forms and `python android/tests/browser_agent_smoke.py` for the live multi-page task. The latter accepts `--channel chrome` to use an installed Chrome.

Run `gradlew.bat :app:testDebugUnitTest` from this directory on Windows, or `sh ./gradlew :app:testDebugUnitTest` on macOS or Linux, to test English, Hindi, and typed command parsing.
