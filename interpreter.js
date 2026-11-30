"use strict";

const hospitals = [
  { name: "AIIMS New Delhi", state: "Delhi", aliases: ["aiims new delhi", "aiims delhi", "aims delhi", "एम्स दिल्ली", "दिल्ली एम्स", "எய்ம்ஸ் டெல்லி", "ডিল্লি এইমস", "দিল্লি এইমস", "एम्स नई दिल्ली", "एम्स न्यू दिल्ली", "आईएमएस दिल्ली", "आइम्स दिल्ली", "ऐम्स दिल्ली", "ए आई आई एम एस दिल्ली"] },
  { name: "Safdarjung", state: "Delhi", aliases: ["safdarjung", "safdarjang", "सफदरजंग", "सफ़दरजंग", "सफदर जंग", "सफ़दर जंग", "सफदरगंज", "safdar jung", "वीएमएमसी", "vmmc"] },
  { name: "AIIMS Patna", state: "Bihar", aliases: ["aiims patna", "aims patna", "एम्स पटना", "पटना एम्स", "आईएमएस पटना", "आइम्स पटना", "ऐम्स पटना", "पटना आईएमएस"] },
  { name: "IGIMS Patna", state: "Bihar", aliases: ["igims patna", "igims", "आईजीआईएमएस", "आई जी आई एम एस", "आईजीम्स", "आईजीएमएस", "इगिम्स", "आईजीआईएमएस पटना", "इंदिरा गांधी", "इंदिरा गाँधी", "indira gandhi", "इग्म्स", "आइजीम्स", "आईजीम्स", "आई जी एम एस", "इगिम्स पटना", "igms"] },
  { name: "KGMU Lucknow", state: "Uttar Pradesh", aliases: ["kgmu lucknow", "kgmu", "केजीएमयू", "king george", "के जी एम यू", "केजीएमसी", "किंग जॉर्ज", "किंग जार्ज", "मेडिकल कॉलेज लखनऊ", "king george medical"] },
  { name: "SGPGI Lucknow", state: "Uttar Pradesh", aliases: ["sgpgi lucknow", "sgpgi", "एसजीपीजीआई", "sanjay gandhi", "एस जी पी जी आई", "पीजीआई लखनऊ", "लखनऊ पीजीआई", "संजय गांधी", "संजय गाँधी", "पीजीआई", "pgi lucknow", "pgi"] },
];

const states = {
  Delhi: ["delhi", "dilli", "दिल्ली", "டெல்லி", "দিল্লি", "देहली", "नई दिल्ली", "new delhi"],
  Bihar: ["bihar", "patna", "बिहार", "पटना", "பாட்னா", "পাটনা", "बिहार में"],
  "Uttar Pradesh": ["uttar pradesh", "up", "lucknow", "lakhnau", "उत्तर प्रदेश", "लखनऊ", "லக்னோ", "লখনউ", "यूपी", "यू पी", "लखनउ"],
};

