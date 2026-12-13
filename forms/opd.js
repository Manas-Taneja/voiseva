"use strict";
// Form: OPD appointment at a government hospital (the first VoiSeva form).
// A form is one file like this one: its steps, its fields (with the words people use for each value),
// the question for each field in every language, the page text, and notes for the language model.
// forms/README.md explains each setting; forms/ration.js is a smaller example with no special code.
// The OPD form also has "hooks": a little code for hospital-specific behaviour ("एम्स" without a city).
{
  const AIIMS_WORDS = ["aiims", "aims", "एम्स", "आईएमएस", "आइम्स", "ऐम्स", "ए आई आई एम एस", "एम्स्", "எய்ம்ஸ்", "এইমস"];
  const unavailableCities = ["mumbai","bombay","kolkata","calcutta","chennai","bengaluru","bangalore","hyderabad","bhopal","ranchi","kanpur","varanasi","jaipur","bhubaneswar","मुंबई","कोलकाता","चेन्नई"];
  // Department words are matched on their stem, so "ऑर्थोपेडिशियन" and "हड्डियों" still match.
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

  const appointmentClock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", hourCycle: "h23",
  });
  const appointmentLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC", day: "numeric", month: "long",
  });
  // The prototype uses demo inventory. Same-day slots stop being offered at their start time.
  function schedule(now = new Date()) {
    const { year, month, day, hour, minute } = Object.fromEntries(
      appointmentClock.formatToParts(now).map(part => [part.type, Number(part.value)]),
    );
    return Array.from({ length: 5 }, (_, offset) => {
      const date = new Date(Date.UTC(year, month - 1, day + offset - 1));
      const slots = offset === 0 ? [] : ["Morning", "Afternoon"].filter((_, index) =>
        offset > 1 || hour * 60 + minute < [9 * 60, 14 * 60][index]);
      return { label: appointmentLabel.format(date), date, slots };
    });
  }

  const form = {
    id: "opd",
    name: "OPD appointment",
    idPrefix: "OPD-",
    schedule,
    manageBooking: true,
    page: {
      title: "VoiSeva | OPD appointment booking",
      eyebrow: "GOVERNMENT HOSPITALS · DEMO",
      heading: "Book an OPD<br> appointment",
      intro: "Find a hospital, choose a department and book a visit with voice guidance.",
      formEyebrow: "OPD BOOKING FORM",
      reviewTitle: "Review appointment",
      reviewDescription: "Check the details before confirming your appointment.",
      doneTitle: "Appointment booked",
      doneDescription: "Your demo appointment is confirmed.",
      submit: "Book appointment",
      again: "New booking",
      idLabel: "BOOKING ID",
      share: "VoiSeva demo booking",
      typeHint: "e.g. AIIMS Delhi mein haddi ka doctor",
      summary: ["hospital", "department", "date", "slot"],
    },
    // The first question is open ("माइक दबाइए और बोलिए"); these fields can all be answered in it,
    // and are then read back together for one "सही है?". "redo" is asked again on a "नहीं".
    opening: { fields: ["state", "hospital", "department"], redo: "hospital" },
    steps: [
      { title: "Hospital & department", short: "Choose where to go", description: "Select the hospital and specialty for this visit.", fields: ["state", "hospital", "department"] },
      { title: "Patient details", short: "Enter the patient's information", description: "Enter the details of the person attending the appointment.", fields: ["name", "age", "gender", "mobile", "aadhaar"] },
      { title: "Mobile verification", short: "Verify with a demo OTP", description: "Enter the six-digit code. Use 123456 for this demo.", fields: ["otp"] },
      { title: "Date & time", short: "Choose an available appointment", description: "Choose an available date and time for your visit.", fields: ["date", "slot"] },
    ],
    // Questions and messages that differ from the defaults in locales.js.
    prompts: {
      welcome: {
        "hi-IN": "Main form bharne mein madad kar sakta hoon. Mic dabaiye aur boliye.",
        "hiSpeech": "मैं फ़ॉर्म भरने में मदद कर सकता हूँ। माइक दबाइए और बोलिए।",
        "en-IN": "I can help fill in the form. Tap the mic and tell me which hospital and department you need.",
        "ta-IN": "படிவத்தை நிரப்ப உதவுகிறேன். மைக்கை அழுத்திப் பேசுங்கள்.",
        "te-IN": "ఫారం నింపడానికి సహాయం చేస్తాను. మైక్ నొక్కి మాట్లాడండి.",
        "bn-IN": "ফর্ম পূরণ করতে সাহায্য করতে পারি। মাইকে চাপ দিয়ে বলুন।",
        "mr-IN": "फॉर्म भरण्यास मदत करतो. माइक दाबून बोला.",
        "ml-IN": "ഫോം പൂരിപ്പിക്കാൻ സഹായിക്കാം. മൈക്ക് അമർത്തി സംസാരിക്കൂ.",
      },
      book: {
        "hi-IN": "Book karne ke liye boliye: Haan, book kar dijiye.",
        "hiSpeech": "बुक करने के लिए बोलिए: हाँ, बुक कर दीजिए।",
        "en-IN": "To confirm the appointment, say: Yes, book it.",
        "ta-IN": "ஆம், முன்பதிவு செய்யுங்கள்.",
        "te-IN": "అవును, బుక్ చేయండి.",
        "bn-IN": "হ্যাঁ, বুক করুন।",
        "mr-IN": "हो, बुक करा.",
        "ml-IN": "അതെ, ബുക്ക് ചെയ്യൂ.",
      },
      booked: {
        "hi-IN": "Appointment book ho gaya. Booking ID",
        "hiSpeech": "अपॉइंटमेंट बुक हो गया। बुकिंग आईडी",
        "en-IN": "Appointment booked. Booking ID",
        "ta-IN": "சந்திப்பு முன்பதிவு செய்யப்பட்டது. பதிவு எண்",
        "te-IN": "అపాయింట్‌మెంట్ బుక్ అయింది. బుకింగ్ ఐడీ",
        "bn-IN": "অ্যাপয়েন্টমেন্ট বুক হয়েছে। বুকিং আইডি",
        "mr-IN": "अपॉइंटमेंट बुक झाली. बुकिंग आयडी",
        "ml-IN": "അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്തു. ബുക്കിംഗ് ഐഡി",
      },
      review: {
        "hi-IN": "Booking ki jaankari check kijiye.",
        "hiSpeech": "बुकिंग की जानकारी जाँचिए।",
        "en-IN": "Review the booking details.",
        "ta-IN": "முன்பதிவு விவரங்களைச் சரிபார்க்கவும்.",
        "te-IN": "బుకింగ్ వివరాలు తనిఖీ చేయండి.",
        "bn-IN": "বুকিংয়ের বিবরণ যাচাই করুন।",
        "mr-IN": "बुकिंगचे तपशील तपासा.",
        "ml-IN": "ബുക്കിംഗ് വിവരങ്ങൾ പരിശോധിക്കൂ.",
      },
    },
    fields: {
      state: {
        type: "choice", label: "State", terms: ["state","shehar","city","शहर"],
        options: {
          "Delhi": ["delhi","dilli","दिल्ली","டெல்லி","দিল্লি","देहली","नई दिल्ली","new delhi"],
          "Bihar": ["bihar","patna","बिहार","पटना","பாட்னா","পাটনা","बिहार में"],
          "Uttar Pradesh": ["uttar pradesh","up","lucknow","lakhnau","उत्तर प्रदेश","लखनऊ","லக்னோ","লখনউ","यूपी","यू पी","लखनउ"],
        },
        say: { Delhi: { hiSpeech: "दिल्ली" }, Bihar: { hiSpeech: "बिहार" }, "Uttar Pradesh": { hiSpeech: "उत्तर प्रदेश" } },
        ask: {
        "hi-IN": "Kaunse shehar ka hospital?",
        "hiSpeech": "कौनसे शहर का अस्पताल?",
        "en-IN": "Which city is the hospital in?",
        "ta-IN": "எந்த நகரத்தில் உள்ள மருத்துவமனை?",
        "te-IN": "ఆసుపత్రి ఏ నగరంలో ఉంది?",
        "bn-IN": "কোন শহরের হাসপাতাল?",
        "mr-IN": "कोणत्या शहरातील रुग्णालय?",
        "ml-IN": "ഏത് നഗരത്തിലെ ആശുപത്രി?",
      },
        labels: {
        "hi-IN": "Rajya",
        "hiSpeech": "राज्य",
        "ta-IN": "மாநிலம்",
        "bn-IN": "রাজ্য",
        "te-IN": "రాష్ట్రం",
        "mr-IN": "राज्य",
        "ml-IN": "സംസ്ഥാനം",
      },
      },
      hospital: {
        type: "choice", label: "Hospital", terms: ["hospital","aspataal","अस्पताल","हॉस्पिटल","हस्पताल"],
        parent: "state", within: {"AIIMS New Delhi":"Delhi","Safdarjung":"Delhi","AIIMS Patna":"Bihar","IGIMS Patna":"Bihar","KGMU Lucknow":"Uttar Pradesh","SGPGI Lucknow":"Uttar Pradesh"},
        fuzzy: true,    // an unclear answer shows the closest matches instead of asking again
        options: {
        "AIIMS New Delhi": ["aiims new delhi","aiims delhi","aims delhi","एम्स दिल्ली","दिल्ली एम्स","எய்ம்ஸ் டெல்லி","ডিল্লি এইমস","দিল্লি এইমস","एम्स नई दिल्ली","एम्स न्यू दिल्ली","आईएमएस दिल्ली","आइम्स दिल्ली","ऐम्स दिल्ली","ए आई आई एम एस दिल्ली"],
        "Safdarjung": ["safdarjung","safdarjang","सफदरजंग","सफ़दरजंग","सफदर जंग","सफ़दर जंग","सफदरगंज","safdar jung","वीएमएमसी","vmmc"],
        "AIIMS Patna": ["aiims patna","aims patna","एम्स पटना","पटना एम्स","आईएमएस पटना","आइम्स पटना","ऐम्स पटना","पटना आईएमएस"],
        "IGIMS Patna": ["igims patna","igims","आईजीआईएमएस","आई जी आई एम एस","आईजीम्स","आईजीएमएस","इगिम्स","आईजीआईएमएस पटना","इंदिरा गांधी","इंदिरा गाँधी","indira gandhi","इग्म्स","आइजीम्स","आईजीम्स","आई जी एम एस","इगिम्स पटना","igms"],
        "KGMU Lucknow": ["kgmu lucknow","kgmu","केजीएमयू","king george","के जी एम यू","केजीएमसी","किंग जॉर्ज","किंग जार्ज","मेडिकल कॉलेज लखनऊ","king george medical"],
        "SGPGI Lucknow": ["sgpgi lucknow","sgpgi","एसजीपीजीआई","sanjay gandhi","एस जी पी जी आई","पीजीआई लखनऊ","लखनऊ पीजीआई","संजय गांधी","संजय गाँधी","पीजीआई","pgi lucknow","pgi"],
      },
        // Once the state is known, the question names its hospitals.
        askWithin: { caption: "{parent} mein kaunsa aspatal? {options}?", speech: "{parent} में कौनसा अस्पताल? {options}?" },
        short: { "AIIMS New Delhi": { "hi-IN": "AIIMS Delhi" } },
        ask: {
        "hi-IN": "Hospital ka naam boliye.",
        "hiSpeech": "अस्पताल का नाम बोलिए।",
        "en-IN": "Say the hospital name.",
        "ta-IN": "மருத்துவமனையின் பெயரைச் சொல்லுங்கள்.",
        "te-IN": "ఆసుపత్రి పేరు చెప్పండి.",
        "bn-IN": "হাসপাতালের নাম বলুন।",
        "mr-IN": "रुग्णालयाचे नाव सांगा.",
        "ml-IN": "ആശുപത്രിയുടെ പേര് പറയൂ.",
      },
        labels: {
        "hi-IN": "Hospital",
        "hiSpeech": "अस्पताल",
        "ta-IN": "மருத்துவமனை",
        "bn-IN": "হাসপাতাল",
        "te-IN": "ఆసుపత్రి",
        "mr-IN": "रुग्णालय",
        "ml-IN": "ആശുപത്രി",
      },
      },
      department: {
        type: "choice", label: "Department", terms: ["department","vibhag","विभाग","डिपार्टमेंट","डॉक्टर","துறை","বিভাগ"],
        fuzzy: true, stems: departmentStems,
        weak: ["Paediatrics"],   // "बच्चे" in "मेरे बच्चे की आँख" is not a department when another one is named
        options: {
          "General Medicine": ["general medicine","general physician","physician","medicine","fever","bukhar","बुखार","जनरल मेडिसिन","जनरल","जेनरल","जेनेरल","मेडिसिन","मेडिसीन","फिजिशियन","फ़िज़िशियन","फिजीशियन","सामान्य","सामान्य चिकित्सा","फीवर","खांसी","खाँसी","जुकाम","सर्दी","शुगर","डायबिटीज","डायबिटीज़","मधुमेह","बीपी","ब्लड प्रेशर","कमजोरी","कमज़ोरी","पेट दर्द","उल्टी","दस्त","पूरे शरीर","जनरल ओपीडी","मेडिसिन ओपीडी","अंदरूनी","अंदरूनी बीमारी","आम बीमारी","नॉर्मल डॉक्टर","सब बीमारी","मेडिसिन वाला","फैमिली डॉक्टर"],
          "Orthopaedics": ["orthopaedics","orthopedics","orthopedic","orthopaedic","ortho","haddi","hadi","bone","bone doctor","joint","knee","back pain","हड्डी","हडी","हड्डियों","हड्डियां","हड्डियाँ","हड्डी का डॉक्टर","हड्डी रोग","ऑर्थोपेडिक","ऑर्थोपेडिक्स","आर्थोपेडिक","ऑर्थो","आर्थो","ओर्थोपेडिक","बोन","बोन डॉक्टर","जोड़","जोड़ों","जोड़ों","घुटना","घुटने","घुटनों","कमर","कमर दर्द","पीठ","पीठ दर्द","फ्रैक्चर","फ्रेक्चर","मोच","कंधा","कंधे","रीढ़","रीढ","गठिया","எலும்பு","எலும்பு மருத்துவர்","হাড়","হাড়ের ডাক্তার","ఎముక","हाड","അസ്ഥി","जॉइंट","ज्वाइंट","जोड़ों का दर्द"],
          "Cardiology": ["cardiology","cardiac","cardio","cardiologist","heart","dil","दिल","हार्ट","कार्डियोलॉजी","कार्डियोलोजी","कार्डियोलॉजिस्ट","कार्डियक","कार्डियो","दिल का डॉक्टर","हृदय","ह्रदय","हृदय रोग","सीने","सीने में दर्द","छाती","छाती में दर्द","धड़कन","हार্ট अटैक","हार्ट अटैक","হৃদরোগ","இதயம்","सीना","सीना में दर्द","हृदयरोग"],
          "ENT": ["ent","e n t","kaan","ear","nose","throat","gala","naak","कान","गला","नाक","ईएनटी","ई एन टी","ई.एन.टी","गले","कान नाक गला","नाक कान गला","सुनाई","साइनस","टॉन्सिल","नकसीर","ईयर नोज थ्रोट","ईयर नोज","ईयर","नोज","थ्रोट"],
          "Eye": ["eye","eyes","ophthalmology","aankh","ankh","आंख","आँख","आंखों","आँखों","आंखें","आँखें","आई डॉक्टर","आई स्पेशलिस्ट","आई ओपीडी","आई विभाग","नेत्र","नेत्र रोग","चश्मा","चश्मे","मोतियाबिंद","ऑप्थल्मोलॉजी","ऑप्थैल्मोलॉजी","नज़र","नजर","धुंधला","চোখ","கண்","आई डिपार्टमेंट","नेत्र विशेषज्ञ","eye department","आय डॉक्टर","आय डिपार्टमेंट"],
          "Skin": ["skin","dermatology","dermatologist","twacha","त्वचा","स्किन","चमड़ी","चमड़ा","चमड़े","चमड़ी","खाल","चर्म","चर्म रोग","डर्मेटोलॉजी","डर्मेटोलॉजिस्ट","डर्मा","खुजली","दाने","दाद","फुंसी","एग्जिमा","एक्जिमा","फफोले","मुंहासे","চর্ম","தோல்","पिंपल","पिंपल्स","रैश","रैशेज","चकत्ते"],
          "Paediatrics": ["paediatrics","pediatrics","pediatric","child specialist","child","baby","bachchon","bachcha","बच्चे","बच्चों","बच्चा","बच्ची","बच्चों का डॉक्टर","बाल रोग","शिशु","नवजात","पीडियाट्रिक","पीडियाट्रिक्स","पेडियाट्रिक","पेडियाट्रिक्स","चाइल्ड","बेबी","किड्स","किड्स स्पेशलिस्ट","चिल्ड्रन","चिल्ड्रेन","बाल चिकित्सक","बच्चो","बच्चो का","बच्चों वाला"],
          "Gynaecology": ["gynaecology","gynecology","gynaecologist","gynecologist","gyno","gynae","स्त्री रोग","गायनी","गाइनी","गायनो","गाइनो","गायनोकोलॉजी","गायनेकोलॉजी","गाइनेकोलॉजी","गायनेक","लेडी डॉक्टर","लेडीज डॉक्टर","लेडीज़ डॉक्टर","लेडीज","लेडीज़","महिला रोग","महिला विभाग","महिला डॉक्टर","प्रसूति","प्रसव","डिलीवरी","प्रेग्नेंसी","प्रेगनेंसी","गर्भ","गर्भावस्था","औरतों","औरतों वाले","औरत का डॉक्टर","फीमेल डॉक्टर","महावारी","पीरियड","फीमेल ओपीडी","फीमेल डिपार्टमेंट","महिला ओपीडी","महिला चिकित्सक","बच्चेदानी","माहवारी","प्रेग्नेंट","पेट में बच्चे","पेट में बच्चा","ladies doctor","ladies","लेडीज ओपीडी","औरत के डॉक्टर","औरत का"],
        },
        say: { Orthopaedics: { "hi-IN": "haddi ka vibhag", hiSpeech: "हड्डी का विभाग" } },
        ask: {
        "hi-IN": "Kaunsa vibhag chahiye?",
        "hiSpeech": "कौनसा विभाग चाहिए?",
        "en-IN": "Which department do you need?",
        "ta-IN": "எந்தத் துறை வேண்டும்?",
        "te-IN": "ఏ విభాగం కావాలి?",
        "bn-IN": "কোন বিভাগে যাবেন?",
        "mr-IN": "कोणता विभाग हवा?",
        "ml-IN": "ഏത് വിഭാഗം വേണം?",
      },
        labels: {
        "hi-IN": "Vibhag",
        "hiSpeech": "विभाग",
        "ta-IN": "துறை",
        "bn-IN": "বিভাগ",
        "te-IN": "విభాగం",
        "mr-IN": "विभाग",
        "ml-IN": "വിഭാഗം",
      },
      },
      name: {
        direct: true,
        type: "name", label: "Patient name", terms: ["patient name","name","naam","nam","नाम","பெயர்","নাম"],
        ask: {
        "hi-IN": "Mareez ka naam boliye.",
        "hiSpeech": "मरीज़ का नाम बोलिए।",
        "en-IN": "Say the patient's name.",
        "ta-IN": "நோயாளியின் பெயரைச் சொல்லுங்கள்.",
        "te-IN": "రోగి పేరు చెప్పండి.",
        "bn-IN": "রোগীর নাম বলুন।",
        "mr-IN": "रुग्णाचे नाव सांगा.",
        "ml-IN": "രോഗിയുടെ പേര് പറയൂ.",
      },
        labels: {
        "hi-IN": "Naam",
        "hiSpeech": "नाम",
        "ta-IN": "பெயர்",
        "bn-IN": "নাম",
        "te-IN": "పేరు",
        "mr-IN": "नाव",
        "ml-IN": "പേര്",
      },
      },
      age: {
        direct: true,
        type: "number", label: "Age", max: 120, terms: ["age","umar","umr","उम्र","उमर","एज","வயது","বয়স"],
        ask: {
        "hi-IN": "Umar kitni hai?",
        "hiSpeech": "उम्र कितनी है?",
        "en-IN": "How old is the patient?",
        "ta-IN": "வயது என்ன?",
        "te-IN": "వయసు ఎంత?",
        "bn-IN": "রোগীর বয়স কত?",
        "mr-IN": "वय किती आहे?",
        "ml-IN": "പ്രായം എത്ര?",
      },
        labels: {
        "hi-IN": "Umar",
        "hiSpeech": "उम्र",
        "ta-IN": "வயது",
        "bn-IN": "বয়স",
        "te-IN": "వయసు",
        "mr-IN": "वय",
        "ml-IN": "പ്രായം",
      },
      },
      gender: {
        direct: true,
        type: "choice", label: "Gender", terms: ["gender","ling","लिंग","जेंडर"],
        options: {
          "Male": ["male","man","boy","purush","aadmi","mard","gents","पुरुष","मर्द","मेल","मैन","आदमी","लड़का","लडका","जेंट्स","बेटा","भाई","पापा","पिताजी","पिता","दादा","नाना","पति","चाचा","मामा","ससुर","मुंडा","अंकल","ஆண்","পুরুষ","పురుషుడు","പുരുഷൻ","पुरुश","ladka","ladke","लड़के","मर्दाना"],
          "Female": ["female","woman","lady","girl","ladies","mahila","aurat","stree","महिला","औरत","फीमेल","फ़ीमेल","फिमेल","फीमेंल","वुमन","वूमन","स्त्री","लड़की","लडकी","लेडी","लेडीज","बेटी","बहन","मां","माँ","मम्मी","माता","माताजी","दादी","नानी","पत्नी","वाइफ","बहू","भाभी","चाची","मामी","सास","कुड़ी","बाई","आंटी","பெண்","মহিলা","নারী","మహిళ","സ്ത്രീ","ladki","लुगाई","घरवाली","बीवी","औरत जात"],
          "Other": ["other","anya","transgender","अन्य","अदर","ट्रांसजेंडर","மற்றவை","অন্যান্য"],
        },
        ask: {
        "hi-IN": "Mareez ka gender boliye.",
        "hiSpeech": "मरीज़ का जेंडर बोलिए।",
        "en-IN": "Say the patient's gender.",
        "ta-IN": "நோயாளியின் பாலினத்தைச் சொல்லுங்கள்.",
        "te-IN": "రోగి లింగం చెప్పండి.",
        "bn-IN": "রোগীর লিঙ্গ বলুন।",
        "mr-IN": "रुग्णाचे लिंग सांगा.",
        "ml-IN": "രോഗിയുടെ ലിംഗം പറയൂ.",
      },
        labels: {
        "hi-IN": "Gender",
        "hiSpeech": "जेंडर",
        "ta-IN": "பாலினம்",
        "bn-IN": "লিঙ্গ",
        "te-IN": "లింగం",
        "mr-IN": "लिंग",
        "ml-IN": "ലിംഗം",
      },
      },
      mobile: {
        type: "digits", size: 10, label: "Mobile number", terms: ["mobile","phone","मोबाइल","फोन","नंबर"],
        ask: {
        "hi-IN": "Das ankon ka mobile number boliye.",
        "hiSpeech": "दस अंकों का मोबाइल नंबर बोलिए।",
        "en-IN": "Say the ten-digit mobile number.",
        "ta-IN": "பத்து இலக்கக் கைபேசி எண்ணைச் சொல்லுங்கள்.",
        "te-IN": "పది అంకెల మొబైల్ నంబర్ చెప్పండి.",
        "bn-IN": "দশ অঙ্কের মোবাইল নম্বর বলুন।",
        "mr-IN": "दहा अंकी मोबाइल क्रमांक सांगा.",
        "ml-IN": "പത്ത് അക്ക മൊബൈൽ നമ്പർ പറയൂ.",
      },
        labels: {
        "hi-IN": "Mobile",
        "hiSpeech": "मोबाइल",
        "ta-IN": "கைபேசி",
        "bn-IN": "মোবাইল",
        "te-IN": "మొబైల్",
        "mr-IN": "मोबाइल",
        "ml-IN": "മൊബൈൽ",
      },
      },
      aadhaar: {
        type: "digits", size: 4, label: "Last 4 Aadhaar digits", placeholder: "4 digits",
        quiet: true,    // shown on screen, never read aloud in the summary
        terms: ["aadhaar","aadhar","आधार"],
        ask: {
        "hi-IN": "Aadhaar ke aakhiri chaar ank boliye.",
        "hiSpeech": "आधार के आख़िरी चार अंक बोलिए।",
        "en-IN": "Say the last four digits of Aadhaar.",
        "ta-IN": "ஆதாரின் கடைசி நான்கு இலக்கங்களைச் சொல்லுங்கள்.",
        "te-IN": "ఆధార్ చివరి నాలుగు అంకెలు చెప్పండి.",
        "bn-IN": "আধারের শেষ চারটি অঙ্ক বলুন।",
        "mr-IN": "आधारचे शेवटचे चार अंक सांगा.",
        "ml-IN": "ആധാറിന്റെ അവസാന നാല് അക്കങ്ങൾ പറയൂ.",
      },
        labels: {
        "hi-IN": "Aadhaar ke aakhiri chaar ank",
        "hiSpeech": "आधार के आख़िरी चार अंक",
        "ta-IN": "ஆதார் கடைசி நான்கு இலக்கங்கள்",
        "bn-IN": "আধারের শেষ চার অঙ্ক",
        "te-IN": "ఆధార్ చివరి నాలుగు అంకెలు",
        "mr-IN": "आधारचे शेवटचे चार अंक",
        "ml-IN": "ആധാറിന്റെ അവസാന നാല് അക്കങ്ങൾ",
      },
      },
      otp: {
        type: "otp", size: 6, verify: "123456", resetBy: "mobile", label: "OTP", placeholder: "6 digits",
        quiet: true, terms: ["otp","ओटीपी"],
        ask: {
        "hi-IN": "Aapke phone par OTP aaya hoga. Number boliye.",
        "hiSpeech": "आपके फ़ोन पर ओटीपी आया होगा। नंबर बोलिए।",
        "en-IN": "Say the six-digit OTP sent to your phone.",
        "ta-IN": "தொலைபேசிக்கு வந்த ஆறு இலக்க ஓடிபியைச் சொல்லுங்கள்.",
        "te-IN": "ఫోన్‌కు వచ్చిన ఆరు అంకెల ఓటీపీ చెప్పండి.",
        "bn-IN": "ফোনে আসা ছয় অঙ্কের ওটিপি বলুন।",
        "mr-IN": "फोनवर आलेला सहा अंकी ओटीपी सांगा.",
        "ml-IN": "ഫോണിൽ വന്ന ആറ് അക്ക ഒടിപി പറയൂ.",
      },
        labels: {
        "hi-IN": "OTP",
        "hiSpeech": "ओटीपी",
        "ta-IN": "ஓடிபி",
        "bn-IN": "ওটিপি",
        "te-IN": "ఓటీపీ",
        "mr-IN": "ओटीपी",
        "ml-IN": "ഒടിപി",
      },
      },
      date: {
        type: "date", label: "Appointment date", buttons: true, direct: true,
        get options() { return schedule().filter(day => day.slots.length).map(day => day.label); },
        terms: ["date","tareekh","tarikh","तारीख","तारीख़","डेट","दिन"],
        labels: {
        "hi-IN": "Tareekh",
        "hiSpeech": "तारीख़",
        "ta-IN": "தேதி",
        "bn-IN": "তারিখ",
        "te-IN": "తేదీ",
        "mr-IN": "तारीख",
        "ml-IN": "തീയതി",
      },
      },
      slot: {
        type: "choice", label: "Time slot", buttons: true, resetBy: "date", terms: ["slot","time","samay","समय","टाइम","स्लॉट"],
        options: {
          "Morning": ["morning","subah","savere","सुबह","सवेरे","मॉर्निंग","मोर्निंग","सुबह का","सुबह वाला","காலை","সকাল","ఉదయం","सकाळ","രാവിലെ","सबेरे","सवेरा","भोर","सुबह सुबह","एएम","am","ए एम","मॉर्निंग में","मोर्निंग","सुबहे","सुबह वाला","सुबह को"],
          "Afternoon": ["afternoon","dopahar","दोपहर","दुपहर","आफ्टरनून","दोपहर का","दोपहर वाला","dupahar","மதியம்","দুপুর","మధ్యాహ్నం","दुपार","ഉച്ചയ്ക്ക്","दो पहर","दुपहर","दोपहरिया","दुपहरिया","आफ्टर नून","आफ़्टरनून","पीएम","pm","पी एम","लंच के बाद","दोपहर में","डोपहर","दुपहर वाला","दोपहर को"],
        },
        say: {
          Morning: ["Subah", "सुबह", "Morning", "காலை", "ఉదయం", "সকাল", "सकाळ", "രാവിലെ"],
          Afternoon: ["Dopahar", "दोपहर", "Afternoon", "மதியம்", "మధ్యాహ్నం", "দুপুর", "दुपार", "ഉച്ചയ്ക്ക്"],
        },
        ask: {
        "hi-IN": "Subah ya dopahar?",
        "hiSpeech": "सुबह या दोपहर?",
        "en-IN": "Morning or afternoon?",
        "ta-IN": "காலையா அல்லது மதியமா?",
        "te-IN": "ఉదయమా లేక మధ్యాహ్నమా?",
        "bn-IN": "সকাল না দুপুর?",
        "mr-IN": "सकाळ की दुपार?",
        "ml-IN": "രാവിലെയോ ഉച്ചയ്ക്കോ?",
      },
        labels: {
        "hi-IN": "Samay",
        "hiSpeech": "समय",
        "ta-IN": "நேரம்",
        "bn-IN": "সময়",
        "te-IN": "సమయం",
        "mr-IN": "वेळ",
        "ml-IN": "സമയം",
      },
      },
    },
    // How spoken output should pronounce some words.
    speak: [{ find: "AIIMS", hi: "एम्स", other: "Aims" }, { find: "IGIMS", say: "I G I M S" }],
    // For the language model (core.mjs builds its instructions from this file).
    model: {
      task: "books a government hospital OPD appointment",
      submit: "book",
      hints: {
        department: "map lay terms: bones/joints -> Orthopaedics, heart/chest pain -> Cardiology, ear/nose/throat -> ENT, eyes -> Eye, skin/rash -> Skin, children -> Paediatrics, pregnancy/women's problems -> Gynaecology, fever/general illness -> General Medicine",
      },
      notes: [
        '"known" holds answers already given; use it (field "hospital" with known state Delhi and reply "एम्स" means "AIIMS New Delhi"; with Bihar, "AIIMS Patna").',
      ],
      examples: [
        ['{"field":"start","reply":"मेरे पापा की हड्डी टूट गई है"}', '{"intent":"value","value":null,"field":null,"opening":{"state":null,"hospital":null,"department":"Orthopaedics"},"also":null}'],
        ['{"field":"age","confirming":true,"reply":"बुखार नहीं उतर रहा हाँ उम्र सही है"}', '{"intent":"yes","value":null,"field":null,"opening":null,"also":null}'],
        ['{"field":"name","reply":"जी मेरा नाम सुनीता देवी है"}', '{"intent":"value","value":"सुनीता देवी","field":null,"opening":null,"also":null}'],
      ],
    },
  };

  // Hospital-specific behaviour. Runs in the browser only; interpreter.js provides lookup/contains/canon.
  let expectAIIMS = false;   // "एम्स" was said before the city: pick that city's AIIMS once the city is known
  function parseLocation(text, stateHint) {
    const f = form.fields;
    const state = lookup(text, f.state.options) || stateHint;
    let hospital = lookup(text, f.hospital.options);
    if (!hospital && state && AIIMS_WORDS.some(alias => contains(text, alias))) {
      hospital = Object.keys(f.hospital.options).find(name => f.hospital.within[name] === state && name.startsWith("AIIMS"));
    }
    const hospitalState = f.hospital.within[hospital];
    return { state: hospitalState || state, hospital, department: lookup(canon(text, f.department.stems), f.department.options, f.department.weak) };
  }
  form.hooks = {
    reset() { expectAIIMS = false; },
    // Offline understanding of the opening reply and of the state and hospital questions.
    interpret(text, { field, state, matching, result }) {
      if (!["start", "state", "hospital"].includes(field)) return;
      const found = parseLocation(text, field === "state" ? undefined : state);
      const aiims = matching(AIIMS_WORDS);
      if (field === "start") {
        const knownUnavailable = matching(unavailableCities);
        const genericRequest = Boolean(found.department) && !matching(["hospital", "aspataal", "clinic", "अस्पताल", "மருத்துவமனை", "হাসপাতাল"]);
        return result("start", { values: found, needsCity: !found.state && !knownUnavailable && (aiims || genericRequest), needsAIIMS: aiims && !knownUnavailable, query: text });
      }
      if (found[field]) return result("value", { value: found[field] });
      if (field === "hospital" && aiims && !found.state && !matching(unavailableCities)) return result("city");
      return result("unknown", { query: text });
    },
    // The language model found opening values: "एम्स" without a city still needs the city.
    fromModel(values, text) {
      const aiims = /aiims|एम्स|आईएमएस|आइम्स/i.test(text);
      return { needsCity: !values.state && aiims, needsAIIMS: aiims };
    },
    // What to ask after the opening reply.
    start(result, app) {
      for (const key of form.opening.fields) if (result.values[key]) app.record(key, result.values[key]);
      expectAIIMS = result.needsCity && result.needsAIIMS;
      if (result.needsCity) { app.setField("state"); return app.show(); }
      if (!app.values.hospital) {
        app.setField("hospital");
        if (app.values.state) return app.show();             // the question names that state's hospitals
        return app.suggest("hospital", result.query);
      }
      if (!app.values.department) {
        app.setField("department");
        if (/(doctor|specialist|department|vibhag|doktor|डॉक्टर|विभाग)/u.test(result.query)) return app.suggest("department", result.query);
        return app.show();
      }
      app.confirmStartIfReady();
      app.show();
    },
    intent(result, app) {
      if (result.intent !== "city") return false;
      expectAIIMS = true;
      app.setField("state");
      app.show();
      return true;
    },
    taken(key, value, app) {
      if (key !== "state" || !expectAIIMS) return;
      const match = Object.keys(form.fields.hospital.options).find(name => form.fields.hospital.within[name] === value && name.startsWith("AIIMS"));
      if (match) app.record("hospital", match);
      expectAIIMS = false;
    },
  };
  (globalThis.VOISEVA_FORMS ||= {}).opd = form;
}
