"use strict";

const hospitals = [
  { name: "AIIMS New Delhi", state: "Delhi", aliases: ["aiims new delhi", "aiims delhi", "aims delhi", "एम्स दिल्ली", "दिल्ली एम्स", "எய்ம்ஸ் டெல்லி", "ডিল্লি এইমস", "দিল্লি এইমস"] },
  { name: "Safdarjung", state: "Delhi", aliases: ["safdarjung", "safdarjang", "सफदरजंग", "सफ़दरजंग"] },
  { name: "AIIMS Patna", state: "Bihar", aliases: ["aiims patna", "aims patna", "एम्स पटना", "पटना एम्स"] },
  { name: "IGIMS Patna", state: "Bihar", aliases: ["igims patna", "igims", "आईजीआईएमएस"] },
  { name: "KGMU Lucknow", state: "Uttar Pradesh", aliases: ["kgmu lucknow", "kgmu", "केजीएमयू", "king george"] },
  { name: "SGPGI Lucknow", state: "Uttar Pradesh", aliases: ["sgpgi lucknow", "sgpgi", "एसजीपीजीआई", "sanjay gandhi"] },
];

const states = {
  Delhi: ["delhi", "dilli", "दिल्ली", "டெல்லி", "দিল্লি"],
  Bihar: ["bihar", "patna", "बिहार", "पटना", "பாட்னா", "পাটনা"],
  "Uttar Pradesh": ["uttar pradesh", "up", "lucknow", "lakhnau", "उत्तर प्रदेश", "लखनऊ", "லக்னோ", "লখনউ"],
};

const departments = {
  "General Medicine": ["general medicine", "general physician", "fever", "bukhar", "बुखार", "जनरल मेडिसिन", "जनरल", "फीवर", "बुखार का डॉक्टर", "जनरल फिजिशियन"],
  Orthopaedics: ["orthopaedics", "orthopedics", "orthopedic", "orthopaedic", "haddi", "hadi", "bone", "bone doctor", "हड्डी", "हडी", "हड्डी का डॉक्टर", "ऑर्थोपेडिक", "आर्थोपेडिक", "ऑर्थो", "ओर्थोपेडिक", "बोन", "बोन डॉक्टर", "हड्डियों", "எலும்பு", "হাড়", "হাড়"],
  Cardiology: ["cardiology", "cardiac", "heart", "dil", "दिल", "हार्ट", "कार्डियोलॉजी", "दिल का डॉक्टर", "হৃদরোগ", "இதயம்"],
  ENT: ["ent", "kaan", "ear", "gala", "naak", "कान", "गला", "नाक", "ईएनटी", "गले", "कान नाक गला"],
  Eye: ["eye", "ophthalmology", "aankh", "ankh", "आंख", "आँख", "आई", "आंखों", "आँखों", "आई डॉक्टर", "চোখ", "கண்"],
  Skin: ["skin", "dermatology", "twacha", "त्वचा", "स्किन", "चमड़ी", "चमड़ा", "চর্ম", "தோல்"],
  Paediatrics: ["paediatrics", "pediatrics", "pediatric", "child specialist", "bachchon", "bachcha", "बच्चे", "बच्चों", "बच्चा", "बच्चों का डॉक्टर", "पीडियाट्रिक", "चाइल्ड"],
  Gynaecology: ["gynaecology", "gynecology", "gynaecologist", "gynecologist", "स्त्री रोग", "गायनी", "गाइनी", "गायनेकोलॉजी", "लेडी डॉक्टर", "gyno", "gynae"],
};

