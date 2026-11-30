"use strict";

const $ = id => document.getElementById(id);
const byStep = [["state", "hospital", "department"], patientFields, ["otp"], ["date", "slot"]];
const allFields = byStep.flat();
const stepTitles = ["Hospital & department", "Patient details", "Mobile verification", "Date & time"];
const stepDescriptions = [
  "Select the hospital and specialty for this visit.",
  "Enter the details of the person attending the appointment.",
  "Enter the six-digit code. Use 123456 for this demo.",
  "Choose an available date and time for your visit.",
];
const sizes = { age: 3, mobile: 10, aadhaar: 4, otp: 6 };
const micErrors = {
  "not-allowed": "Microphone access blocked. Check browser and device permissions.",
  "service-not-allowed": "The browser blocked its speech recognition service.",
  "audio-capture": "The browser could not capture audio. Check your input device.",
  network: "Could not reach the speech recognition service.",
  "local-unavailable": "The on-device speech pack could not start.",
  "language-not-supported": "Speech recognition is unavailable for this language. Try another language.",
  unsupported: "Voice input is unavailable in this browser. Try Chrome.",
  startup: "Could not start speech recognition.",
};
const digitLocales = {
  "hi-IN": "शून्य एक दो तीन चार पाँच छह सात आठ नौ",
  "ta-IN": "பூஜ்யம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது",
  "te-IN": "సున్నా ఒకటి రెండు మూడు నాలుగు అయిదు ఆరు ఏడు ఎనిమిది తొమ్మిది",
  "bn-IN": "শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়",
  "mr-IN": "शून्य एक दोन तीन चार पाच सहा सात आठ नऊ",
  "ml-IN": "പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒൻപത്",
};

let values = {};
let field = "location";
let pending = null;
let editing = false;
let suggestions = [];
let partialOtp = "";
let rejectedOtp = "";
let locale = "hi-IN";
let rate = 1;
let screen = 1;
let bookingId = "";
let failures = 0;
let manual = false;
let micError = null;
const localSpeechLanguages = new Set();
let localSpeechSetup = null;
let waiting = false;
let emptyRetries = 0;
let llmOn = false;
let sttOn = false;          // a speech key is set on the server: record audio and send it there instead of Chrome
let forceSummary = false;   // read the whole booking summary again on request
const m_repeat = r => r.intent === "repeat" || (r.intent === "unknown" && r.value === "repeat");        // set from /api/status; false means offline interpreter only
let prefill = {};         // details the user volunteered early, offered when we reach that question
const llmFields = ["location", "state", "hospital", "department", "confirmLocation", "name", "age", "gender", "date", "slot", "review", "chooseEdit"];
let timer;
let recognition;
let voiceTurn = false;
let speechVersion = 0;
let transcript = "";
let confidence = null;
let currentSpeech = "";
let expectedAIIMS = false;

function localized(key, spoken = false) {
  const column = spoken && locale === "hi-IN" ? "hiSpeech" : locale;
  return prompts[key][localeColumns.indexOf(column)];
}

function pair(caption, speech = caption) {
  return { caption, speech };
}

function message(key) {
  return pair(localized(key), localized(key, true));
}

function combine(...parts) {
  const entries = parts.map(part => typeof part === "string" ? pair(part) : part);
  return pair(entries.map(part => part.caption).filter(Boolean).join(" "), entries.map(part => part.speech).filter(Boolean).join(" "));
}

function speakable(text) {
  const hindi = locale === "hi-IN";
  return String(text)
    // "AIIMS" was spelled out letter by letter by Hindi voices.
    .replace(/AIIMS/g, hindi ? "एम्स" : "Aims")
    .replace(/IGIMS/g, "I G I M S")
    // Booking IDs: say "O P D" and the digits one by one.
    .replace(/OPD-(\d{4})-(\d+)/g, (_, year, id) => `O P D, ${year}, ${id.split("").join(" ")}`);
}

function speak(text) {
  text = speakable(text);
  const version = ++speechVersion;
  const nextTurn = () => {
    // Chrome reports the end of speech slightly before the audio finishes; wait so the mic doesn't record our own voice.
    if (voiceTurn && version === speechVersion && !micError && field !== "booked") {
      setTimeout(() => { if (version === speechVersion && !recognition) listen(); }, sttOn ? 600 : 0);
    }
  };
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    nextTurn();
    return;
  }
  speechSynthesis.cancel();
  const voices = speechSynthesis.getVoices();
  const matches = voices.filter(item => item.lang.toLowerCase().startsWith(locale.slice(0, 2)));
  const exactLocale = item => item.lang.toLowerCase() === locale.toLowerCase();
  const voice = matches.find(item => item.localService && exactLocale(item))
    || matches.find(item => item.localService) || matches.find(exactLocale) || matches[0];
  // Chrome's Hindi voice ("Google हिन्दी") is streamed from Google and stutters on long text,
  // so speak one sentence at a time; the mic opens after the last one.
  const parts = String(text).split(/(?<=[।.?!])\s+/u).map(part => part.trim()).filter(Boolean);
  if (!parts.length) return nextTurn();
  parts.forEach((part, index) => {
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.lang = locale;
    utterance.rate = rate;
    if (voice) utterance.voice = voice;
    const last = index === parts.length - 1;
    utterance.onend = () => { if (last) nextTurn(); };
    utterance.onerror = event => {
      if (last && !["canceled", "interrupted"].includes(event.error)) nextTurn();
    };
    speechSynthesis.speak(utterance);
  });
}