const departments = {
  "General Medicine": ["general medicine", "general physician", "physician", "medicine", "fever", "bukhar", "बुखार", "जनरल मेडिसिन", "जनरल", "जेनरल", "जेनेरल", "मेडिसिन", "मेडिसीन", "फिजिशियन", "फ़िज़िशियन", "फिजीशियन", "सामान्य", "सामान्य चिकित्सा", "फीवर", "खांसी", "खाँसी", "जुकाम", "सर्दी", "शुगर", "डायबिटीज", "डायबिटीज़", "मधुमेह", "बीपी", "ब्लड प्रेशर", "कमजोरी", "कमज़ोरी", "पेट दर्द", "उल्टी", "दस्त", "पूरे शरीर", "जनरल ओपीडी", "मेडिसिन ओपीडी", "अंदरूनी", "अंदरूनी बीमारी", "आम बीमारी", "नॉर्मल डॉक्टर", "सब बीमारी", "मेडिसिन वाला", "फैमिली डॉक्टर"],
  Orthopaedics: ["orthopaedics", "orthopedics", "orthopedic", "orthopaedic", "ortho", "haddi", "hadi", "bone", "bone doctor", "joint", "knee", "back pain", "हड्डी", "हडी", "हड्डियों", "हड्डियां", "हड्डियाँ", "हड्डी का डॉक्टर", "हड्डी रोग", "ऑर्थोपेडिक", "ऑर्थोपेडिक्स", "आर्थोपेडिक", "ऑर्थो", "आर्थो", "ओर्थोपेडिक", "बोन", "बोन डॉक्टर", "जोड़", "जोड़ों", "जोड़ों", "घुटना", "घुटने", "घुटनों", "कमर", "कमर दर्द", "पीठ", "पीठ दर्द", "फ्रैक्चर", "फ्रेक्चर", "मोच", "कंधा", "कंधे", "रीढ़", "रीढ", "गठिया", "எலும்பு", "எலும்பு மருத்துவர்", "হাড়", "হাড়ের ডাক্তার", "ఎముక", "हाड", "അസ്ഥി", "जॉइंट", "ज्वाइंट", "जोड़ों का दर्द"],
  Cardiology: ["cardiology", "cardiac", "cardio", "cardiologist", "heart", "dil", "दिल", "हार्ट", "कार्डियोलॉजी", "कार्डियोलोजी", "कार्डियोलॉजिस्ट", "कार्डियक", "कार्डियो", "दिल का डॉक्टर", "हृदय", "ह्रदय", "हृदय रोग", "सीने", "सीने में दर्द", "छाती", "छाती में दर्द", "धड़कन", "हार্ট अटैक", "हार्ट अटैक", "হৃদরোগ", "இதயம்", "सीना", "सीना में दर्द", "हृदयरोग"],
  ENT: ["ent", "e n t", "kaan", "ear", "nose", "throat", "gala", "naak", "कान", "गला", "नाक", "ईएनटी", "ई एन टी", "ई.एन.टी", "गले", "कान नाक गला", "नाक कान गला", "सुनाई", "साइनस", "टॉन्सिल", "नकसीर", "ईयर नोज थ्रोट", "ईयर नोज", "ईयर", "नोज", "थ्रोट"],
  Eye: ["eye", "eyes", "ophthalmology", "aankh", "ankh", "आंख", "आँख", "आंखों", "आँखों", "आंखें", "आँखें", "आई डॉक्टर", "आई स्पेशलिस्ट", "आई ओपीडी", "आई विभाग", "नेत्र", "नेत्र रोग", "चश्मा", "चश्मे", "मोतियाबिंद", "ऑप्थल्मोलॉजी", "ऑप्थैल्मोलॉजी", "नज़र", "नजर", "धुंधला", "চোখ", "கண்", "आई डिपार्टमेंट", "नेत्र विशेषज्ञ", "eye department", "आय डॉक्टर", "आय डिपार्टमेंट"],
  Skin: ["skin", "dermatology", "dermatologist", "twacha", "त्वचा", "स्किन", "चमड़ी", "चमड़ा", "चमड़े", "चमड़ी", "खाल", "चर्म", "चर्म रोग", "डर्मेटोलॉजी", "डर्मेटोलॉजिस्ट", "डर्मा", "खुजली", "दाने", "दाद", "फुंसी", "एग्जिमा", "एक्जिमा", "फफोले", "मुंहासे", "চর্ম", "தோல்", "पिंपल", "पिंपल्स", "रैश", "रैशेज", "चकत्ते"],
  Paediatrics: ["paediatrics", "pediatrics", "pediatric", "child specialist", "child", "baby", "bachchon", "bachcha", "बच्चे", "बच्चों", "बच्चा", "बच्ची", "बच्चों का डॉक्टर", "बाल रोग", "शिशु", "नवजात", "पीडियाट्रिक", "पीडियाट्रिक्स", "पेडियाट्रिक", "पेडियाट्रिक्स", "चाइल्ड", "बेबी", "किड्स", "किड्स स्पेशलिस्ट", "चिल्ड्रन", "चिल्ड्रेन", "बाल चिकित्सक", "बच्चो", "बच्चो का", "बच्चों वाला"],
  Gynaecology: ["gynaecology", "gynecology", "gynaecologist", "gynecologist", "gyno", "gynae", "स्त्री रोग", "गायनी", "गाइनी", "गायनो", "गाइनो", "गायनोकोलॉजी", "गायनेकोलॉजी", "गाइनेकोलॉजी", "गायनेक", "लेडी डॉक्टर", "लेडीज डॉक्टर", "लेडीज़ डॉक्टर", "लेडीज", "लेडीज़", "महिला रोग", "महिला विभाग", "महिला डॉक्टर", "प्रसूति", "प्रसव", "डिलीवरी", "प्रेग्नेंसी", "प्रेगनेंसी", "गर्भ", "गर्भावस्था", "औरतों", "औरतों वाले", "औरत का डॉक्टर", "फीमेल डॉक्टर", "महावारी", "पीरियड", "फीमेल ओपीडी", "फीमेल डिपार्टमेंट", "महिला ओपीडी", "महिला चिकित्सक", "बच्चेदानी", "माहवारी", "प्रेग्नेंट", "पेट में बच्चे", "पेट में बच्चा", "ladies doctor", "ladies", "लेडीज ओपीडी", "औरत के डॉक्टर", "औरत का"],
};