const genders = {
  Male: ["male", "man", "purush", "aadmi", "पुरुष", "मर्द", "मेल", "मैन", "आदमी", "लड़का", "boy", "mard", "gents", "ஆண்", "পুরুষ", "పురుషుడు", "പുരുഷൻ"],
  Female: ["female", "woman", "mahila", "aurat", "महिला", "औरत", "फीमेल", "फ़ीमेल", "फिमेल", "फीमेंल", "वुमन", "स्त्री", "लड़की", "लेडी", "lady", "girl", "ladies", "stree", "பெண்", "মহিলা", "নারী", "మహిళ", "സ്ത്രീ"],
  Other: ["other", "anya", "अन्य", "अदर", "ट्रांसजेंडर", "transgender", "மற்றவை", "অন্যান্য"],
};
const unavailableCities = ["mumbai", "bombay", "kolkata", "calcutta", "chennai", "bengaluru", "bangalore", "hyderabad", "bhopal", "ranchi", "kanpur", "varanasi", "jaipur", "bhubaneswar", "मुंबई", "कोलकाता", "चेन्नई"];
const dates = ["3 December", "5 December", "8 December"];
const slots = {
  Morning: ["morning", "subah", "savere", "सुबह", "सवेरे", "मॉर्निंग", "मोर्निंग", "सुबह का", "सुबह वाला", "காலை", "সকাল", "ఉదయం", "सकाळ", "രാവിലെ"],
  Afternoon: ["afternoon", "dopahar", "दोपहर", "दुपहर", "आफ्टरनून", "दोपहर का", "दोपहर वाला", "dupahar", "மதியம்", "দুপুর", "మధ్యాహ్నం", "दुपार", "ഉച്ചയ്ക്ക്"],
};
const patientFields = ["name", "age", "gender", "mobile", "aadhaar"];
const fieldNames = {
  state: "State", hospital: "Hospital", department: "Department", name: "Patient name",
  age: "Age", gender: "Gender", mobile: "Mobile number", aadhaar: "Last 4 Aadhaar digits",
  otp: "OTP", date: "Appointment date", slot: "Time slot",
};
const fieldTerms = {
  state: ["state", "shehar", "city", "शहर"], hospital: ["hospital", "aspataal", "अस्पताल"],
  department: ["department", "vibhag", "विभाग", "துறை", "বিভাগ"],
  name: ["patient name", "name", "naam", "nam", "नाम", "பெயர்", "নাম"],
  age: ["age", "umar", "umr", "उम्र", "வயது", "বয়স"],
  gender: ["gender", "ling", "लिंग"], mobile: ["mobile", "phone", "मोबाइल", "फोन"],
  aadhaar: ["aadhaar", "aadhar", "आधार"], otp: ["otp", "ओटीपी"],
  date: ["date", "tareekh", "tarikh", "तारीख"], slot: ["slot", "time", "samay", "समय"],
};