function readValue(key, value, spoken) {
  if (key === "department" && value === "Orthopaedics" && locale === "hi-IN") {
    return spoken ? "हड्डी का विभाग" : "haddi ka vibhag";
  }
  if (key === "slot") {
    const labels = value === "Morning"
      ? ["Subah", "सुबह", "Morning", "காலை", "ఉదయం", "সকাল", "सकाळ", "രാവിലെ"]
      : ["Dopahar", "दोपहर", "Afternoon", "மதியம்", "మధ్యాహ్నం", "দুপুর", "दुपार", "ഉച്ചയ്ക്ക്"];
    return labels[localeColumns.indexOf(spoken && locale === "hi-IN" ? "hiSpeech" : locale)];
  }
  if (key === "date") {
    const month = ["December", "दिसंबर", "December", "டிசம்பர்", "డిసెంబర్", "ডিসেম্বর", "डिसेंबर", "ഡിസംബർ"];
    return value.split(" ")[0] + " " + month[localeColumns.indexOf(spoken && locale === "hi-IN" ? "hiSpeech" : locale)];
  }
  if (["mobile", "aadhaar", "otp"].includes(key)) {
    const groups = key === "otp" ? (value.match(/.{1,2}/g) || []) : [value];
    const localeDigits = digitLocales[locale]?.split(" ");
    return groups.map(group => [...group].map(digit => spoken && localeDigits ? localeDigits[Number(digit)] : digit).join(" ")).join(", ");
  }
  return value;
}

function fieldReadback(key, value, withLabel = true) {
  const index = allFields.indexOf(key);
  const label = translatedFields[locale]?.[index] || fieldNames[key];
  const speechLabel = locale === "hi-IN" ? translatedFields.hiSpeech[index] : label;
  return pair(
    (withLabel ? label + " " : "") + readValue(key, value, false),
    (withLabel ? speechLabel + " " : "") + readValue(key, value, true),
  );
}

function locationReadback() {
  const name = values.hospital === "AIIMS New Delhi" && locale === "hi-IN" ? "AIIMS Delhi" : values.hospital;
  const department = fieldReadback("department", values.department, false);
  return pair(`${name}, ${department.caption}.`, `${name}, ${department.speech}।`);
}

function currentQuestion() {
  if (field === "location") return message("welcome");
  if (field === "chooseEdit") return message("edit");
  if (field === "review") return message("book");
  if (field === "booked") return combine(message("booked"), pair(bookingId, [...bookingId.replaceAll("-", "")].join(" ")));
  if (field === "confirmLocation") {
    return combine(locationReadback(), locale === "hi-IN" ? pair("Sahi hai?", "सही है?") : message("right"));
  }
  if (pending) {
    const entry = fieldReadback(field, pending.value);
    return combine(pair(entry.caption + ".", entry.speech + "."), message("right"));
  }
  if (suggestions.length) return combine(message("noMatch"), suggestions.join(", ") + ".");
  if (field === "hospital" && values.state && locale === "hi-IN") {
    // State already known: name its hospitals in the question instead of an open "which hospital?".
    const names = optionsFor("hospital").map(name => name.replace("AIIMS", "एम्स"));
    return pair(`${values.state} mein kaunsa aspatal? ${optionsFor("hospital").join(" ya ")}?`, `${values.state === "Delhi" ? "दिल्ली" : values.state === "Bihar" ? "बिहार" : "उत्तर प्रदेश"} में कौनसा अस्पताल? ${names.join(" या ")}?`);
  }
  if (field === "otp" && partialOtp) return message("moreOtp");
  if (["mobile", "aadhaar"].includes(field) && partialOtp) return combine([...partialOtp].join(" ") + ".", message("moreDigits"));
  return message(field);
}

function activeScreen() {
  const index = byStep.findIndex(fields => fields.includes(field));
  if (index >= 0) return index + 1;
  if (field === "booked") return 6;
  if (["review", "chooseEdit"].includes(field)) return 5;
  return 1;
}

function show(extra, { includeQuestion = !extra } = {}) {
  const previousScreen = screen;
  screen = activeScreen();
  let announcement = pair("");
  if (screen !== previousScreen) {
    if (screen <= 4) {
      const step = message("step");
      announcement = pair(step.caption.replace("{n}", screen), step.speech.replace("{n}", screen));
    }
    if (screen === 5) announcement = message("review");
  }
  const summary = screen === 5 && field === "review" && (screen !== previousScreen || forceSummary)
    ? combine(...allFields.filter(key => !["otp", "aadhaar"].includes(key)).map(key => {
      // OTP and Aadhaar stay on screen only; never read them aloud in the summary.
      const entry = fieldReadback(key, values[key]);
      return pair("", entry.speech + ".");
    }))
    : pair("");
  forceSummary = false;
  const output = combine(announcement, extra || "", summary, includeQuestion ? currentQuestion() : "");
  $("prompt").lang = locale === "hi-IN" ? "hi-Latn" : locale;
  $("prompt").textContent = output.caption;
  currentSpeech = output.speech;
  render();
  if (screen !== previousScreen) {
    // Keep the text box focused during a typed session.
    document.querySelector(".workspace").scrollIntoView({ block: "start" });
  }
  speak(currentSpeech);
}

function element(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "className") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value != null) node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function button(label, action, className = "secondary", attrs = {}) {
  return element("button", { type: "button", className, onClick: action, ...attrs }, label);
}

