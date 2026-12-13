"use strict";

const $ = id => document.getElementById(id);
// The form comes from forms/*.js: ?form=ration picks forms/ration.js; the default is the OPD form.
const FORMS = globalThis.VOISEVA_FORMS || {};
const FORM = FORMS[new URLSearchParams(window.location.search).get("form")] || FORMS.opd || Object.values(FORMS)[0];
globalThis.VOISEVA_FORM = FORM;   // the offline interpreter reads it too
const F = FORM.fields;
const byStep = FORM.steps.map(step => step.fields);
const allFields = byStep.flat();
const stepCount = byStep.length;
const openingFields = FORM.opening?.fields || [];
const firstAfterOpening = allFields.find(key => !openingFields.includes(key));
const typeOf = key => F[key]?.type;
const isNumberField = key => ["digits", "otp"].includes(typeOf(key));   // read on the device only; never sent to a model
const otpField = allFields.find(key => typeOf(key) === "otp");
const sizeOf = key => F[key]?.size || (typeOf(key) === "number" ? String(F[key].max ?? 999).length : 0);
const optionNames = key => Array.isArray(F[key]?.options) ? F[key].options : Object.keys(F[key]?.options || {});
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
let field = "start";        // "start": the open first question; "confirmStart": its read-back
let pending = null;
let editing = false;
let suggestions = [];
let partialOtp = "";
let rejectedOtp = "";
let locale = "hi-IN";
let rate = 1;
let screen = 1;
let bookingId = "";
let bookedDate = "";
let originalBooking = null;
let turnVersion = 0;
const managesBooking = FORM.manageBooking;
const bookingCommands = {
  confirm: /^(?:yes (?:please )?book(?: (?:it|the appointment))?|(?:हाँ|हां) (?:अपॉइंटमेंट )?बुक कर (?:दो|दीजिए|दीजिये|दें)|(?:haan|han|ha) (?:appointment )?book kar (?:do|dijiye|dijie)|ஆம் முன்பதிவு செய்யுங்கள்|అవును బుక్ చేయండి|হ্যাঁ বুক করুন|हो बुक करा|അതെ ബുക്ക് ചെയ്യൂ)$/u,
  cancel: /^(?:(?:cancel|रद्द करें|रद्द कर दीजिए|रद्द कर दो|cancel kar do)(?: (?:my|the))?(?: (?:booking|appointment))?)$/u,
  confirmCancel: /^(?:yes cancel(?: (?:it|the appointment))?|(?:हाँ|हां) (?:अपॉइंटमेंट )?रद्द कर (?:दो|दीजिए|दीजिये|दें)|(?:haan|han|ha) cancel kar (?:do|dijiye))$/u,
  reschedule: /^(?:reschedule(?: (?:it|my appointment|the appointment))?|(?:अपॉइंटमेंट की )?तारी[ख़]+ बदल (?:दो|दीजिए|दीजिये)|(?:date|tareekh) badal (?:do|dijiye))$/u,
};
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
// Bad venue internet: after a failed model call, the offline interpreter answers for a minute instead of
// making every reply wait for a timeout; after two failed transcriptions, Chrome speech takes over.
let modelDownUntil = 0;
let sttFailures = 0;
const m_repeat = r => r.intent === "repeat" || (r.intent === "unknown" && r.value === "repeat");        // set from /api/status; false means offline interpreter only
let prefill = {};         // details the user volunteered early, offered when we reach that question
const llmFields = ["start", "confirmStart", "review", "chooseEdit", ...allFields.filter(key => !isNumberField(key))];
let timer;
let recognition;
let voiceTurn = false;
let speechVersion = 0;
let transcript = "";
let confidence = null;
let currentSpeech = "";

// Text in each language is either an array in localeColumns order or an object keyed by column.
function pickColumn(entry, column) {
  if (!entry) return undefined;
  return Array.isArray(entry) ? entry[localeColumns.indexOf(column)] : entry[column];
}

function localized(key, spoken = false) {
  const column = spoken && locale === "hi-IN" ? "hiSpeech" : locale;
  const entry = FORM.prompts?.[key] || F[key]?.ask || prompts[key];
  return pickColumn(entry, column) ?? pickColumn(entry, "en-IN");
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
  let out = String(text);
  // The form's pronunciations ("AIIMS" was spelled out letter by letter by Hindi voices).
  for (const rule of FORM.speak || []) out = out.replace(new RegExp(rule.find, "g"), hindi ? (rule.hi ?? rule.say) : (rule.other ?? rule.say));
  // Booking or application IDs: say the letters ("O P D") and the digits one by one.
  return out.replace(/\b([A-Z]{2,})-(\d{4})-(\d+)/g, (_, letters, year, id) => `${letters.split("").join(" ")}, ${year}, ${id.split("").join(" ")}`);
}