const digitWords = [
  "ज़ीरो zero oh shunya sunya sifar शून्य जीरो பூஜ்யம் শূন্য సున్నా शून्य പൂജ്യം",
  "वन one ek एक ஒன்று ஒன்று এক ఒకటి ഒന്ന്",
  "टू two do दो இரண்டு দুই రెండు രണ്ട്",
  "थ्री थ्रि three teen tin तीन மூன்று তিন మూడు മൂന്ന്",
  "four for fore char chaar चार फोर फ़ोर நான்கு চার నాలుగు നാല്",
  "फाइव फ़ाइव five paanch panch पांच पाँच பஞ்ச் ஐந்து পাঁচ అయిదు ఐదు पाच അഞ്ച്",
  "सिक्स six chhe che chhah chha छह छः छे ஆறு ছয় ఆరు सहा ആറ്",
  "सेवन seven saat sat सात ஏழு সাত ఏడు ഏഴ്",
  "एट एइट eight aath ath आठ எட்டு আট ఎనిమిది എട്ട്",
  "नाइन nine nau nav नौ ஒன்பது নয় తొమ్మిది नऊ ഒൻപത്",
];
const digitMap = new Map(digitWords.flatMap((words, digit) => words.split(" ").map(word => [word, String(digit)])));
const hindiNumbers = [
  "shunya ek do teen char paanch chhe saat aath nau das gyarah barah terah chaudah pandrah solah satrah atharah unnis",
  "bees ikkees baees teis chaubees pachchees chhabbees sattais atthais untees",
  "tees iktees battees taintees chauntees paintees chhattees saintees adtees untalees",
  "chalees iktalees bayalees taintalees chawalees paintalees chhiyalees saintalees adtalees unchaas",
  "pachaas ikyavan bavan tirpan chauvan pachpan chhappan sattavan atthavan unsath",
  "saath iksath baasath tirsath chaunsath painsath chhiyasath sadsath adsath unhattar",
  "sattar ikhattar bahattar tihattar chauhattar pachhattar chhihattar satahattar athahattar unasi",
  "assi ikyasi bayasi tirasi chaurasi pachasi chhiyasi sattasi atthasi navasi",
  "nabbe ikyanve baanve tiranve chauranve pachanve chhiyanve sattanve atthanve ninyanve",
].join(" ").split(" ");
const hindiNativeNumbers = [
  "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस",
  "बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस",
  "तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस",
  "चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास",
  "पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ",
  "साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर",
  "सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी",
  "अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी",
  "नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे",
].join(" ").split(" ");
const englishSmall = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const englishTens = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const ordinals = [
  ["first", "pehla", "pehli", "pahla", "pahli", "पहला", "पहली", "முதல்", "প্রথম"],
  ["second", "doosra", "doosri", "dusra", "dusri", "दूसरा", "दूसरी", "இரண்டாவது", "দ্বিতীয়"],
  ["third", "teesra", "teesri", "tisra", "tisri", "तीसरा", "तीसरी", "மூன்றாவது", "তৃতীয়"],
  ["fourth", "chautha", "chauthi", "चौथा", "चौथी"],
  ["fifth", "paanchva", "paanchwa", "paanchvi", "पाँचवाँ", "पांचवां", "पाँचवीं"],
  ["sixth", "chhatha", "chhathi", "छठा", "छठी"],
  ["seventh", "saatva", "saatvaan", "सातवां", "सातवाँ"],
  ["eighth", "aathva", "aathvaan", "आठवां", "आठवाँ"],
  ["ninth", "nauva", "nauvaan", "नौवां", "नौवाँ"],
  ["tenth", "dasva", "dasvaan", "दसवां", "दसवाँ"],
];

function normalize(text) {
  return String(text).normalize("NFC").toLowerCase()
    .replace(/[०-९০-৯௦-௯౦-౯൦-൯]/gu, digit => String((digit.codePointAt(0) & 15) - 6))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function contains(text, term) {
  const query = normalize(term);
  if (!query) return false;
  if (/[\u0980-\u09ff\u0b80-\u0bff]/u.test(query)) return text.includes(query);
  return ` ${text} `.includes(` ${query} `);
}

function lookup(text, choices) {
  return Object.entries(choices)
    .flatMap(([value, aliases]) => [value, ...aliases].filter(alias => contains(text, alias)).map(alias => ({ value, alias })))
    .sort((a, b) => b.alias.length - a.alias.length)[0]?.value;
}

function detectLocale(text, fallback) {
  if (/[\u0b80-\u0bff]/u.test(text) || /\b(vendum|venum|aamanga|illainga)\b/i.test(text)) return "ta-IN";
  if (/[\u0980-\u09ff]/u.test(text) || /\b(chai|dorkar|hyan)\b/i.test(text)) return "bn-IN";
  if (/[\u0c00-\u0c7f]/u.test(text)) return "te-IN";
  if (/[\u0d00-\u0d7f]/u.test(text)) return "ml-IN";
  return fallback;
}

function parseDigits(text) {
  const pieces = text.split(" ");
  const digits = [];
  for (let i = 0; i < pieces.length; i++) {
    const word = pieces[i];
    const next = digitMap.get(pieces[i + 1]) ?? (/^\d$/.test(pieces[i + 1]) ? pieces[i + 1] : "");
    if (next && ["double", "triple"].includes(word)) {
      digits.push(next.repeat(word === "double" ? 2 : 3));
      i++;
    } else if (/^\d+$/.test(word)) {
      digits.push(word);
    } else if (digitMap.has(word)) {
      digits.push(digitMap.get(word));
    }
  }
  return digits.join("");
}

function parseAge(text) {
  const value = text.replace(/\b(years? old|years?|age|is|umar|umr|saal|hai|ka|ki)\b|उम्र|साल|वर्ष|है|வயது|বছর/gu, "").trim();
  const hindiAge = hindiNumbers.includes(value) ? hindiNumbers.indexOf(value) : hindiNativeNumbers.indexOf(value);
  if (hindiAge >= 0) return String(hindiAge);
  if (["basath", "baasat", "basat"].includes(value)) return "62";
  if (englishSmall.includes(value)) return String(englishSmall.indexOf(value));
  const [tens, ones] = value.split(" ");
  if (englishTens.includes(tens) && (!ones || englishSmall.slice(1, 10).includes(ones))) {
    return String(20 + englishTens.indexOf(tens) * 10 + (ones ? englishSmall.indexOf(ones) : 0));
  }
  const regionalAges = { "அறுபத்து இரண்டு": 62, "அறுபத்தி இரண்டு": 62, "அறுபத்திரண்டு": 62, "ষাট": 60, "বাষট্টি": 62, "বাহান্ন": 52 };
  if (Object.hasOwn(regionalAges, value)) return String(regionalAges[value]);
  if (value === "one hundred" || value === "sau" || value === "सौ") return "100";
  const digits = parseDigits(value);
  return digits && Number(digits) <= 120 ? String(Number(digits)) : "";
}

function nearest(text, choices) {
  const words = normalize(text).split(" ").filter(word => word.length > 2);
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (const [i, letter] of [...a].entries()) {
      const previous = row;
      row = [i + 1];
      for (let j = 0; j < b.length; j++) row.push(Math.min(
        previous[j + 1] + 1, row[j] + 1, previous[j] + Number(letter !== b[j]),
      ));
    }
    return row[b.length];
  }
  return Object.entries(choices).map(([name, aliases]) => ({
    name,
    score: Math.min(...[name, ...aliases].flatMap(alias => {
      const key = normalize(alias);
      return [normalize(text), ...words].map(word => distance(word, key) / Math.max(key.length, word.length, 1));
    })),
  })).sort((a, b) => a.score - b.score).slice(0, 3).map(item => item.name);
}