function optionsFor(key) {
  if (key === "state") return Object.keys(states);
  if (key === "hospital") {
    return hospitals.filter(item => !values.state || item.state === values.state).map(item => item.name);
  }
  if (key === "department") return Object.keys(departments);
  if (key === "gender") return Object.keys(genders);
  if (key === "slot") return Object.keys(slots);
  return [];
}

function markField(key) {
  return field === key || (field === "confirmLocation" && byStep[0].includes(key));
}

function checkmark() {
  return element("span", { className: "tick", role: "img", "aria-label": "Confirmed" }, "✓");
}

function tapAction(action) {
  return () => {
    stopListening();
    action();
    // Rendering replaces the portal's controls. Restore focus for keyboard users.
    if (document.activeElement === document.body) {
      ($("portal-content").querySelector("input:not([disabled]), select:not([disabled]), button:not([disabled]), a") || $("portal-title")).focus({ preventScroll: true });
    }
  };
}

function valueControl(key, value) {
  const id = "field-" + key;
  const label = element("label", { for: id }, fieldNames[key]);
  if (values[key] && field !== "confirmLocation" && !(field === key && editing)) label.append(checkmark());
  const choices = optionsFor(key);
  const enabled = !pending && (key === field || (field === "location" && key === "state"));
  const common = { id, autocomplete: "off", disabled: enabled ? null : "", "data-field": key };
  let control;
  if (choices.length) {
    control = element("select", {
      ...common,
      onChange: event => {
        if (!event.target.value) return;
        tapAction(() => takeValue(key, event.target.value))();
      },
    }, element("option", { value: "" }, "Select " + fieldNames[key].toLowerCase()));
    for (const choice of choices) control.append(element("option", { value: choice }, choice));
    control.value = value || "";
  } else {
    control = element("input", {
      ...common, type: "text", maxlength: sizes[key] || 80, inputmode: sizes[key] ? "numeric" : "text",
      placeholder: key === "aadhaar" ? "4 digits" : key === "otp" ? "6 digits" : "",
      value: value || "",
      onInput: event => {
        if (key === "otp") displayOtp(event.target.value.replace(/\D/g, ""));
      },
    });
  }
  return element("div", { className: "field" + (markField(key) ? " active" : "") }, label, control);
}

function displayOtp(value) {
  $("otp-boxes")?.querySelectorAll("span").forEach((span, index) => {
    span.textContent = value[index] || "–";
  });
}

function optionButton(key, value, index) {
  const pressed = value === values[key];
  const control = button(value, tapAction(() => takeValue(key, value)), key === "date" ? "option date-option" : "option", {
    "aria-pressed": String(pressed), disabled: (pending && field === key) || !markField(key) ? "" : null,
  });
  if (key === "date") control.prepend(element("span", {}, "Option " + (index + 1)));
  return control;
}

function renderStep() {
  const form = element("form", { autocomplete: "off", onSubmit: event => {
    event.preventDefault();
    const input = form.querySelector("input:not([disabled])");
    if (input?.value.trim()) tapAction(() => route(input.value, { source: "form", confidence: 1 }))();
  } });
  const grid = element("div", { className: "fields" });
  for (const key of byStep[screen - 1]) {
    if (key === "date" || key === "slot") continue;
    const value = pending && field === key ? pending.value : key === "otp" ? partialOtp || values.otp : values[key];
    grid.append(valueControl(key, value));
  }
  if (grid.childElementCount) form.append(grid);
  if (screen === 3) {
    const boxes = element("div", { id: "otp-boxes", className: "otp-boxes", "aria-hidden": "true" });
    for (let i = 0; i < 6; i++) boxes.append(element("span", {}, "–"));
    form.append(boxes);
  }
  if (screen === 4) {
    for (const [key, choices] of [["date", dates], ["slot", Object.keys(slots)]]) {
      form.append(element("div", { className: "option-row", role: "group", "aria-label": fieldNames[key] },
        ...choices.map((choice, index) => optionButton(key, choice, index))));
    }
  }
  if (pending || field === "confirmLocation") {
    form.append(element("div", { className: "portal-actions" },
      button("Try again", tapAction(reject)), button("Yes, correct", tapAction(accept), "primary")));
    if (field === "confirmLocation") form.append(element("div", { className: "option-row" },
      ...byStep[0].map(key => button("Change " + fieldNames[key].toLowerCase(), tapAction(() => edit(key))))));
  } else if (grid.querySelector("input:not([disabled])")) {
    form.append(element("div", { className: "portal-actions" }, element("button", { type: "submit", className: "primary" }, "Continue")));
  }
  return form;
}

function renderReview() {
  const list = element("dl", { className: "summary" });
  for (const key of allFields) {
    const value = values[key] ?? "—";
    const detail = element("dd", {}, value);
    if (field === "chooseEdit") detail.append(" ", button("Edit", tapAction(() => edit(key)), "secondary", {
      "aria-label": "Edit " + fieldNames[key].toLowerCase(),
    }));
    list.append(element("div", {}, element("dt", {}, fieldNames[key]), detail));
  }
  return element("div", {}, list, element("div", { className: "portal-actions" },
    button(field === "chooseEdit" ? "Back to review" : "Change an answer", tapAction(() => {
      setField(field === "review" ? "chooseEdit" : "review");
      show();
    })),
    button("Book appointment", tapAction(book), "primary", { disabled: field !== "review" ? "" : null }),
  ));
}