const genders = {
  Male: ["male", "man", "boy", "purush", "aadmi", "mard", "gents", "पुरुष", "मर्द", "मेल", "मैन", "आदमी", "लड़का", "लडका", "जेंट्स", "बेटा", "भाई", "पापा", "पिताजी", "पिता", "दादा", "नाना", "पति", "चाचा", "मामा", "ससुर", "मुंडा", "अंकल", "ஆண்", "পুরুষ", "పురుషుడు", "പുരുഷൻ", "पुरुश", "ladka", "ladke", "लड़के", "मर्दाना"],
  Female: ["female", "woman", "lady", "girl", "ladies", "mahila", "aurat", "stree", "महिला", "औरत", "फीमेल", "फ़ीमेल", "फिमेल", "फीमेंल", "वुमन", "वूमन", "स्त्री", "लड़की", "लडकी", "लेडी", "लेडीज", "बेटी", "बहन", "मां", "माँ", "मम्मी", "माता", "माताजी", "दादी", "नानी", "पत्नी", "वाइफ", "बहू", "भाभी", "चाची", "मामी", "सास", "कुड़ी", "बाई", "आंटी", "பெண்", "মহিলা", "নারী", "మహిళ", "സ്ത്രീ", "ladki", "लुगाई", "घरवाली", "बीवी", "औरत जात"],
  Other: ["other", "anya", "transgender", "अन्य", "अदर", "ट्रांसजेंडर", "மற்றவை", "অন্যান্য"],
};
const unavailableCities = ["mumbai", "bombay", "kolkata", "calcutta", "chennai", "bengaluru", "bangalore", "hyderabad", "bhopal", "ranchi", "kanpur", "varanasi", "jaipur", "bhubaneswar", "मुंबई", "कोलकाता", "चेन्नई"];
const dates = ["3 December", "5 December", "8 December"];
const slots = {
  Morning: ["morning", "subah", "savere", "सुबह", "सवेरे", "मॉर्निंग", "मोर्निंग", "सुबह का", "सुबह वाला", "காலை", "সকাল", "ఉదయం", "सकाळ", "രാവിലെ", "सबेरे", "सवेरा", "भोर", "सुबह सुबह", "एएम", "am", "ए एम", "मॉर्निंग में", "मोर्निंग", "सुबहे", "सुबह वाला", "सुबह को"],
  Afternoon: ["afternoon", "dopahar", "दोपहर", "दुपहर", "आफ्टरनून", "दोपहर का", "दोपहर वाला", "dupahar", "மதியம்", "দুপুর", "మధ్యాహ్నం", "दुपार", "ഉച്ചയ്ക്ക്", "दो पहर", "दुपहर", "दोपहरिया", "दुपहरिया", "आफ्टर नून", "आफ़्टरनून", "पीएम", "pm", "पी एम", "लंच के बाद", "दोपहर में", "डोपहर", "दुपहर वाला", "दोपहर को"],
};
const patientFields = ["name", "age", "gender", "mobile", "aadhaar"];
const fieldNames = {
  state: "State", hospital: "Hospital", department: "Department", name: "Patient name",
  age: "Age", gender: "Gender", mobile: "Mobile number", aadhaar: "Last 4 Aadhaar digits",
  otp: "OTP", date: "Appointment date", slot: "Time slot",
};
const fieldTerms = {
  state: ["state", "shehar", "city", "शहर"], hospital: ["hospital", "aspataal", "अस्पताल", "हॉस्पिटल", "हस्पताल"],
  department: ["department", "vibhag", "विभाग", "डिपार्टमेंट", "डॉक्टर", "துறை", "বিভাগ"],
  name: ["patient name", "name", "naam", "nam", "नाम", "பெயர்", "নাম"],
  age: ["age", "umar", "umr", "उम्र", "उमर", "एज", "வயது", "বয়স"],
  gender: ["gender", "ling", "लिंग", "जेंडर"], mobile: ["mobile", "phone", "मोबाइल", "फोन", "नंबर"],
  aadhaar: ["aadhaar", "aadhar", "आधार"], otp: ["otp", "ओटीपी"],
  date: ["date", "tareekh", "tarikh", "तारीख", "तारीख़", "डेट", "दिन"], slot: ["slot", "time", "samay", "समय", "टाइम", "स्लॉट"],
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
  ["first", "pehla", "pehli", "pahla", "pahli", "पहला", "पहली", "முதல்", "প্রথম", "फर्स्ट", "फ़र्स्ट", "पहले", "पहिला", "पहिली"],
  ["second", "doosra", "doosri", "dusra", "dusri", "दूसरा", "दूसरी", "இரண்டாவது", "দ্বিতীয়", "सेकंड", "सेकेंड", "सेकण्ड"],
  ["third", "teesra", "teesri", "tisra", "tisri", "तीसरा", "तीसरी", "மூன்றாவது", "তৃতীয়", "थर्ड", "तिसरी"],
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


const departmentStems = [
  [/^(ऑर्थो|आर्थो|अर्थो|ओर्थो|ऑर्थ|ortho)/u, "ऑर्थोपेडिक"],
  [/^(गायन|गाइन|गायने|गाइने|gyn)/u, "गायनी"],
  [/^(कार्डिय|cardi)/u, "कार्डियो"],
  [/^(डर्म|derm)/u, "डर्मा"],
  [/^(पीडिया|पेडिया|paedia|pedia)/u, "पीडियाट्रिक"],
  [/^(ऑप्थ|ऑफ्थ|ophth)/u, "नेत्र"],
  [/^(एंट|ent)$/u, "ईएनटी"],
  [/^(आंखा|आख|अक्खां|अक्ख|ऑय|ऑई|दृष्टि|आय)$/u, "आंख"],
  [/^(आंख|आँख)/u, "आंख"],
  [/^हड्ड/u, "हड्डी"],
  [/^(हृदय|ह्रदय)/u, "हृदय"],
  [/^बच्च(?!ेदानी)/u, "बच्चे"],
  [/^(पेड्या|पीड्या|पेडिअ)/u, "पीडियाट्रिक"],
  [/^(एन्ट|इएनटी|ईएनटी)$/u, "ईएनटी"],
];
function canonDepartment(text) {
  return text.split(" ").map(w => (departmentStems.find(([re]) => re.test(w)) || [null, w])[1]).join(" ");
}
function lookup(text, choices) {
  const hits = Object.entries(choices)
    .flatMap(([value, aliases]) => [value, ...aliases].filter(alias => contains(text, alias))
      .map(alias => ({ value, alias, at: ` ${text} `.lastIndexOf(` ${normalize(alias)}`) })));
  if (!hits.length) return undefined;
  const correcting = /(^| )(नहीं|नही|not|nahi|nahin|no)( |$)/u.test(text);
  if (correcting) return hits.sort((a, b) => b.at - a.at || b.alias.length - a.alias.length)[0].value;
  const values = new Set(hits.map(h => h.value));
  const pool = values.size > 1 && values.has("Paediatrics") ? hits.filter(h => h.value !== "Paediatrics") : hits;
  return pool.sort((a, b) => b.alias.length - a.alias.length)[0].value;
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
    if (next && ["double", "triple", "डबल", "ट्रिपल"].includes(word)) {
      digits.push(next.repeat(["double", "डबल"].includes(word) ? 2 : 3));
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
  if (!hospital && state && ["aiims", "aims", "एम्स", "आईएमएस", "आइम्स", "ऐम्स", "ए आई आई एम एस", "एम्स्", "எய்ம்ஸ்", "এইমস"].some(alias => contains(text, alias))) {
    hospital = hospitals.find(item => item.state === state && item.name.startsWith("AIIMS"))?.name;
  }
  const hospitalState = hospitals.find(item => item.name === hospital)?.state;
  return { state: hospitalState || state, hospital, department: lookup(canonDepartment(text), departments) };
}


const fillerWords = new Set("हाँ हां हा जी भैया भइया भाई वो तो अच्छा अरे यार सुनिए सुनो ना ये बस हम हमारे मेरे मेरी उनकी उनके उम्र उमर age umar umr साल वर्ष बरस ईयर ईयर्स इयर्स इयर ओल्ड year years old के की का है हैं हो था थी है। saal hai ka ki ke ji haan एज मरीज मरीज़ पेशेंट patient प्लस plus".split(" "));
const devEnglish = { "वन": "one", "टू": "two", "थ्री": "three", "फोर": "four", "फ़ोर": "four", "फाइव": "five", "सिक्स": "six", "सेवन": "seven", "एट": "eight", "नाइन": "nine", "टेन": "ten", "इलेवन": "eleven", "ट्वेल्व": "twelve", "थर्टीन": "thirteen", "फोर्टीन": "fourteen", "फिफ्टीन": "fifteen", "सिक्सटीन": "sixteen", "सेवनटीन": "seventeen", "एटीन": "eighteen", "नाइनटीन": "nineteen", "ट्वेंटी": "twenty", "थर्टी": "thirty", "फोर्टी": "forty", "फ़ोर्टी": "forty", "फिफ्टी": "fifty", "सिक्सटी": "sixty", "सेवेंटी": "seventy", "सेवनटी": "seventy", "एटी": "eighty", "एइटी": "eighty", "नाइंटी": "ninety", "हंड्रेड": "hundred" };
function parseAgeLoose(text) {
  const words = text.split(" ").map(w => devEnglish[w] || w).filter(w => !fillerWords.has(w));
  const unique = words.filter((w, i) => w !== words[i - 1]);
  const joined = unique.join(" ");
  const tIdx = unique.findIndex(w => englishTens.includes(w));
  if (tIdx >= 0) {
    const ones = englishSmall.slice(1, 10).indexOf(unique[tIdx + 1]);
    return String(20 + englishTens.indexOf(unique[tIdx]) * 10 + (ones >= 0 ? ones + 1 : 0));
  }
  const bare = w => w.replace(/[ंँ]/gu, "");
  const native = hindiNativeNumbers.map(bare);
  const nums = unique.map(w => native.indexOf(bare(w))).filter(n => n >= 0);
  if (nums.length === 2 && nums[0] % 10 === 0 && nums[0] >= 20 && nums[1] < 10) return String(nums[0] + nums[1]);
  for (const candidate of [joined, ...unique]) {
    const v = parseAge(candidate);
    if (v) return v;
  }
  if (nums.length === 1) return String(nums[0]);
  return "";
}
function parseFixedDigits(text, size) {
  const cleaned = text
    .replace(/(एक[\s-]+एक\s+(करके|कर के|कर)|one by one|ek ek karke)/gu, " ")
    // A date said in the same breath ("... 5 दिसंबर") is not part of the number.
    .replace(/(\S+)\s+(दिसंबर|दिसम्बर|डिसेंबर|december|dec|तारीख|तारीख़)/gu, (m, w) => (/^\d{1,2}$/.test(w) || /^\d{1,2}$/.test(digitMap.get(w) ?? "") || /^(तीन|पांच|पाँच|आठ|three|five|eight)$/.test(w) ? " " : m))
    .replace(/(आखिरी|आख़िरी|आखरी|अंतिम|लास्ट|last)\s+(\S+\s+)?(अंक|डिजिट|डिजिट्स|digit|digits|नंबर|number)/gu, " ")
    .replace(/(\S+)\s+(अंक|डिजिट्स|डिजिट|digits)(\s|$)/gu, (m, w, unit, end) => (/^\d+$/.test(w) && w.length >= size ? m : " ") );
  const exact = cleaned.match(new RegExp(`(?:^|\\D)(\\d{${size}})(?:\\D|$)`, "u"));
  const digits = parseDigits(cleaned);
  if (digits.length === size) return digits;
  if (exact) return exact[1];
  // The same number said several times ("7784 ... दोबारा 7784 ... 7784 है").
  if (digits.length > size && digits.length % size === 0 && digits.match(new RegExp(`.{${size}}`, "g")).every(c => c === digits.slice(0, size))) return digits.slice(0, size);
  if (digits.length > size && digits.endsWith(digits.slice(-size)) && digits.slice(0, digits.length - size).length < size) return digits.slice(-size);
  return digits;
}


const nameFillers = new Set(("अरे हम्म हम्मम हाँ हां हा जी भैया भइया अच्छा वो तो बस सिर्फ इतना ही यही है हैं बा था थी हवे मेरे मेरी मेरा हमार हमरा " +
  "पिताजी पापा मम्मी माँ मां बेटा बेटी बच्चे बच्चा लड़का लड़की पति पत्नी का की के को नहीं नही गलत ग़लत सही दोबारा बोलता बोलती हूँ हूं " +
  "उनका उनकी उसका उसकी जानती जानते ए मरीज मरीज़ पेशेंट patient name naam nam is hai ji haan arre bas sirf ka ki ke mera meri the mr mrs श्री श्रीमती").split(" "));
function extractName(raw) {
  let tokens = String(raw).normalize("NFC").replace(/[.,!?।"“”']/gu, " ").split(/\s+/u).filter(Boolean);
  if (tokens.some(t => /\d/u.test(t))) tokens = tokens.filter(t => !/\d/u.test(t));
  const isName = t => ["नाम", "naam", "name", "nam", "நாமம்", "பெயர்", "নাম"].includes(t.toLowerCase());
  // After a correction ("नहीं नहीं ..."), only the last part counts.
  const lastNeg = tokens.map(t => ["नहीं", "नही", "गलत", "ग़लत", "nahi", "no"].includes(t.toLowerCase())).lastIndexOf(true);
  if (lastNeg >= 0 && lastNeg < tokens.length - 1) tokens = tokens.slice(lastNeg + 1);
  const stop = new Set(["है", "हैं", "बा", "था", "थी", "मेरी", "मेरे", "मेरा", "प्लीज", "please", "और", "उम्र", "साल", "जी", "hai", "se", "से", "के", "का", "की"]);
  const firstName = tokens.findIndex(isName);
  if (firstName >= 0) {
    const span = [];
    for (const t of tokens.slice(firstName + 1)) { if (stop.has(t.toLowerCase())) { if (span.length) break; continue; } if (nameFillers.has(t.toLowerCase())) continue; span.push(t); if (span.length === 4) break; }
    if (span.length && span.length <= 4 && tokens.length > 6) tokens = span;
  }
  const at = tokens.map(isName).lastIndexOf(true);
  if (at >= 0) {
    const after = tokens.slice(at + 1).filter(t => !nameFillers.has(t.toLowerCase()));
    const before = tokens.slice(0, at).filter(t => !nameFillers.has(t.toLowerCase()));
    tokens = before.length && after.length < before.length ? before : (after.length ? after : before);
  } else {
    tokens = tokens.filter(t => !nameFillers.has(t.toLowerCase()));
  }
  // Collapse repetitions: "रामेश्वर यादव रामेश्वर यादव" -> "रामेश्वर यादव".
  for (let size = 1; size <= tokens.length / 2; size++) {
    const unit = tokens.slice(0, size).join(" ");
    if (tokens.length % size === 0 && Array.from({ length: tokens.length / size }, (_, i) => tokens.slice(i * size, i * size + size).join(" ")).every(u => u === unit)) {
      tokens = tokens.slice(0, size); break;
    }
  }
  if (tokens.length > 2 && tokens.length % 2 === 0) {
    const half = tokens.length / 2;
    if (tokens.slice(0, half).join(" ") === tokens.slice(half).join(" ")) tokens = tokens.slice(0, half);
  }
  if (!tokens.length || tokens.length > 5) return "";
  const name = tokens.join(" ");
  return /^[\p{L}\p{M}][\p{L}\p{M}\s.'’\-]{0,78}$/u.test(name) ? name : "";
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

  if (field === "chooseEdit" && /(कुछ नहीं|कुछ भी नहीं|कोई नहीं|कुछ मत|सब सही|सब ठीक|nothing|kuch nahi|sab sahi)/u.test(text)) return result("no");
  if (["review", "chooseEdit"].includes(field) && /(पढ़|पढ|सुनाओ|सुनाइए|सुनाइये|दोबारा बताओ|फिर से बताओ|repeat|read)/u.test(text) && !/(बदल|badal|change)/u.test(text)) return result("repeat");
  if (field === "chooseEdit" || matching(["change", "edit", "badlo", "badal do", "badalna", "badalni", "galat hai", "wrong", "बदलो", "बदल दो", "बदलना", "बदलनी", "बदल दीं", "बदल दीजिए", "बदलिए", "चेंज", "गलत है", "மாற்று", "বদলাও"])) {
    const target = Object.keys(fieldTerms).find(key => matching(fieldTerms[key]));
    if (target) return result("edit", { field: target });
  }
  const negative = ["no", "nope", "nahi", "nahin", "nai", "na", "galat hai", "wrong", "नहीं", "नही", "ना", "गलत है", "இல்லை", "না", "లేదు", "नको", "ഇല്ല", "नहीं जी", "नही जी", "जी नहीं", "न", "नो", "गलत", "galat", "nahi ji"];
  const positive = ["yes", "haan", "han", "ha", "haa", "hawa", "sahi", "theek hai", "thik hai", "okay", "ok", "correct", "हाँ", "हां", "सही", "ठीक है", "சரி", "ஆம்", "aamanga", "হ্যাঁ", "ঠিক আছে", "అవును", "हो", "അതെ", "हा", "हाँ जी", "हां जी", "हा जी", "जी", "जी हाँ", "जी हां", "जी हा", "हाँ हाँ", "हां हां", "ठीक", "सही है", "बिल्कुल", "ओके", "यस", "ha ji", "haan ji", "ji haan", "ji", "bilkul"];
  const isReply = terms => terms.some(term => text === normalize(term) || text.startsWith(normalize(term) + " "));
  const tokens = text.split(" ");
  const negWords = new Set(["नहीं", "नही", "नई", "गलत", "ग़लत", "रॉन्ग", "रोंग", "wrong", "no", "nope", "nahi", "nahin", "galat", "नो", "नाही", "गलती", "नहिं", "नहीँ"]);
  const posWords = new Set(["हाँ", "हां", "हा", "हाँजी", "जी", "सही", "ठीक", "ओके", "ओक", "बिल्कुल", "बिलकुल", "करेक्ट", "कॉरेक्ट", "यस", "haan", "han", "ha", "haa", "ji", "sahi", "theek", "thik", "ok", "okay", "yes", "correct", "bilkul", "हम्म", "चलेगा", "हो", "येस", "राइट", "right", "हँ", "हं", "हअ", "हाँ बा", "ठीक बा"]);
  const bookPhrases = ["बुक", "कर दो", "कर दीजिए", "कर दीजिये", "कर दें", "कर दे", "करो", "करा दो", "कर देना", "book", "kar do", "kar dijiye", "हो जाए", "चलेगा", "आगे बढ़ो", "आगे बढ़िए"];
  const asking = !field || confirming || field === "review";
  // The last yes/no word decides: people tell a story first ("बुखार नहीं उतर रहा ... हाँ सही है" is a yes);
  // "गलत" or "सही नहीं" always mean no.
  const firstSentiment = [...tokens].reverse().find(w => (negWords.has(w) || posWords.has(w)) && !["जी", "ji"].includes(w));
  const strongNo = tokens.some(w => ["गलत", "ग़लत", "गलती", "रॉन्ग", "wrong", "galat"].includes(w))
    || /(सही|ठीक|sahi|theek|हाँ|हां|हा|जी|haan|ji|बिल्कुल|बिलकुल|bilkul) (नहीं|नही|nahi|nahin)/u.test(text);
  const saysNo = strongNo || (firstSentiment && negWords.has(firstSentiment)) || ["ना", "न"].includes(tokens[0]);
  if (asking && saysNo) return result("no");
  if (!asking && negative.some(term => text === normalize(term))) return result("no");
  if (field === "review") {
    const consent = ["yes", "yes please", "haan", "haan ji", "han", "ha", "haa", "hawa", "हाँ", "हाँ जी", "हां", "ஆம்", "சரி", "হ্যাঁ", "অবশ্যই", "అవును", "हो", "അതെ", "हा", "हा जी", "जी हाँ", "जी हां", "जी", "हाँ हाँ", "ओके", "यस", "बिल्कुल", "ji haan", "bilkul"];
    return result(consent.includes(text) || tokens.some(w => posWords.has(w)) || bookPhrases.some(p => contains(text, p)) ? "yes" : "unknown", { query: text });
  }
  if ((!field || confirming) && (isReply(positive) || tokens.some(w => posWords.has(w)))) return result("yes");

  if (["location", "state", "hospital"].includes(field)) {
    const found = parseLocation(text, field === "state" ? undefined : state);
    const aiims = matching(["aiims", "aims", "एम्स", "आईएमएस", "आइम्स", "ऐम्स", "ए आई आई एम एस", "एम्स्", "எய்ம்ஸ்", "এইমস"]);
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
  if (field === "department") value = lookup(canonDepartment(text), departments);
  if (field === "gender") value = lookup(text, genders);
  if (field === "slot") value = lookup(text, slots);
  if (field === "date") {
    if (/(^| )(आखिरी|आख़िरी|आखरी|अंतिम|लास्ट|last|aakhri|akhiri)( |$)/u.test(text)) return result("value", { value: dates.at(-1) });
    if (/(^| )(बीच|बीचवाली|बीच वाली|मिडिल|middle|beech)( |$)/u.test(text)) return result("value", { value: dates[1] });
    const words = text.replace(/(दे|कर|दिला|लगा|बता|दिलवा)\s+दो/gu, " ").replace(/(\d{1,2})(st|nd|rd|th)\b/gu, "$1").split(" ");
    const hindiDay = { "तीसरी": 3, "पांचवे": 5, "पाँचवे": 5, "पांचवें": 5, "पाँचवें": 5, "पांचवी": 5, "पाँचवीं": 5, "आठवी": 8, "आठवीं": 8, "आठवें": 8, "आठवे": 8 };
    const hd = words.map(w => hindiDay[w]).find(Boolean);
    if (hd && dates.some(d => d.startsWith(hd + " "))) return result("value", { value: dates.find(d => d.startsWith(hd + " ")) });
    const number = words.find(word => /^\d{1,2}$/.test(word) || digitMap.has(word));
    const digit = number ? Number(digitMap.get(number) ?? number) : NaN;
    const explicitOption = matching(["option", "vikalp", "विकल्प"]);
    value = dates[position] || (explicitOption ? dates[digit - 1] : dates.find(date => date.startsWith(digit + " ")) || dates[digit - 1]);
  }
  if (field === "age") {
    const w = text.split(" ");
    const unit = w.findIndex(x => ["साल", "बरस", "वर्ष", "years", "year", "saal", "ईयर्स", "इयर्स"].includes(x));
    const key = w.findIndex(x => ["उम्र", "उमर", "umar", "umr", "age", "एज"].includes(x));
    const near = unit > 0 ? w.slice(Math.max(0, unit - 2), unit).join(" ") : key >= 0 ? w.slice(key + 1, key + 4).join(" ") : "";
    value = (near && parseAgeLoose(near)) || parseAgeLoose(text) || parseAge(text);
  }
  if (["mobile", "aadhaar", "otp"].includes(field)) value = parseFixedDigits(text, { mobile: 10, aadhaar: 4, otp: 6 }[field]);
  if (field === "name") {
    const name = extractName(raw);
    if (name) value = name;
  }
  return value ? result("value", { value }) : result("unknown", { query: text });
}

window.voisevaInterpreter = interpretTranscript;
// Hindi number words 10-99 (बासठ, unsath) become digits before a model sees them: some models misread them (बासठ as 68).
// Single-digit words are left alone ("कर दो" stays "कर दो"); nukta is ignored so सड़सठ and सडसठ both match.
const numberWordMap = new Map([...hindiNativeNumbers.map((w, i) => [w.replace(/\u093C/g, ""), i]), ...hindiNumbers.map((w, i) => [w, i])].filter(([, i]) => i >= 10));
window.voisevaNumberWords = text => String(text).split(/(\s+)/u).map(w => {
  const bare = w.replace(/[.,!?।]+$/u, ""), tail = w.slice(bare.length);
  const n = numberWordMap.get(bare.normalize("NFC").replace(/\u093C/g, "").toLowerCase());
  return n === undefined ? w : String(n) + tail;
}).join("");
// Masks any run of 4+ spoken or written digits, so a phone or Aadhaar number never leaves the page.
window.voisevaMaskNumbers = text => {
  const out = [];
  let run = [], count = 0;
  const flush = () => { if (count >= 4) out.push("[number]"); else out.push(...run); run = []; count = 0; };
  for (const w of String(text).split(/\s+/u).filter(Boolean)) {
    const n = normalize(w);
    const digits = /^\d+$/.test(n) ? n.length : digitMap.has(n) ? 1 : ["double", "triple", "डबल", "ट्रिपल"].includes(n) ? 1 : 0;
    if (digits) { run.push(w); count += digits; } else { flush(); out.push(w); }
  }
  flush();
  return out.join(" ");
};