function parseLocation(text, stateHint) {
  const state = lookup(text, states) || stateHint;
  const allHospitals = Object.fromEntries(hospitals.map(item => [item.name, item.aliases]));
  let hospital = lookup(text, allHospitals);
  if (!hospital && state && ["aiims", "aims", "एम्स", "எய்ம்ஸ்", "এইমস"].some(alias => contains(text, alias))) {
    hospital = hospitals.find(item => item.state === state && item.name.startsWith("AIIMS"))?.name;
  }
  const hospitalState = hospitals.find(item => item.name === hospital)?.state;
  return { state: hospitalState || state, hospital, department: lookup(text, departments) };
}

// Replace window.voisevaInterpreter to plug in another transcript interpreter.
function interpretTranscript(raw, { field, locale = "hi-IN", state, confirming = false } = {}) {
  const text = normalize(raw);
  const language = detectLocale(raw, locale);
  const result = (intent, extra = {}) => ({ intent, locale: language, ...extra });
  if (!text) return result("unknown");
  const matching = terms => terms.some(term => contains(text, term));
  if (matching(["dheere boliye", "dhire boliye", "dheere bolo", "slow down", "speak slowly", "धीरे बोलिए", "धीरे बोलो", "மெதுவாக", "ধীরে বলুন"])) return result("slow");

  const position = ordinals.findIndex(matching);
  const correction = text.match(/\b(?:number|digit|ank)\s+(\d{1,2})\s+(?:is|should be)\s+(.+)$/u);
  if (position >= 0 && matching(["number", "digit", "ank", "नंबर", "अंक"]) || correction) {
    const tail = correction ? correction[2] : text.split(/(?:number|digit|ank|नंबर|अंक)/u).at(-1);
    const digits = parseDigits(tail.replace(/^\s*(?:is|should be)\s+/u, ""));
    if (digits.length === 1) return result("digit", { position: correction ? Number(correction[1]) - 1 : position, value: digits });
  }

  if (matching(["change", "edit", "badlo", "badal do", "galat hai", "wrong", "बदलो", "बदल दो", "गलत है", "மாற்று", "বদলাও"])) {
    const target = Object.keys(fieldTerms).find(key => matching(fieldTerms[key]));
    if (target) return result("edit", { field: target });
  }
  const negative = ["no", "nope", "nahi", "nahin", "nai", "na", "galat hai", "wrong", "नहीं", "नही", "ना", "गलत है", "இல்லை", "না", "లేదు", "नको", "ഇല്ല", "नहीं जी", "नही जी", "जी नहीं", "न", "नो", "गलत", "galat", "nahi ji"];
  const positive = ["yes", "haan", "han", "ha", "haa", "hawa", "sahi", "theek hai", "thik hai", "okay", "ok", "correct", "हाँ", "हां", "सही", "ठीक है", "சரி", "ஆம்", "aamanga", "হ্যাঁ", "ঠিক আছে", "అవును", "हो", "അതെ", "हा", "हाँ जी", "हां जी", "हा जी", "जी", "जी हाँ", "जी हां", "जी हा", "हाँ हाँ", "हां हां", "ठीक", "सही है", "बिल्कुल", "ओके", "यस", "ha ji", "haan ji", "ji haan", "ji", "bilkul"];
  const isReply = terms => terms.some(term => text === normalize(term) || text.startsWith(normalize(term) + " "));
  if (isReply(negative)) return result("no");
  if (field === "review") {
    const consent = ["yes", "yes please", "haan", "haan ji", "han", "ha", "haa", "hawa", "हाँ", "हाँ जी", "हां", "ஆம்", "சரி", "হ্যাঁ", "অবশ্যই", "అవును", "हो", "അതെ", "हा", "हा जी", "जी हाँ", "जी हां", "जी", "हाँ हाँ", "ओके", "यस", "बिल्कुल", "ji haan", "bilkul"];
    return result(consent.includes(text) ? "yes" : "unknown", { query: text });
  }
  if (isReply(positive) && (!field || confirming)) return result("yes");

  if (["location", "state", "hospital"].includes(field)) {
    const found = parseLocation(text, field === "state" ? undefined : state);
    const aiims = matching(["aiims", "aims", "एम्स", "எய்ம்ஸ்", "এইমস"]);
    if (field === "location") {
      const knownUnavailable = matching(unavailableCities);
      const genericRequest = Boolean(found.department)
        && !matching(["hospital", "aspataal", "clinic", "अस्पताल", "மருத்துவமனை", "হাসপাতাল"]);
      return result("location", {
        values: found, needsCity: !found.state && !knownUnavailable && (aiims || genericRequest),
        needsAIIMS: aiims && !knownUnavailable, query: text,
      });
    }
    if (found[field]) return result("value", { value: found[field] });
    if (field === "hospital" && aiims && !found.state && !matching(unavailableCities)) return result("city");
  }

  let value;
  if (field === "department") value = lookup(text, departments);
  if (field === "gender") value = lookup(text, genders);
  if (field === "slot") value = lookup(text, slots);
  if (field === "date") {
    const words = text.split(" ");
    const number = words.find(word => /^\d{1,2}$/.test(word) || digitMap.has(word));
    const digit = number ? Number(digitMap.get(number) ?? number) : NaN;
    const explicitOption = matching(["option", "vikalp", "विकल्प"]);
    value = dates[position] || (explicitOption ? dates[digit - 1] : dates.find(date => date.startsWith(digit + " ")) || dates[digit - 1]);
  }
  if (field === "age") value = parseAge(text);
  if (["mobile", "aadhaar", "otp"].includes(field)) value = parseDigits(text);
  if (field === "name" && !/\d/.test(text)) {
    const name = String(raw).trim().replace(/^(?:(?:patient(?:'s)? name|name|naam|nam|नाम|பெயர்|নাম)\s*(?:is\b\s*)?[:\-]?\s+|(?:பெயர்|নাম)\s*)/iu, "")
      .replace(/\s+(?:hai|है)[.!।]?$/iu, "").replace(/[.!।]+$/u, "").trim();
    if (/^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]{0,78}[\p{L}\p{M}.]?$/u.test(name)) value = name;
  }
  return value ? result("value", { value }) : result("unknown", { query: text });
}

window.voisevaInterpreter = interpretTranscript;