function renderBooked() {
  const sharedText = `VoiSeva demo booking ${bookingId}\n${values.hospital} · ${values.department}\n${values.date} 2026 · ${values.slot}`;
  return element("div", {},
    element("p", { className: "eyebrow" }, "BOOKING ID"),
    element("p", { className: "booking-id", role: "status" }, bookingId),
    element("p", {}, `${values.hospital} · ${values.department} · ${values.date} 2026 · ${values.slot}`),
    element("div", { className: "portal-actions" }, button("New booking", tapAction(reset)),
      element("a", { className: "button primary", href: "https://wa.me/?text=" + encodeURIComponent(sharedText), target: "_blank", rel: "noopener noreferrer" }, "Share on WhatsApp")),
  );
}

function appendFallback() {
  const panel = element("section", { id: "assist-controls", "aria-label": "Tap and keypad controls" });
  const key = field === "location" ? "state" : field;
  const visible = (manual || failures >= 2 || suggestions.length > 0) && !pending && screen <= 4 && field !== "confirmLocation";
  panel.hidden = !visible;
  $("tap").setAttribute("aria-expanded", String(visible));
  if (visible) {
    const choices = suggestions.length ? suggestions : optionsFor(key);
    if (choices.length) {
      panel.append(element("p", {}, suggestions.length ? "Suggested matches" : "Tap to choose " + fieldNames[key].toLowerCase()));
      panel.append(element("div", { className: "option-row" },
        ...choices.map(value => button(value, tapAction(() => takeValue(key, value)), "option"))));
    } else if (sizes[key]) {
      panel.append(element("p", {}, "Number pad"));
      const keys = element("div", { className: "keypad" });
      for (const digit of "123456789<0x") {
        const backspace = digit === "<";
        const clear = digit === "x";
        keys.append(button(backspace ? "⌫" : clear ? "Clear" : digit, () => {
          const input = $("field-" + key);
          input.value = clear ? "" : backspace ? input.value.slice(0, -1) : (input.value + digit).slice(0, sizes[key]);
          if (key === "otp") displayOtp(input.value);
        }, "secondary", { "aria-label": backspace ? "Delete last digit" : clear ? "Clear digits" : digit }));
      }
      panel.append(keys);
    } else {
      panel.append(element("p", {}, "Enter " + fieldNames[key].toLowerCase() + " above and tap Continue."));
    }
  }
  const previousPanel = $("assist-controls");
  if (previousPanel) previousPanel.replaceWith(panel);
  else $("portal-content").append(panel);
}

function render() {
  $("progress").textContent = `Step ${Math.min(screen, 4)} of 4`;
  [...$("steps").children].forEach((item, index) => {
    const complete = byStep[index].every(key => values[key]) && !(field === "confirmLocation" && index === 0);
    item.classList.toggle("complete", complete);
    if (Math.min(screen, 4) === index + 1 && screen !== 6) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
    item.firstElementChild.textContent = complete ? "✓" : index + 1;
  });
  $("portal-title").textContent = screen <= 4 ? stepTitles[screen - 1] : screen === 5 ? "Review appointment" : "Appointment booked";
  $("portal-description").textContent = screen <= 4 ? stepDescriptions[screen - 1] : screen === 5
    ? "Check the details before confirming your appointment."
    : "Your demo appointment is confirmed.";
  $("portal-content").replaceChildren(screen <= 4 ? renderStep() : screen === 5 ? renderReview() : renderBooked());
  appendFallback();
  if (screen === 3) displayOtp(pending?.value || partialOtp || rejectedOtp || values.otp || "");
  $("language").value = locale;
  $("mic").setAttribute("aria-disabled", String(micError === "unsupported" || screen === 6));
  $("tap").hidden = screen >= 5;
  updateVoiceStatus();
  updateCaptions();
}

function updateCaptions() {
  $("caption").hidden = !transcript;
  $("caption").textContent = transcript ? `Heard: “${transcript}”` : "";
  $("demo-transcript").textContent = transcript || "—";
  $("demo-language").textContent = languages[locale];
  $("confidence").textContent = confidence == null ? "—" : Math.round(confidence * 100) + "%";
}

function updateVoiceStatus() {
  const setup = localSpeechSetup?.language === locale ? localSpeechSetup : null;
  const setupButton = $("local-speech");
  setupButton.hidden = field === "booked" || !["available", "downloadable", "downloading"].includes(setup?.status);
  setupButton.textContent = setup?.status === "available" ? "Use on-device speech" : "Install on-device speech";
  if (field !== "booked" && setup?.message) {
    $("voice-status").textContent = setup.message;
    return;
  }
  $("voice-status").textContent = field !== "booked" && micError
    ? micErrors[micError] + (micError === "unsupported" ? "" : " Tap mic to retry.")
    : recognition ? "Listening…" : waiting ? "Waiting for speech…" : "Ready to help";
}

async function checkLocalSpeech() {
  const API = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (typeof API?.available !== "function" || typeof API.install !== "function" ||
      !("processLocally" in API.prototype)) return;
  const setup = { language: locale };
  localSpeechSetup = setup;
  try {
    setup.status = await API.available({ langs: [setup.language], processLocally: true });
  } catch {
    setup.status = "unavailable";
  }
  if (localSpeechSetup !== setup) return;
  if (setup.status === "unavailable") {
    setup.message = micErrors[micError] + " On-device speech is unavailable for " +
      languages[setup.language] + ". Try another language or use the form.";
  }
  updateVoiceStatus();
}

