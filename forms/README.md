# Forms

Each government form VoiSeva can fill is one file in this folder. The app, the offline interpreter and the language-model instructions are all built from it.

| File | Form |
|---|---|
| `opd.js` | OPD appointment at a government hospital (the first form; has a little hospital-specific code in `hooks`) |
| `ration.js` | New ration card application (a plain form: copy this one to start) |

Open a form with `?form=<id>`, for example [localhost:8080/?form=ration](http://localhost:8080/?form=ration). The switcher in the page header lists every form.

## Add a form (about an hour)

1. Copy `ration.js` to `forms/<id>.js` and change `id`, `name`, `idPrefix`, `page`, `steps` and `fields`.
2. Add `<script src="forms/<id>.js" defer></script>` to `index.html`, next to the other forms.
3. Add `import "./forms/<id>.js";` to `core.mjs`, next to the other forms.
4. Run `node server.mjs`, open `localhost:8080/?form=<id>`, and fill the form once by typing (**Demo tools → Type instead of speaking**) and once by voice.

## What a form file sets

| Setting | What it does |
|---|---|
| `id`, `name` | The `?form=` value and the name in the switcher |
| `idPrefix` | Start of the reference number shown at the end, such as `RC-2026-` |
| `page` | Page text: title, heading, intro, review and done screens, button labels, `summary` (fields shown on the done screen), `symbol` (`"card"` for an ID-card picture instead of the hospital cross) |
| `opening.fields` | Fields the first, open question can answer all at once ("पटना में रहते हैं, पीला कार्ड चाहिए"). They are read back together for one "सही है?". `redo` is asked again after a "नहीं" |
| `steps` | The form's screens, in order: `title`, `short` (side list), `description`, `fields` |
| `prompts` | Replaces a shared message from `locales.js` for this form, such as `welcome`, `book`, `booked` or `review` |
| `fields` | One entry per field (below) |
| `model` | For the language model: `task` (what the assistant does), `submit` (the verb on the review screen), `hints` per field, `notes` and `examples` |
| `speak` | Pronunciation fixes for spoken output, such as `{ find: "AIIMS", hi: "एम्स", other: "Aims" }` |
| `hooks` | Optional code for behaviour no setting covers (see `opd.js`) |

### Fields

Every field has a `type`, an English `label`, a question `ask` and spoken `labels`, plus `terms` (the words that name the field when someone says "नाम बदलना है").

| Type | Use for | Extra settings |
|---|---|---|
| `choice` | One of a list | `options`: each value with the words people use for it. `parent` + `within`: a list that depends on another field (districts of a state). `fuzzy`: show the closest matches when unclear. `say`: how to read a value aloud. `askWithin`: question that names the options once the parent is known |
| `date` | One of a few dates | `options`, `month` (month names per language), `year` |
| `number` | Age, family size | `min`, `max` |
| `name` | A person's name | — |
| `text` | Anything else (an address) | — |
| `digits` | Mobile number, Aadhaar digits | `size`. Read on the device only; the model sees `[number]` |
| `otp` | The verification code | `size`, `verify` (the demo code), `resetBy` (cleared when that field changes) |

On any field: `quiet: true` keeps the value out of the spoken summary; `buttons: true` shows tap buttons; `direct: true` takes the answer without a "सही?" read-back.

Text in several languages (`ask`, `labels`, `say`, `prompts`) is an object keyed by `hi-IN` (Hindi caption in Roman script), `hiSpeech` (Hindi for the voice, in Devanagari), `en-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN` and `ml-IN`. A missing language falls back to English.