function speak(text) {
  text = speakable(text);
  const version = ++speechVersion;
  const nextTurn = () => {
    // Chrome reports the end of speech slightly before the audio finishes; wait so the mic doesn't record our own voice.
    if (voiceTurn && version === speechVersion && !micError && field !== "cancelled") {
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
  const f = F[key] || {};
  const column = spoken && locale === "hi-IN" ? "hiSpeech" : locale;
  // A value can have its own wording per language ("Orthopaedics" is "हड्डी का विभाग" in Hindi).
  const said = pickColumn(f.say?.[value], column);
  if (said) return said;
  if (f.type === "date" && FORM.schedule && (spoken || locale !== "hi-IN")) {
    const date = FORM.schedule().find(day => day.label === value)?.date;
    if (date) return new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", month: "long" }).format(date);
  }
  if (isNumberField(key)) {
    const groups = f.type === "otp" ? (value.match(/.{1,2}/g) || []) : [value];
    const localeDigits = digitLocales[locale]?.split(" ");
    return groups.map(group => [...group].map(digit => spoken && localeDigits ? localeDigits[Number(digit)] : digit).join(" ")).join(", ");
  }
  return value;
}

function fieldReadback(key, value, withLabel = true) {
  const labels = F[key]?.labels || {};
  const label = labels[locale] || F[key].label;
  const speechLabel = locale === "hi-IN" ? labels.hiSpeech || label : label;
  return pair(
    (withLabel ? label + " " : "") + readValue(key, value, false),
    (withLabel ? speechLabel + " " : "") + readValue(key, value, true),
  );
}

// The opening answers read back together; a value implied by another (the hospital's state) is left out.
function startReadback() {
  const shown = openingFields.filter(key => values[key] && !openingFields.some(other => F[other].parent === key && values[other]));
  const parts = shown.map(key => {
    const short = F[key].short?.[values[key]]?.[locale];
    return short ? pair(short) : fieldReadback(key, values[key], false);
  });
  return pair(parts.map(p => p.caption).join(", ") + ".", parts.map(p => p.speech).join(", ") + "।");
}

function currentQuestion() {
  if (field === "start") return message("welcome");
  if (field === "chooseEdit") return message("edit");
  if (field === "review" && originalBooking) return combine(
    pair("Confirm the reschedule.", locale === "hi-IN" ? "नई तारीख़ की पुष्टि कीजिए।" : "Confirm the reschedule."), message("book"));
  if (field === "review") return message("book");
  if (field === "cancelBooking") return pair(
    "Cancel this appointment? Say: Yes, cancel it.",
    locale === "hi-IN" ? "अपॉइंटमेंट रद्द करने के लिए बोलिए: हाँ, रद्द कर दीजिए।" : "To cancel, say: Yes, cancel it.",
  );
  if (field === "cancelled") return pair("Demo appointment cancelled.", locale === "hi-IN" ? "अपॉइंटमेंट रद्द हो गया।" : "Demo appointment cancelled.");
  if (field === "booked") {
    const receipt = combine(message("booked"), pair(bookingId, [...bookingId.replaceAll("-", "")].join(" ")));
    return managesBooking ? combine(receipt, pair("Say cancel or reschedule.",
      locale === "hi-IN" ? "रद्द करने या तारीख़ बदलने के लिए बोलिए।" : "Say cancel or reschedule.")) : receipt;
  }
  if (field === "date" && FORM.schedule) {
    const next = FORM.schedule().find(day => day.slots.length);
    const english = "Next available: " + next.label + ", " + next.slots[0].toLowerCase() + ". Which date?";
    const hindi = combine("पहली खाली तारीख़", fieldReadback("date", next.label, false), fieldReadback("slot", next.slots[0], false), "। कौन सी तारीख़ चाहिए?");
    return pair(english, locale === "hi-IN" ? hindi.speech : english);
  }
  if (field === "slot" && optionsFor("slot").length === 1 && !pending) {
    const slot = fieldReadback("slot", optionsFor("slot")[0], false);
    return pair(`One slot is available: ${slot.caption}.`, slot.speech + (locale === "hi-IN" ? " का समय खाली है।" : " is available."));
  }
  if (field === "confirmStart") {
    return combine(startReadback(), locale === "hi-IN" ? pair("Sahi hai?", "सही है?") : message("right"));
  }
  if (pending) {
    const entry = fieldReadback(field, pending.value);
    return combine(pair(entry.caption + ".", entry.speech + "."), message("right"));
  }
  if (F[field]?.choiceHelp) return choicePrompt(field);
  if (suggestions.length) return combine(message("noMatch"), suggestions.join(", ") + ".");
  const f = F[field];
  if (f?.askWithin && values[f.parent] && locale === "hi-IN") {
    // Parent already known (the state): name its options in the question instead of an open "which hospital?".
    const parent = values[f.parent];
    const parentSpeech = pickColumn(F[f.parent].say?.[parent], "hiSpeech") || parent;
    return pair(f.askWithin.caption.replace("{parent}", parent).replace("{options}", optionsFor(field).join(" ya ")),
      f.askWithin.speech.replace("{parent}", parentSpeech).replace("{options}", optionsFor(field).join(" या ")));
  }
  if (typeOf(field) === "otp" && partialOtp) return message("moreOtp");
  if (typeOf(field) === "digits" && partialOtp) return combine([...partialOtp].join(" ") + ".", message("moreDigits"));
  return message(field);
}

function activeScreen() {
  const index = byStep.findIndex(fields => fields.includes(field));
  if (index >= 0) return index + 1;
  if (["booked", "cancelBooking", "cancelled"].includes(field)) return stepCount + 2;
  if (["review", "chooseEdit"].includes(field)) return stepCount + 1;
  return 1;
}

function show(extra, { includeQuestion = !extra } = {}) {
  const previousScreen = screen;
  screen = activeScreen();
  let announcement = pair("");
  if (screen !== previousScreen) {
    if (screen <= stepCount) {
      const step = message("step");
      const fill = (text, total) => text.replace("{n}", screen).replace("{total}", total);
      // Hindi speech says the step count as a word ("चार में से चरण 2").
      announcement = pair(fill(step.caption, stepCount), fill(step.speech, locale === "hi-IN" ? hindiNativeNumbers[stepCount] : stepCount));
    }
    if (screen === stepCount + 1) announcement = message("review");
  }
  const summary = screen === stepCount + 1 && field === "review" && (screen !== previousScreen || forceSummary)
    ? combine(...allFields.filter(key => !F[key].quiet).map(key => {
      // "quiet" fields (OTP, Aadhaar) stay on screen only; never read them aloud in the summary.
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

// The choices for a field; a child field (hospital) shows only those of the chosen parent (state).
function optionsFor(key) {
  const f = F[key];
  if (!["choice", "date"].includes(f?.type)) return [];
  if (key === "slot" && FORM.schedule) return FORM.schedule().find(day => day.label === values.date)?.slots || [];
  const names = optionNames(key);
  return f.parent && values[f.parent] ? names.filter(name => f.within?.[name] === values[f.parent]) : names;
}

// Form metadata declares which choices require the user's own answer.
// Use the same order for the spoken options, the visible prompt and "the first one".
function guidedOptions(key) {
  const f = F[key];
  const scoped = f.parent && values[f.parent];
  const adapter = {
    capabilities: f.parent ? [f.parent] : [],
    discover: () => (suggestions.length ? suggestions : optionNames(key)).map(id => ({
      id, source: FORM.id + "." + key,
      attributes: f.parent ? { [f.parent]: f.within[id] } : {},
    })),
  };
  return VoiSevaDecision.plan(adapter, {
    constraints: scoped ? { [f.parent]: scoped } : {},
  }).options.map(row => row.id);
}

function explicitSelection(key, text) {
  const command = normalize(text);
  if (/[?？]/u.test(text) || /(?:^| )(?:not|no|नहीं|नही|nahi|nahin|what|why|which|क्या|क्यों|kaunsa|kya)(?: |$)/u.test(command)) return null;
  const matches = Object.entries(F[key].options).filter(([name, aliases]) =>
    [name, ...aliases].some(alias => contains(command, alias)));
  return matches.length === 1 ? matches[0][0] : null;
}

function choicePrompt(key, explain = false) {
  const options = guidedOptions(key);
  const help = F[key].choiceHelp;
  const intro = explain ? pair(help[locale] || help["en-IN"], locale === "hi-IN" ? help.hiSpeech : help["en-IN"])
    : suggestions.length ? message("noMatch") : message(key);
  const list = spoken => options.map((name, i) => (i + 1) + ". " + readValue(key, name, spoken)).join(", ");
  return combine(intro, pair(list(false), list(true)));
}

function markField(key) {
  return field === key || (field === "confirmStart" && openingFields.includes(key));
}

function checkmark() {
  return element("span", { className: "tick", role: "img", "aria-label": "Confirmed" }, "✓");
}

function tapAction(action) {
  return () => {
    stopListening();
    turnVersion++;
    action();
    // Rendering replaces the portal's controls. Restore focus for keyboard users.
    if (document.activeElement === document.body) {
      ($("portal-content").querySelector("input:not([disabled]), select:not([disabled]), button:not([disabled]), a") || $("portal-title")).focus({ preventScroll: true });
    }
  };
}

function valueControl(key, value) {
  const id = "field-" + key;
  const label = element("label", { for: id }, F[key].label);
  if (values[key] && field !== "confirmStart" && !(field === key && editing)) label.append(checkmark());
  const choices = optionsFor(key);
  const enabled = !pending && (key === field || (field === "start" && key === openingFields[0]));
  const common = { id, autocomplete: "off", disabled: enabled ? null : "", "data-field": key };
  let control;
  if (choices.length) {
    control = element("select", {
      ...common,
      onChange: event => {
        if (!event.target.value) return;
        tapAction(() => takeValue(key, event.target.value))();
      },
    }, element("option", { value: "" }, "Select " + F[key].label.toLowerCase()));
    for (const choice of choices) control.append(element("option", { value: choice }, choice));
    control.value = value || "";
  } else {
    control = element("input", {
      ...common, type: "text", maxlength: sizeOf(key) || (typeOf(key) === "text" ? 200 : 80), inputmode: sizeOf(key) ? "numeric" : "text",
      placeholder: F[key].placeholder || "",
      value: value || "",
      onInput: event => {
        if (typeOf(key) === "otp") displayOtp(event.target.value.replace(/\D/g, ""));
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
  const control = button(value, tapAction(() => takeValue(key, value)), typeOf(key) === "date" ? "option date-option" : "option", {
    "aria-pressed": String(pressed), disabled: (pending && field === key) || !markField(key) || !optionsFor(key).includes(value) ? "" : null,
  });
  if (typeOf(key) === "date") control.prepend(element("span", {},
    index < 0 ? "Unavailable" : index === 0 && FORM.schedule ? "Next available" : "Option " + (index + 1)));
  return control;
}

function renderStep() {
  const form = element("form", { autocomplete: "off", onSubmit: event => {
    event.preventDefault();
    const input = form.querySelector("input:not([disabled])");
    if (input?.value.trim()) tapAction(() => route(input.value, { source: "form", confidence: 1 }))();
  } });
  const grid = element("div", { className: "fields" });
  const stepFields = byStep[screen - 1];
  for (const key of stepFields) {
    if (F[key].buttons) continue;
    const value = pending && field === key ? pending.value : typeOf(key) === "otp" ? partialOtp || values[key] : values[key];
    grid.append(valueControl(key, value));
  }
  if (grid.childElementCount) form.append(grid);
  const otpHere = stepFields.find(key => typeOf(key) === "otp");
  if (otpHere) {
    const boxes = element("div", { id: "otp-boxes", className: "otp-boxes", "aria-hidden": "true" });
    for (let i = 0; i < sizeOf(otpHere); i++) boxes.append(element("span", {}, "–"));
    form.append(boxes);
  }
  // Fields shown as tap buttons (date, time slot).
  for (const key of stepFields.filter(key => F[key].buttons)) {
    const available = optionsFor(key);
    const shown = key === "date" && FORM.schedule ? FORM.schedule().map(day => day.label) : available;
    form.append(element("div", { className: "option-row", role: "group", "aria-label": F[key].label },
      ...shown.map(choice => optionButton(key, choice, available.indexOf(choice)))));

  }
  if (pending || field === "confirmStart") {
    form.append(element("div", { className: "portal-actions" },
      button("Try again", tapAction(reject)), button("Yes, correct", tapAction(accept), "primary")));
    if (field === "confirmStart") form.append(element("div", { className: "option-row" },
      ...openingFields.map(key => button("Change " + F[key].label.toLowerCase(), tapAction(() => edit(key))))));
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
    if (field === "chooseEdit" && (!originalBooking || ["date", "slot"].includes(key))) detail.append(" ", button("Edit", tapAction(() => edit(key)), "secondary", {
      "aria-label": "Edit " + F[key].label.toLowerCase(),
    }));
    list.append(element("div", {}, element("dt", {}, F[key].label), detail));
  }
  return element("div", {}, list, element("div", { className: "portal-actions" },
    button(field === "chooseEdit" ? "Back to review" : "Change an answer", tapAction(() => {
      setField(field === "review" ? "chooseEdit" : "review");
      show();
    })),
    button(originalBooking ? "Confirm reschedule" : FORM.page.submit, tapAction(book), "primary", { disabled: field !== "review" ? "" : null }),
  ));
}

function renderBooked() {
  if (field === "cancelled") return button(FORM.page.again, tapAction(reset), "primary");
  const shown = key => key === "date" && bookedDate ? bookedDate : values[key];
  const summary = (FORM.page.summary || []).filter(key => values[key]).map(shown).join(" · ");
  const sharedText = `${FORM.page.share} ${bookingId}\n${summary}`;
  return element("div", {},
    element("p", { className: "eyebrow" }, FORM.page.idLabel),
    element("p", { className: "booking-id", role: "status" }, bookingId),
    element("p", {}, summary),
    field === "cancelBooking"
      ? element("div", { className: "portal-actions" },
        button("Keep appointment", tapAction(keepBooking)), button("Yes, cancel appointment", tapAction(cancelAppointment), "primary"))
      : element("div", { className: "portal-actions" }, button(FORM.page.again, tapAction(reset)),
        ...(managesBooking ? [
          button("Reschedule", tapAction(reschedule)),
          button("Cancel appointment", tapAction(requestCancellation)),
        ] : []),
        element("a", { className: "button primary", href: "https://wa.me/?text=" + encodeURIComponent(sharedText), target: "_blank", rel: "noopener noreferrer" }, "Share on WhatsApp")),
  );
}

function appendFallback() {
  const panel = element("section", { id: "assist-controls", "aria-label": "Tap and keypad controls" });
  const key = field === "start" ? openingFields[0] || allFields[0] : field;
  const visible = (manual || failures >= 2 || suggestions.length > 0) && !pending && screen <= stepCount && field !== "confirmStart";
  panel.hidden = !visible;
  $("tap").setAttribute("aria-expanded", String(visible));
  if (visible) {
    const choices = suggestions.length ? suggestions : optionsFor(key);
    if (choices.length) {
      panel.append(element("p", {}, suggestions.length ? "Suggested matches" : "Tap to choose " + F[key].label.toLowerCase()));
      panel.append(element("div", { className: "option-row" },
        ...choices.map(value => button(value, tapAction(() => takeValue(key, value)), "option"))));
    } else if (sizeOf(key)) {
      panel.append(element("p", {}, "Number pad"));
      const keys = element("div", { className: "keypad" });
      for (const digit of "123456789<0x") {
        const backspace = digit === "<";
        const clear = digit === "x";
        keys.append(button(backspace ? "⌫" : clear ? "Clear" : digit, () => {
          const input = $("field-" + key);
          input.value = clear ? "" : backspace ? input.value.slice(0, -1) : (input.value + digit).slice(0, sizeOf(key));
          if (typeOf(key) === "otp") displayOtp(input.value);
        }, "secondary", { "aria-label": backspace ? "Delete last digit" : clear ? "Clear digits" : digit }));
      }
      panel.append(keys);
    } else {
      panel.append(element("p", {}, "Enter " + F[key].label.toLowerCase() + " above and tap Continue."));
    }
  }
  const previousPanel = $("assist-controls");
  if (previousPanel) previousPanel.replaceWith(panel);
  else $("portal-content").append(panel);
}

function render() {
  $("progress").textContent = `Step ${Math.min(screen, stepCount)} of ${stepCount}`;
  [...$("steps").children].forEach((item, index) => {
    const complete = byStep[index].every(key => values[key]) && !(field === "confirmStart" && byStep[index].some(key => openingFields.includes(key)));
    item.classList.toggle("complete", complete);
    if (Math.min(screen, stepCount) === index + 1 && screen !== stepCount + 2) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
    item.firstElementChild.textContent = complete ? "✓" : index + 1;
  });
  const review = screen === stepCount + 1, done = screen === stepCount + 2;
  $("portal-title").textContent = field === "cancelled" ? "Appointment cancelled" : field === "cancelBooking" ? "Cancel appointment?" : review ? FORM.page.reviewTitle : done ? FORM.page.doneTitle : FORM.steps[screen - 1].title;
  $("portal-description").textContent = field === "cancelled" ? "Your demo appointment is cancelled." : field === "cancelBooking" ? "Confirm that you want to cancel this demo appointment." : review ? FORM.page.reviewDescription : done ? FORM.page.doneDescription : FORM.steps[screen - 1].description;
  $("portal-content").replaceChildren(review ? renderReview() : done ? renderBooked() : renderStep());
  appendFallback();
  if (originalBooking) $("portal-content").append(button("Keep original appointment", tapAction(keepBooking)));
  if (otpField && byStep[screen - 1]?.includes(otpField)) displayOtp(pending?.value || partialOtp || rejectedOtp || values[otpField] || "");
  $("language").value = locale;
  $("mic").setAttribute("aria-disabled", String(micError === "unsupported" || (done && (!managesBooking || field === "cancelled"))));
  $("tap").hidden = screen > stepCount;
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

function updateModelStatus(message) {
  const status = $("model-status");
  status.hidden = false;
  status.textContent = message;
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
  turnVersion++;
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
    if (FORM.schedule && ["date", "slot"].includes(next) && !optionsFor(next).includes(early)) return;
    if (F[next].direct) { record(next, early); continue; }
    pending = { value: early };   // read it back for a quick "sahi?"
    return;
  }
}

// After the opening answers are complete, read them back together once.
function confirmStartIfReady() {
  if (openingFields.length && openingFields.every(key => values[key]) && !values[firstAfterOpening]) setField("confirmStart");
  else advance();
}

function record(key, value) {
  for (const [other, f] of Object.entries(F)) {
    // A new parent value (state) clears its child (hospital); a new mobile number clears the OTP.
    if (f.parent === key && values[key] && values[key] !== value) delete values[other];
    if (f.resetBy === key && values[key] !== value) delete values[other];
  }
  // A child value names its parent: the hospital gives the state.
  if (F[key]?.parent && F[key].within?.[value]) values[F[key].parent] = F[key].within[value];
  values[key] = value;
}

function takeValue(key, value) {
  if (key === "start") key = openingFields[0];
  if (!value) return;
  if (F[key]?.choiceHelp && !optionsFor(key).includes(value)) return show(choicePrompt(key, true));
  if (FORM.schedule && ["date", "slot"].includes(key) && !optionsFor(key).includes(value)) {
    if (key === "slot" && !optionsFor("slot").length) {
      delete values.date;
      delete values.slot;
      setField("date");
    }
    return show(pair("That slot is unavailable. Choose an available date or time.",
      locale === "hi-IN" ? "यह समय उपलब्ध नहीं है। कोई खाली तारीख़ या समय चुनिए।" : "That slot is unavailable. Choose an available date or time."), { includeQuestion: true });
  }
  failures = 0;
  suggestions = [];
  if (field === "start") setField(openingFields[0]);
  if (openingFields.includes(key) && !editing && !values[firstAfterOpening]) {
    record(key, value);
    FORM.hooks?.taken?.(key, value, app);
    confirmStartIfReady();
    show();
    return;
  }

  if (F[key].direct) {
    record(key, value);
    advance();
    const echo = fieldReadback(key, value);
    show(pair(echo.caption + ".", echo.speech + "."), { includeQuestion: true });
    return;
  }

  if (typeOf(key) === "otp" && F[key].verify && value !== F[key].verify) {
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
  if (field === "review") return managesBooking ? show() : book();
  if (field === "confirmStart") {
    advance();
  } else if (pending) {
    if (FORM.schedule && field === "slot" && !optionsFor(field).includes(pending.value)) {
      const unavailable = pending.value;
      pending = null;
      return takeValue(field, unavailable);
    }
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
  } else if (field === "confirmStart") {
    // Keep the other opening values available for a single-field correction.
    setField(FORM.opening.redo || openingFields[0], true);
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
  if (field === "booked" || originalBooking && !["date", "slot"].includes(key)) return;
  setField(key, true);
  show();
}

function book() {
  if (field !== "review" || !allFields.every(key => values[key])) return;
  const day = FORM.schedule?.().find(day => day.label === values.date);
  if (FORM.schedule && !day?.slots.includes(values.slot)) {
    delete values.slot;
    if (!optionsFor("slot").length) delete values.date;
    advance();
    return show(pair("That time is no longer available."), { includeQuestion: true });
  }
  if (!originalBooking) {
    const year = FORM.schedule?.()[1].date.getUTCFullYear();
    bookingId = FORM.idPrefix + (year ? `${year}-` : "") + (10000 + Math.floor(Math.random() * 90000));
  }
  bookedDate = day ? `${values.date} ${day.date.getUTCFullYear()}` : "";
  originalBooking = null;
  setField("booked");
  transcript = "";
  confidence = null;
  show();
}

function reschedule() {
  if (field !== "booked") return;
  originalBooking = { ...values };
  prefill = {};
  delete values.date;
  delete values.slot;
  setField("date");
  show();
}

function keepBooking() {
  if (originalBooking) values = originalBooking;
  originalBooking = null;
  setField("booked");
  show();
}

function requestCancellation() {
  setField("cancelBooking");
  show();
}

function cancelAppointment() {
  if (field !== "cancelBooking") return;
  values = {};
  bookingId = "";
  bookedDate = "";
  setField("cancelled");
  show();
}

// The closest options to an unclear answer, shown on screen.
function suggest(key, query) {
  suggestions = nearest(query, Object.fromEntries(optionsFor(key).map(name => [name, F[key].options[name] || []])));
  show();
}

// What a form's hooks may use (forms/opd.js).
const app = { get values() { return values; }, record, setField, show, suggest, confirmStartIfReady };

// The opening reply: record what it answered, then ask the first opening field still missing.
function handleStart(result) {
  if (FORM.hooks?.start) return FORM.hooks.start(result, app);
  for (const key of openingFields) if (result.values[key]) record(key, result.values[key]);
  const missing = openingFields.find(key => !values[key]);
  if (missing) {
    setField(missing);
    return show();
  }
  confirmStartIfReady();
  show();
}

function tryDigit(result) {
  const key = field;
  const previous = pending?.value || partialOtp || (typeOf(key) === "otp" ? rejectedOtp : "") || values[key] || "";
  if (!isNumberField(key) || result.position < 0 || result.position >= previous.length) return show();
  const digits = [...previous];
  digits[result.position] = result.value;
  if (typeOf(key) === "otp" && digits.length < sizeOf(key)) {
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


// A model answer is used only if it is a valid value for the field (an option, a number in range, a name).
function validFor(key, value) {
  if (value == null || value === "") return null;
  const v = String(value).trim();
  const f = F[key];
  if (!f) return null;
  if (f.type === "choice" || f.type === "date") {
    // Exact option, or without a bracketed note on either side ("AIIMS Patna (Bihar)", "Antyodaya (AAY)" said as "Antyodaya").
    const plain = s => s.toLowerCase().replace(/[‐-―−]/g, "-").replace(/\s+/g, " ").trim();
    const bare = s => plain(s.replace(/\s*\(.*\)\s*$/, ""));
    const names = optionsFor(key);
    return names.find(name => plain(name) === plain(v)) || names.find(name => bare(name) === bare(v)) || null;
  }
  if (f.type === "number") return /^\d{1,3}$/.test(v) && Number(v) <= (f.max ?? 999) && Number(v) >= (f.min ?? 0) ? String(Number(v)) : null;
  if (f.type === "name") return /\d/.test(v) || v.length > 60 ? null : v;
  if (f.type === "text") return v.slice(0, 200);
  return null;
}
async function askModel(text, confirming) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch("/api/interpret", {
      method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field, confirming, recovering: Boolean(modelDownUntil), transcript: window.voisevaMaskNumbers ? window.voisevaMaskNumbers(window.voisevaNumberWords ? window.voisevaNumberWords(text) : text) : text,
        form: FORM.id, known: Object.fromEntries(openingFields.map(key => [key, values[key] || null])) }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; } finally { clearTimeout(timer); }
}
function fromModel(m, text) {
  if (!m || !m.intent) return null;
  const supported = (key, value) => {
    const valid = validFor(key, value);
    if (F[key]?.explicitChoice && explicitSelection(key, text) !== valid) return null;
    return valid;
  };
  for (const [k, v] of Object.entries(m.also || {})) {
    const ok = supported(k, v);
    if (ok && !values[k] && k !== field) prefill[k] = ok;
  }
  if (m.intent === "yes" || m.intent === "no" || m.intent === "slow") return { intent: m.intent, locale };
  if (m.intent === "unknown" && m.value === "repeat") return { intent: "repeat", locale };
  if (m.intent === "edit" && F[m.field]?.terms) return { intent: "edit", field: m.field, locale };
  if (field === "start" && (m.opening || m.also)) {
    // The model sometimes puts opening values under "also" instead of "opening": accept either.
    const said = { ...(m.also || {}), ...Object.fromEntries(Object.entries(m.opening || {}).filter(([, v]) => v)) };
    const found = {};
    for (const key of openingFields) {
      const ok = supported(key, said[key]);
      if (ok) found[key] = ok;
    }
    for (const key of openingFields) if (found[key] && F[key].within?.[found[key]]) found[F[key].parent] = F[key].within[found[key]];
    if (!Object.keys(found).length) return null;
    return { intent: "start", locale, values: found, ...(FORM.hooks?.fromModel?.(found, text) || {}), query: normalize(text) };
  }
  if (m.intent === "value") {
    const key = field === "start" ? null : field;
    const v = key && supported(key, m.value);
    if (v) return { intent: "value", value: v, locale };
  }
  return null;
}

async function route(raw, meta = {}) {
  emptyRetries = 0;
  if (field === "cancelled" || (field === "booked" && !managesBooking)) return;
  const turn = ++turnVersion;
  stopListening();
  voiceTurn = meta.source === "speech";
  const text = String(raw ?? "").trim();
  transcript = text;
  confidence = meta.confidence ?? 1;
  // Chrome scores Hindi sentences low even when the words are right (and often reports 0 = unknown),
  // so only very low scores count as noise; the model judges everything else.
  const noisy = !text || (confidence > 0 && confidence < .3);
  let result = window.voisevaInterpreter(text, {
    field, locale, state: values.state, form: FORM, confirming: Boolean(pending) || ["confirmStart", "review"].includes(field),
  });
  if (noisy) return noise();
  const command = normalize(text);
  if (!pending && !originalBooking && !["booked","cancelBooking","cancelled"].includes(field)) {
    const editable = allFields.filter(k => F[k].direct && F[k].terms && values[k] && !isNumberField(k) && k !== "date");
    const previous = allFields[allFields.indexOf(field) - 1];
    const fix = VoiSevaDecision.correction(text, Object.fromEntries(editable.map(k => [k,F[k].terms])),
      editable.includes(previous) ? previous : undefined);
    if (fix) {
      const value = fix.value && validFor(fix.field, fix.value);
      return value ? takeValue(fix.field, value) : edit(fix.field);
    }
  }
  if (!pending && FORM.prompts?.personalAnswer && typeOf(field) === "name"
      && (VoiSevaDecision.intent(command) || VoiSevaDecision.resolve(command, [1, 2, 3]))) {
    return show(message("personalAnswer"), { includeQuestion: true });
  }
  if (!pending && (F[field]?.choiceHelp || field === "start" && F[openingFields[0]]?.choiceHelp)) {
    const intent = VoiSevaDecision.intent(command);
    const ordinal = VoiSevaDecision.resolve(command, [1, 2, 3]);
    if (field !== "start" && ordinal) {
      const option = guidedOptions(field)[ordinal - 1];
      return option ? takeValue(field, option) : show(choicePrompt(field, true));
    }
    if (field === "start" && result.intent === "start") {
      for (const key of openingFields) if (F[key].explicitChoice && !explicitSelection(key, text)) delete result.values[key];
    }
    if (F[field]?.explicitChoice && result.intent === "value" && !explicitSelection(field, text)) return show(choicePrompt(field, true));
    if (intent || ordinal || /^(?:what are my options|show options|which one|क्या अंतर है|फर्क क्या है)$/u.test(command)) {
      if (field === "start") setField(openingFields[0]);
      return show(choicePrompt(field, true));
    }
  }
  if (managesBooking) {
    if (originalBooking && /^(?:keep original(?: appointment)?|पुरानी बुकिंग रखिए)$/u.test(command)) return keepBooking();
    if (field === "booked") {
      if (bookingCommands.cancel.test(command)) return requestCancellation();
      if (bookingCommands.reschedule.test(command)) return reschedule();
      return show();
    }
    if (field === "cancelBooking") {
      if (bookingCommands.confirmCancel.test(command)) return cancelAppointment();
      if (/^(?:no|नहीं|nahi|keep appointment)$/u.test(command)) return keepBooking();
      return show();
    }
    if (field === "review" && bookingCommands.confirm.test(command)) return book();
  }
  const confirmingNow = Boolean(pending) || ["confirmStart", "review"].includes(field);
  // With a key, the model decides every reply; the word lists run only when no key is set.
  // The one exception is reading the digits of a mobile, Aadhaar or OTP: those never leave the page,
  // so they are parsed here, and the model only decides yes/no on the read-back (with digits masked).
  const numberField = isNumberField(field);
  const localSelection = FORM.schedule && (["date", "slot"].includes(field) || field === "review" && result.intent === "yes");
  if (llmOn && Date.now() > modelDownUntil && !localSelection && (llmFields.includes(field) || (numberField && confirmingNow))) {
    $("voice-status").textContent = "Understanding your reply…";
    const m = await askModel(text, confirmingNow);
    if (turn !== turnVersion) return;
    if (!m) {
      modelDownUntil = Date.now() + 60000;
      updateModelStatus("Connection interrupted. Continuing with offline understanding.");
    } else if (modelDownUntil) {
      modelDownUntil = 0;
      updateModelStatus("Connection restored. Online understanding is back.");
    }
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
  if (result.intent === "start") return handleStart(result);
  if (FORM.hooks?.intent?.(result, app)) return;
  if (result.intent === "unavailable") {
    return show(pair("That date is unavailable. Choose one of the available dates.",
      locale === "hi-IN" ? "यह तारीख़ उपलब्ध नहीं है। दिखाई गई खाली तारीख़ चुनिए।" : "That date is unavailable. Choose one of the available dates."), { includeQuestion: true });
  }
  if (result.intent === "value") {
    let value = result.value;
    if (numberField) {
      // Speech often arrives in chunks ("123" ... "4"): keep what we have and ask for the rest.
      if (value.length < sizeOf(field)) value = partialOtp + value;
      if (value.length > 0 && value.length < sizeOf(field)) {
        partialOtp = value;
        return show();
      }
    }
    if (numberField && value.length !== sizeOf(field)) {
      partialOtp = "";
      return noise();
    }
    if (typeOf(field) === "number" && (!/^\d{1,3}$/.test(value) || Number(value) > (F[field].max ?? 999))) return noise();
    return takeValue(field, value);
  }
  if (F[field]?.choiceHelp && !pending && !F[field].fuzzy) return show(choicePrompt(field, true));
  if (F[field]?.fuzzy && !pending) return suggest(field, result.query || text);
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
  if (field === "cancelled" || field === "booked" && !managesBooking || micError === "unsupported") return;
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
      if (typeOf(field) === "otp" && !pending) {
        const interim = parseDigits(normalize(heard));
        displayOtp(interim.length >= sizeOf(field) ? interim : partialOtp + interim);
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
    let text = "", failed = false;
    try {
      const res = await fetch(`/api/stt?lang=${encodeURIComponent(locale)}`, { method: "POST", headers: { "Content-Type": rec.mimeType || "audio/webm" }, body: new Blob(chunks, { type: rec.mimeType || "audio/webm" }) });
      if (res.ok) text = (await res.json()).transcript || "";
      else failed = true;
    } catch { failed = true; }
    sttFailures = failed ? sttFailures + 1 : 0;
    if (sttFailures >= 2 && (window.SpeechRecognition || window.webkitSpeechRecognition)) {
      // Deepgram is unreachable: switch to Chrome's recogniser for the rest of the session.
      sttOn = false;
      showSttTag("Chrome transcription (Deepgram unreachable)");
    }
    if (!text.trim()) { voiceTurn = true; return noise(); }
    route(text, { source: "speech", confidence: 1 });
  };
  rec.start(250);
}

function reset() {
  stopListening();
  prefill = {};
  setField("start");
  values = {};
  locale = "hi-IN";
  rate = 1;
  bookingId = "";
  bookedDate = "";
  originalBooking = null;
  FORM.hooks?.reset?.();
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

// Page text, step list and the form switcher come from the form file.
function setUpPage() {
  const page = FORM.page;
  document.title = page.title;
  $("page-eyebrow").replaceChildren(element("span"), " " + page.eyebrow);
  $("page-heading").innerHTML = page.heading + "<span>.</span>";   // the form file is ours, not user input
  $("page-intro").textContent = page.intro;
  document.querySelector(".illustration .cross").classList.toggle("card", page.symbol === "card");
  $("form-eyebrow").textContent = page.formEyebrow;
  $("demo-input").placeholder = page.typeHint || "";
  $("steps").replaceChildren(...FORM.steps.map((step, index) =>
    element("li", {}, element("span", {}, String(index + 1)), element("div", {}, step.title, element("small", {}, step.short || "")))));
  const choice = $("form-choice");
  choice.replaceChildren(...Object.values(FORMS).map(form => element("option", { value: form.id }, form.name)));
  choice.value = FORM.id;
  choice.hidden = Object.keys(FORMS).length < 2;
  choice.addEventListener("change", () => { window.location.search = "?form=" + encodeURIComponent(choice.value); });
}
setUpPage();

window.voiseva = { say: text => route(text), state: () => ({ form: FORM.id, field, values: { ...values }, prefill: { ...prefill }, llm: llmOn }) };
function showSttTag(note) {
  const tag = $("stt-tag");
  tag.hidden = false;
  tag.classList.toggle("sota", sttOn);
  tag.textContent = note || (sttOn ? "Deepgram transcription" : "Chrome transcription (fallback) · set DEEPGRAM_API_KEY for SOTA transcription");
}
fetch("/api/status").then(r => r.ok ? r.json() : null).then(s => { llmOn = Boolean(s && s.llm); sttOn = Boolean(s && s.stt) && Boolean(window.MediaRecorder && navigator.mediaDevices); }).catch(() => {}).finally(showSttTag);
show();