async function enableLocalSpeech() {
  const API = window.SpeechRecognition || window.webkitSpeechRecognition;
  const setup = localSpeechSetup;
  if (!setup || setup.language !== locale || !["available", "downloadable", "downloading"].includes(setup.status)) return;
  const needsInstall = setup.status !== "available";
  setup.status = "installing";
  setup.message = "Setting up on-device speech for " + languages[setup.language] + "…";
  updateVoiceStatus();
  let ready = !needsInstall;
  if (needsInstall) {
    try {
      ready = await API.install({ langs: [setup.language] });
    } catch {
      ready = false;
    }
  }
  if (localSpeechSetup !== setup) return;
  if (ready) {
    localSpeechLanguages.add(setup.language);
    setup.status = "ready";
    setup.message = "On-device speech is ready. Tap the mic to start.";
  } else {
    setup.status = "downloadable";
    setup.message = "Could not install on-device speech. Try again or use the form.";
  }
  updateVoiceStatus();
}

function setField(key, isEdit = false) {
  field = key;
  editing = isEdit;
  pending = null;
  suggestions = [];
  partialOtp = "";
  rejectedOtp = "";
  failures = 0;
}

function advance() {
  for (;;) {
    const next = allFields.find(key => !values[key]);
    setField(next || "review");
    const early = next && prefill[next];
    if (!early) return;
    delete prefill[next];
    if (next === "date" || next === "slot") { record(next, early); continue; }
    pending = { value: early };   // read it back for a quick "sahi?"
    return;
  }
}

function confirmLocationIfReady() {
  if (byStep[0].every(key => values[key]) && !values.name) setField("confirmLocation");
  else advance();
}

function record(key, value) {
  if (key === "state" && values.state && values.state !== value) delete values.hospital;
  if (key === "hospital") values.state = hospitals.find(item => item.name === value).state;
  if (key === "mobile" && values.mobile !== value) delete values.otp;
  values[key] = value;
}

function takeValue(key, value) {
  if (key === "location") key = "state";
  if (!value) return;
  failures = 0;
  suggestions = [];
  if (field === "location") setField("state");
  if (["state", "hospital", "department"].includes(key) && !editing && !values.name) {
    record(key, value);
    if (key === "state" && expectedAIIMS) {
      const match = hospitals.find(item => item.state === value && item.name.startsWith("AIIMS"));
      if (match) record("hospital", match.name);
      expectedAIIMS = false;
    }
    confirmLocationIfReady();
    show();
    return;
  }

  if (key === "date" || key === "slot") {
    record(key, value);
    advance();
    const echo = fieldReadback(key, value);
    show(pair(echo.caption + ".", echo.speech + "."), { includeQuestion: true });
    return;
  }

  if (key === "otp" && value !== "123456") {
    pending = null;
    partialOtp = "";
    rejectedOtp = value;
    const echo = fieldReadback(key, value, false);
    show(combine(pair(echo.caption + ".", echo.speech + "."), message("wrongOtp")));
    return;
  }
  pending = { value };
  show();
}

function accept() {
  if (field === "review") return book();
  if (field === "confirmLocation") {
    advance();
  } else if (pending) {
    record(field, pending.value);
    advance();
  } else {
    return show();
  }
  show();
}

function reject() {
  if (field === "review") {
    setField("chooseEdit");
  } else if (field === "confirmLocation") {
    // Keep the other location values available for a single-field correction.
    setField("hospital", true);
  } else {
    pending = null;
    suggestions = [];
    partialOtp = "";
    rejectedOtp = "";
    failures = 0;
  }
  show();
}

function edit(key) {
  if (field === "booked") return;
  setField(key, true);
  show();
}

function book() {
  if (field !== "review" || !allFields.every(key => values[key])) return;
  bookingId = "OPD-2026-" + (10000 + Math.floor(Math.random() * 90000));
  setField("booked");
  transcript = "";
  confidence = null;
  show();
}

function suggest(key, query) {
  const choices = key === "hospital"
    ? Object.fromEntries(hospitals.filter(item => !values.state || item.state === values.state).map(item => [item.name, item.aliases]))
    : departments;
  suggestions = nearest(query, choices);
  show();
}

function handleLocation(result) {
  for (const key of byStep[0]) if (result.values[key]) record(key, result.values[key]);
  expectedAIIMS = result.needsCity && result.needsAIIMS;
  if (result.needsCity) {
    setField("state");
    return show();
  }
  if (!values.hospital) {
    setField("hospital");
    if (values.state) return show();             // the question names that state's hospitals
    return suggest("hospital", result.query);
  }
  if (!values.department) {
    setField("department");
    if (/(doctor|specialist|department|vibhag|doktor|डॉक्टर|विभाग)/u.test(result.query)) return suggest("department", result.query);
    return show();
  }
  confirmLocationIfReady();
  show();
}

function tryDigit(result) {
  const key = field;
  const previous = pending?.value || partialOtp || (key === "otp" ? rejectedOtp : "") || values[key] || "";
  if (!["mobile", "aadhaar", "otp"].includes(key) || result.position < 0 || result.position >= previous.length) return show();
  const digits = [...previous];
  digits[result.position] = result.value;
  if (key === "otp" && digits.length < sizes[key]) {
    partialOtp = digits.join("");
    return show();
  }
  takeValue(key, digits.join(""));
}

function noise() {
  failures++;
  // Repeat the question, so the user knows what to answer instead of reciting everything.
  show(message("noise"), { includeQuestion: true });
}


const hospitalNames = () => hospitals.map(item => item.name);
function cleanHospital(name) {
  if (!name) return null;
  const bare = String(name).replace(/\s*\(.*\)\s*$/, "").trim();
  return hospitalNames().find(h => h.toLowerCase() === bare.toLowerCase()) || null;
}
function validFor(key, value) {
  if (value == null || value === "") return null;
  const v = String(value).trim();
  if (key === "hospital") return cleanHospital(v);
  if (key === "department") return Object.keys(departments).find(d => d.toLowerCase() === v.toLowerCase()) || null;
  if (key === "gender") return ["Male", "Female", "Other"].find(g => g.toLowerCase() === v.toLowerCase()) || null;
  if (key === "slot") return ["Morning", "Afternoon"].find(g => g.toLowerCase() === v.toLowerCase()) || null;
  if (key === "date") return dates.find(d => d.toLowerCase() === v.toLowerCase()) || null;
  if (key === "state") return Object.keys(states).find(d => d.toLowerCase() === v.toLowerCase()) || null;
  if (key === "age") return /^\d{1,3}$/.test(v) && Number(v) <= 120 ? String(Number(v)) : null;
  if (key === "name") return /\d/.test(v) || v.length > 60 ? null : v;
  return null;
}
async function askModel(text, confirming) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch("/api/interpret", {
      method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field, confirming, transcript: window.voisevaMaskNumbers ? window.voisevaMaskNumbers(window.voisevaNumberWords ? window.voisevaNumberWords(text) : text) : text,
        known: { state: values.state || null, hospital: values.hospital || null, department: values.department || null } }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; } finally { clearTimeout(timer); }
}
function fromModel(m, text) {
  if (!m || !m.intent) return null;
  for (const [k, v] of Object.entries(m.also || {})) {
    const ok = validFor(k, v);
    if (ok && !values[k] && k !== field) prefill[k] = ok;
  }
  if (m.intent === "yes" || m.intent === "no" || m.intent === "slow") return { intent: m.intent, locale };
  if (m.intent === "unknown" && m.value === "repeat") return { intent: "repeat", locale };
  if (m.intent === "edit" && fieldTerms[m.field]) return { intent: "edit", field: m.field, locale };
  if (field === "location" && (m.location || m.also)) {
    // The model sometimes puts hospital/department under "also" instead of "location": accept either.
    const loc = { ...(m.also || {}), ...Object.fromEntries(Object.entries(m.location || {}).filter(([, v]) => v)) };
    const values = { state: validFor("state", loc.state), hospital: cleanHospital(loc.hospital), department: validFor("department", loc.department) };
    if (values.hospital) values.state = hospitals.find(h => h.name === values.hospital).state;
    for (const k of Object.keys(values)) if (!values[k]) delete values[k];
    if (!Object.keys(values).length) return null;
    const aiims = /aiims|एम्स|आईएमएस|आइम्स/i.test(text);
    return { intent: "location", locale, values, needsCity: !values.state && aiims, needsAIIMS: aiims, query: normalize(text) };
  }
  if (m.intent === "value") {
    const key = field === "location" ? null : field;
    const v = key && validFor(key, m.value);
    if (v) return { intent: "value", value: v, locale };
  }
  return null;
}

async function route(raw, meta = {}) {
  emptyRetries = 0;
  if (field === "booked") return;
  stopListening();
  voiceTurn = meta.source === "speech";
  const text = String(raw ?? "").trim();
  transcript = text;
  confidence = meta.confidence ?? 1;
  // Chrome scores Hindi sentences low even when the words are right (and often reports 0 = unknown),
  // so only very low scores count as noise; the model judges everything else.
  const noisy = !text || (confidence > 0 && confidence < .3);
  let result = window.voisevaInterpreter(text, {
    field, locale, state: values.state, confirming: Boolean(pending) || ["confirmLocation", "review"].includes(field),
  });
  const confirmingNow = Boolean(pending) || ["confirmLocation", "review"].includes(field);
  // With a key, the model decides every reply; the word lists run only when no key is set.
  // The one exception is reading the digits of a mobile, Aadhaar or OTP: those never leave the page,
  // so they are parsed here, and the model only decides yes/no on the read-back (with digits masked).
  const numberField = ["mobile", "aadhaar", "otp"].includes(field);
  if (llmOn && !noisy && (llmFields.includes(field) || (numberField && confirmingNow))) {
    $("voice-status").textContent = "Samajh raha hoon…";
    const before = field;
    let m = await askModel(text, confirmingNow);
    if (!m && field === before) m = await askModel(text, confirmingNow);   // one retry on a timeout
    if (field !== before) return;               // the user moved on while we waited
    // Model unavailable (rate limit, outage, timeout): the offline interpreter's answer stands, so the booking never stalls.
    if (m) {
      const mr = fromModel(m, text);
      if (numberField) {
        // A single-digit fix ("teesra number 7 hai") is parsed here; everything else is the model's yes/no.
        if (result.intent !== "digit") result = mr && ["yes", "no"].includes(mr.intent) ? mr : { intent: "unknown", locale };
      } else {
        result = mr || { intent: "unknown", locale, query: normalize(text) };
      }
    }
  }
  if (noisy) return noise();
  if (Object.hasOwn(languages, result.locale)) locale = result.locale;
  if (result.intent === "slow") {
    rate = .72;
    return show();
  }
  if (m_repeat(result) && ["review", "chooseEdit"].includes(field)) { setField("review"); forceSummary = true; return show(); }
  if (field === "chooseEdit" && ["no", "yes"].includes(result.intent)) { setField("review"); forceSummary = true; return show(); }
  if (result.intent === "edit") return edit(result.field);
  if (result.intent === "digit") return tryDigit(result);
  if (result.intent === "yes") return accept();
  if (result.intent === "no") return reject();
  if (result.intent === "location") return handleLocation(result);
  if (result.intent === "city") {
    expectedAIIMS = true;
    setField("state");
    return show();
  }
  if (result.intent === "value") {
    let value = result.value;
    if (["mobile", "aadhaar", "otp"].includes(field)) {
      // Speech often arrives in chunks ("123" ... "4"): keep what we have and ask for the rest.
      if (value.length < sizes[field]) value = partialOtp + value;
      if (value.length > 0 && value.length < sizes[field]) {
        partialOtp = value;
        return show();
      }
    }
    if (["mobile", "aadhaar", "otp"].includes(field) && value.length !== sizes[field]) {
      partialOtp = "";
      return noise();
    }
    if (field === "age" && (!/^\d{1,3}$/.test(value) || Number(value) > 120)) return noise();
    return takeValue(field, value);
  }
  if (["department", "hospital"].includes(field) && !pending) return suggest(field, result.query || text);
  return noise();
}

function stopListening() {
  voiceTurn = false;
  clearTimeout(timer);
  waiting = false;
  if (recognition) {
    const session = recognition;
    recognition = null;
    session.abort();
  }
  $("mic").setAttribute("aria-pressed", "false");
  $("mic").setAttribute("aria-label", micError && micError !== "unsupported" ? "Retry microphone" : "Start listening");
}

function armSilence() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    // If speech was already heard, stop gracefully so it still gets processed.
    if (recognition && transcript) { recognition.stop(); return; }
    stopListening();
    show();
  }, 8000);
}

function blockMic(reason) {
  micError = reason;
  localSpeechSetup = null;
  stopListening();
  speechVersion++;
  window.speechSynthesis?.cancel();
  manual = true;
  $("mic").setAttribute("aria-disabled", String(reason === "unsupported"));
  updateVoiceStatus();
  appendFallback();
  if (["network", "local-unavailable"].includes(reason)) checkLocalSpeech();
}

function listen() {
  if (field === "booked" || micError === "unsupported") return;
  if (recognition) {
    // Second tap = "I'm done talking": stop() (not abort) so Chrome still delivers the final result.
    clearTimeout(timer);
    recognition.stop();
    $("voice-status").textContent = "Processing…";
    return;
  }
  if (sttOn) {
    if (micError) emptyRetries = 0;
    micError = null;
    return listenRecorded();
  }
  const API = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!API) return blockMic("unsupported");
  if (localSpeechSetup?.status === "installing") return;
  localSpeechSetup = null;
  if (micError) emptyRetries = 0;
  micError = null;
  speechVersion++;
  window.speechSynthesis?.cancel();
  let session;
  try {
    session = new API();
  } catch {
    return blockMic("startup");
  }
  session.lang = locale;
  const useLocalSpeech = localSpeechLanguages.has(locale);
  if (useLocalSpeech) session.processLocally = true;
  session.interimResults = true;
  session.maxAlternatives = 1;
  session.continuous = false;
  recognition = session;
  $("mic").setAttribute("aria-pressed", "true");
  $("mic").setAttribute("aria-label", "Stop listening");
  updateVoiceStatus();
  transcript = "";
  confidence = null;
  updateCaptions();
  let routed = false;
  let lastHeard = "";
  armSilence();

  session.onspeechstart = () => {
    if (recognition === session) armSilence();
  };
  session.onresult = event => {
    if (recognition !== session) return;
    const result = event.results[event.resultIndex];
    const heard = result[0].transcript;
    lastHeard = heard;
    if (result.isFinal) {
      routed = true;
      route(heard, { source: "speech", confidence: result[0].confidence });
    } else {
      armSilence();
      transcript = heard;
      updateCaptions();
      if (field === "otp" && !pending) {
        const interim = parseDigits(normalize(heard));
        displayOtp(interim.length >= 6 ? interim : partialOtp + interim);
      }
    }
  };
  session.onerror = event => {
    if (recognition !== session) return;
    if (useLocalSpeech && ["service-not-allowed", "language-not-supported", "network"].includes(event.error)) {
      blockMic("local-unavailable");
    } else if (Object.hasOwn(micErrors, event.error)) {
      blockMic(event.error);
    } else if (event.error !== "no-speech" && event.error !== "aborted") {
      stopListening();
      voiceTurn = true;
      noise();
    }
  };
  session.onend = () => {
    if (recognition !== session) return;
    recognition = null;
    clearTimeout(timer);
    if (!routed && lastHeard) {
      // Chrome ended without a final result; use the last interim transcript.
      routed = true;
      $("mic").setAttribute("aria-pressed", "false");
      $("mic").setAttribute("aria-label", "Start listening");
      route(lastHeard, { source: "speech", confidence: null });
      return;
    }
    $("mic").setAttribute("aria-pressed", "false");
    $("mic").setAttribute("aria-label", "Start listening");
    if (!routed && emptyRetries < 1 && !micError && field !== "booked") {
      // Nothing heard: listen once more automatically instead of leaving the mic off.
      emptyRetries++;
      listen();
      return;
    }
    waiting = false;
    if (!routed) $("voice-status").textContent = "Mic band hai. Mic dabaiye aur boliye.";
  };
  try {
    session.start();
  } catch {
    blockMic("startup");
  }
}

// Records one reply, stops after ~1.3 s of silence (or a second tap), and sends the clip to /api/stt.
// The mic is opened once and kept open: re-opening it every turn made macOS switch the audio device
// into voice-processing mode, which cut off the assistant's voice and clipped the user's first words.
let micStream = null, micAnalyser = null;
async function openMic() {
  if (micStream && micStream.getAudioTracks().some(track => track.readyState === "live")) return micStream;
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  micAnalyser = ctx.createAnalyser();
  micAnalyser.fftSize = 1024;
  ctx.createMediaStreamSource(micStream).connect(micAnalyser);
  return micStream;
}

async function listenRecorded() {
  speechVersion++;
  window.speechSynthesis?.cancel();
  let stream;
  try { stream = await openMic(); } catch (error) { return blockMic(error?.name === "NotAllowedError" ? "not-allowed" : "audio-capture"); }
  const rec = new MediaRecorder(stream);
  const chunks = [];
  let cancelled = false, heard = false;
  const analyser = micAnalyser;
  const buf = new Float32Array(analyser.fftSize);
  const started = performance.now();
  let lastLoud = started;
  const session = {
    stop() { if (rec.state !== "inactive") rec.stop(); },
    abort() { cancelled = true; this.stop(); },
  };
  recognition = session;
  $("mic").setAttribute("aria-pressed", "true");
  $("mic").setAttribute("aria-label", "Stop listening");
  $("voice-status").textContent = "Listening…";
  transcript = "";
  confidence = null;
  updateCaptions();
  const vad = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const x of buf) sum += x * x;
    const now = performance.now();
    if (Math.sqrt(sum / buf.length) > 0.02) {
      if (!heard) { heard = true; $("voice-status").textContent = "Sun raha hoon…"; }
      lastLoud = now;
    }
    if ((heard && now - lastLoud > 1300) || now - started > 25000 || (!heard && now - started > 8000)) session.stop();
  }, 100);
  rec.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  rec.onstop = async () => {
    clearInterval(vad);
    if (recognition === session) recognition = null;
    $("mic").setAttribute("aria-pressed", "false");
    $("mic").setAttribute("aria-label", "Start listening");
    if (cancelled) return;
    if (!heard) {
      if (emptyRetries < 1 && !micError && field !== "booked") { emptyRetries++; return listen(); }
      waiting = false;
      $("voice-status").textContent = "Mic band hai. Mic dabaiye aur boliye.";
      return;
    }
    $("voice-status").textContent = "Processing…";
    let text = "";
    try {
      const res = await fetch(`/api/stt?lang=${encodeURIComponent(locale)}`, { method: "POST", headers: { "Content-Type": rec.mimeType || "audio/webm" }, body: new Blob(chunks, { type: rec.mimeType || "audio/webm" }) });
      if (res.ok) text = (await res.json()).transcript || "";
    } catch {}
    if (!text.trim()) { voiceTurn = true; return noise(); }
    route(text, { source: "speech", confidence: 1 });
  };
  rec.start(250);
}

function reset() {
  stopListening();
  prefill = {};
  setField("location");
  values = {};
  locale = "hi-IN";
  rate = 1;
  bookingId = "";
  expectedAIIMS = false;
  transcript = "";
  confidence = null;
  manual = false;
  micError = null;
  localSpeechSetup = null;
  $("mic").setAttribute("aria-label", "Start listening");
  $("demo-input").value = "";
  show();
}

$("demo-toggle").addEventListener("click", event => {
  $("demo").hidden = !$("demo").hidden;
  event.currentTarget.setAttribute("aria-expanded", String(!$("demo").hidden));
  if (!$("demo").hidden) $("demo-input").focus();
});
$("demo-form").addEventListener("submit", event => {
  event.preventDefault();
  const input = $("demo-input");
  const text = input.value;
  input.value = "";
  route(text);
});
$("demo").addEventListener("click", event => {
  if (event.target.dataset.event === "noise") route("…", { confidence: .2 });
  if (event.target.dataset.event === "blocked" && field !== "booked") blockMic("not-allowed");
  if (event.target.dataset.event === "reset") reset();
  if (event.target.dataset.event === "silence" && field !== "booked") {
    stopListening();
    waiting = true;
    $("voice-status").textContent = "Waiting for speech…";
    armSilence();
  }
});
$("language").addEventListener("change", event => {
  stopListening();
  locale = event.target.value;
  localSpeechSetup = null;
  show();
  if (["network", "local-unavailable"].includes(micError)) checkLocalSpeech();
});
$("tap").addEventListener("click", () => {
  stopListening();
  manual = !manual;
  render();
  if ($("tap").getAttribute("aria-expanded") === "true") {
    $("assist-controls").scrollIntoView({ block: "nearest" });
    ($("assist-controls").querySelector("button") || $("portal-content").querySelector("input:not([disabled])"))?.focus({ preventScroll: true });
  }
});
$("repeat").addEventListener("click", () => {
  stopListening();
  updateVoiceStatus();
  speak(currentSpeech);
});
$("mic").addEventListener("click", listen);
$("local-speech").addEventListener("click", enableLocalSpeech);
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--dock", document.querySelector(".assistant").offsetHeight + "px");
}).observe(document.querySelector(".assistant"));

window.voiseva = { say: text => route(text), state: () => ({ field, values: { ...values }, prefill: { ...prefill }, llm: llmOn }) };
function showSttTag() {
  const tag = $("stt-tag");
  tag.hidden = false;
  tag.classList.toggle("sota", sttOn);
  tag.textContent = sttOn ? "Deepgram transcription" : "Chrome transcription (fallback) · set DEEPGRAM_API_KEY for SOTA transcription";
}
fetch("/api/status").then(r => r.ok ? r.json() : null).then(s => { llmOn = Boolean(s && s.llm); sttOn = Boolean(s && s.stt) && Boolean(window.MediaRecorder && navigator.mediaDevices); }).catch(() => {}).finally(showSttTag);
show();
