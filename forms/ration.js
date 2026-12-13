"use strict";
// Form: new ration card application (National Food Security Act). A plain form file: no special code.
// Questions are in Hindi and English; other languages fall back to English.
{
  const form = {
    id: "ration",
    name: "Ration card",
    idPrefix: "RC-2026-",
    page: {
      title: "VoiSeva | Ration card application",
      eyebrow: "FOOD & CIVIL SUPPLIES · DEMO",
      heading: "Apply for a<br> ration card",
      intro: "Say where you live and who is in your family; VoiSeva fills in the application with you.",
      formEyebrow: "RATION CARD APPLICATION",
      reviewTitle: "Review application",
      reviewDescription: "Check the details before submitting the application.",
      doneTitle: "Application submitted",
      doneDescription: "Your demo application has been submitted.",
      submit: "Submit application",
      again: "New application",
      idLabel: "APPLICATION NUMBER",
      share: "VoiSeva demo ration card application",
      typeHint: "e.g. Patna mein rehte hain, PHH card chahiye",
      summary: ["cardType", "district", "name"],
      symbol: "card",   // page artwork: an ID card instead of the hospital cross
    },
    opening: { fields: ["state", "district", "cardType"], redo: "district" },
    steps: [
      { title: "Area & card type", short: "Where you live, which card", description: "Choose your district and the type of ration card.", fields: ["state", "district", "cardType"] },
      { title: "Head of family", short: "The person the card is issued to", description: "Enter the details of the head of the family.", fields: ["name", "father", "age", "gender", "mobile", "aadhaar"] },
      { title: "Family & income", short: "Members and yearly income", description: "Tell us how many people live in the household and its yearly income.", fields: ["members", "income"] },
      { title: "Mobile verification", short: "Verify with a demo OTP", description: "Enter the six-digit code. Use 123456 for this demo.", fields: ["otp"] },
    ],
    prompts: {
      personalAnswer: {
        "hi-IN": "Yeh naam aapko batana hoga.",
        "hiSpeech": "यह नाम आपको बताना होगा।",
        "en-IN": "Please give the person's actual name.",
      },
      welcome: {
        "hi-IN": "Main ration card ka form bharne mein madad karunga. Kis zile mein rehte hain, aur kaunsa card chahiye?",
        "hiSpeech": "मैं राशन कार्ड का फ़ॉर्म भरने में मदद करूँगा। किस ज़िले में रहते हैं, और कौनसा कार्ड चाहिए?",
        "en-IN": "I'll help you apply for a ration card. Which district do you live in, and which card do you need?",
      },
    },
    // Field order here decides which field an "edit" means when several match: "पिता का नाम बदलो" is father, not name.
    fields: {
      state: {
        choiceHelp: {
          "en-IN": "Which state do you live in? Say its name or number.",
          "hi-IN": "Aap kis rajya mein rehte hain? Naam ya number boliye.",
          hiSpeech: "आप किस राज्य में रहते हैं? नाम या नंबर बोलिए।",
        },
        type: "choice", label: "State", terms: ["state", "rajya", "राज्य", "प्रदेश"],
        options: {
          Delhi: ["delhi", "dilli", "दिल्ली", "देहली", "नई दिल्ली", "new delhi"],
          Bihar: ["bihar", "बिहार", "बिहार में"],
          "Uttar Pradesh": ["uttar pradesh", "up", "उत्तर प्रदेश", "यूपी", "यू पी"],
        },
        say: { Delhi: { hiSpeech: "दिल्ली" }, Bihar: { hiSpeech: "बिहार" }, "Uttar Pradesh": { hiSpeech: "उत्तर प्रदेश" } },
        ask: { "hi-IN": "Kaunse rajya mein rehte hain?", "hiSpeech": "कौनसे राज्य में रहते हैं?", "en-IN": "Which state do you live in?" },
        labels: { "hi-IN": "Rajya", "hiSpeech": "राज्य" },
      },
      district: {
        choiceHelp: {
          "en-IN": "Choose your home district by name or number. Check your address if unsure.",
          "hi-IN": "Apne zile ka naam ya number boliye. Pata nahin hai toh apna address dekh lijiye.",
          hiSpeech: "अपने ज़िले का नाम या नंबर बोलिए। पता नहीं है तो अपना पता देख लीजिए।",
        },
        type: "choice", label: "District", terms: ["district", "zila", "jila", "ज़िला", "जिला", "जिले", "ज़िले"],
        parent: "state", fuzzy: true,
        within: { "New Delhi": "Delhi", "South Delhi": "Delhi", "East Delhi": "Delhi", Patna: "Bihar", Gaya: "Bihar", Muzaffarpur: "Bihar", Lucknow: "Uttar Pradesh", Varanasi: "Uttar Pradesh", Gorakhpur: "Uttar Pradesh" },
        options: {
          "New Delhi": ["new delhi", "नई दिल्ली", "न्यू दिल्ली"],
          "South Delhi": ["south delhi", "साउथ दिल्ली", "दक्षिण दिल्ली", "मालवीय नगर", "साकेत"],
          "East Delhi": ["east delhi", "ईस्ट दिल्ली", "पूर्वी दिल्ली", "शाहदरा", "लक्ष्मी नगर"],
          Patna: ["patna", "पटना"],
          Gaya: ["gaya", "गया जी", "गया ज़िला", "गया जिला", "बोधगया"],
          Muzaffarpur: ["muzaffarpur", "मुजफ्फरपुर", "मुज़फ़्फ़रपुर", "मुजफ्फरपुर"],
          Lucknow: ["lucknow", "lakhnau", "लखनऊ", "लखनउ"],
          Varanasi: ["varanasi", "banaras", "benares", "kashi", "वाराणसी", "बनारस", "काशी"],
          Gorakhpur: ["gorakhpur", "गोरखपुर"],
        },
        say: { "New Delhi": { hiSpeech: "नई दिल्ली" }, "South Delhi": { hiSpeech: "साउथ दिल्ली" }, "East Delhi": { hiSpeech: "ईस्ट दिल्ली" }, Patna: { hiSpeech: "पटना" }, Gaya: { hiSpeech: "गया" }, Muzaffarpur: { hiSpeech: "मुज़फ़्फ़रपुर" }, Lucknow: { hiSpeech: "लखनऊ" }, Varanasi: { hiSpeech: "वाराणसी" }, Gorakhpur: { hiSpeech: "गोरखपुर" } },
        ask: { "hi-IN": "Kaunsa zila?", "hiSpeech": "कौनसा ज़िला?", "en-IN": "Which district?" },
        labels: { "hi-IN": "Zila", "hiSpeech": "ज़िला" },
      },
      cardType: {
        explicitChoice: true,
        choiceHelp: {
          "en-IN": "I can't determine eligibility. Check your category with the ration office if unsure. Say its name or number.",
          "hi-IN": "Main yogyata tay nahi kar sakta. Shak ho toh ration daftar se poochhein. Card ka naam ya number boliye.",
          hiSpeech: "मैं पात्रता तय नहीं कर सकता। संदेह हो तो राशन दफ़्तर से पूछें। कार्ड का नाम या नंबर बोलिए।",
        },
        type: "choice", label: "Card type", terms: ["card type", "card", "कार्ड", "प्रकार"],
        options: {
          "Priority Household (PHH)": ["phh", "p h h", "priority", "priority household", "पीएचएच", "पी एच एच", "प्राथमिकता", "प्राथमिक", "प्रायोरिटी", "गुलाबी", "गुलाबी कार्ड", "बीपीएल", "bpl"],
          "Antyodaya (AAY)": ["aay", "a a y", "antyodaya", "antodaya", "अंत्योदय", "अन्त्योदय", "अंतोदय", "एएवाई", "ए ए वाई", "पीला", "पीला कार्ड", "पीले"],
        },
        say: {
          "Priority Household (PHH)": { "hi-IN": "PHH (praathmikta parivaar)", hiSpeech: "पी एच एच, प्राथमिकता परिवार" },
          "Antyodaya (AAY)": { "hi-IN": "Antyodaya", hiSpeech: "अंत्योदय" },
        },
        ask: { "hi-IN": "Kaunsa card chahiye?", "hiSpeech": "कौनसा कार्ड चाहिए?", "en-IN": "Which card do you need?" },
        labels: { "hi-IN": "Card", "hiSpeech": "कार्ड" },
      },
      father: {
        type: "name", label: "Father's or husband's name", terms: ["father", "husband", "pita", "pati", "पिता", "पति", "पिताजी", "पापा"],
        ask: { "hi-IN": "Unke pita ya pati ka naam boliye.", "hiSpeech": "उनके पिता या पति का नाम बोलिए।", "en-IN": "Say their father's or husband's name." },
        labels: { "hi-IN": "Pita ya pati", "hiSpeech": "पिता या पति" },
      },
      name: {
        type: "name", label: "Head of family", terms: ["name", "naam", "नाम", "मुखिया"],
        ask: { "hi-IN": "Parivaar ke mukhiya ka naam boliye.", "hiSpeech": "परिवार के मुखिया का नाम बोलिए।", "en-IN": "Say the name of the head of the family." },
        labels: { "hi-IN": "Mukhiya", "hiSpeech": "मुखिया" },
      },
      age: {
        type: "number", label: "Age", min: 18, max: 120, terms: ["age", "umar", "umr", "उम्र", "उमर", "एज"],
        ask: { "hi-IN": "Mukhiya ki umar kitni hai?", "hiSpeech": "मुखिया की उम्र कितनी है?", "en-IN": "How old is the head of the family?" },
        labels: { "hi-IN": "Umar", "hiSpeech": "उम्र" },
      },
      gender: {
        type: "choice", label: "Gender", terms: ["gender", "ling", "लिंग", "जेंडर"],
        options: {
          Male: ["male", "man", "purush", "aadmi", "mard", "पुरुष", "मर्द", "मेल", "आदमी", "लड़का", "पापा", "पिता", "पति", "भाई", "बेटा", "जेंट्स"],
          Female: ["female", "woman", "lady", "mahila", "aurat", "महिला", "औरत", "फीमेल", "फ़ीमेल", "स्त्री", "लेडी", "मां", "माँ", "मम्मी", "पत्नी", "बहन", "बेटी", "लड़की"],
          Other: ["other", "anya", "transgender", "अन्य", "अदर", "ट्रांसजेंडर"],
        },
        ask: { "hi-IN": "Mukhiya ka gender boliye.", "hiSpeech": "मुखिया का जेंडर बोलिए।", "en-IN": "Say the gender of the head of the family." },
        labels: { "hi-IN": "Gender", "hiSpeech": "जेंडर" },
      },
      mobile: {
        type: "digits", size: 10, label: "Mobile number", terms: ["mobile", "phone", "मोबाइल", "फोन", "नंबर"],
        ask: { "hi-IN": "Das ankon ka mobile number boliye.", "hiSpeech": "दस अंकों का मोबाइल नंबर बोलिए।", "en-IN": "Say the ten-digit mobile number." },
        labels: { "hi-IN": "Mobile", "hiSpeech": "मोबाइल" },
      },
      aadhaar: {
        type: "digits", size: 4, quiet: true, label: "Last 4 Aadhaar digits", placeholder: "4 digits", terms: ["aadhaar", "aadhar", "आधार"],
        ask: { "hi-IN": "Mukhiya ke Aadhaar ke aakhiri chaar ank boliye.", "hiSpeech": "मुखिया के आधार के आख़िरी चार अंक बोलिए।", "en-IN": "Say the last four digits of their Aadhaar." },
        labels: { "hi-IN": "Aadhaar ke aakhiri chaar ank", "hiSpeech": "आधार के आख़िरी चार अंक" },
      },
      members: {
        type: "number", label: "Family members", min: 1, max: 30, terms: ["members", "family", "sadasya", "सदस्य", "परिवार", "लोग"],
        ask: { "hi-IN": "Parivaar mein kitne log hain?", "hiSpeech": "परिवार में कितने लोग हैं?", "en-IN": "How many people live in the family?" },
        labels: { "hi-IN": "Parivaar ke log", "hiSpeech": "परिवार के लोग" },
      },
      income: {
        type: "choice", label: "Yearly family income", terms: ["income", "aay", "आय", "आमदनी", "कमाई", "इनकम", "तनख्वाह"],
        options: {
          "Up to ₹1 lakh": ["एक लाख तक", "1 लाख तक", "लाख तक", "एक लाख से कम", "1 लाख से कम", "लाख से कम", "पचास हजार", "पचास हज़ार", "50 हजार", "50 हज़ार", "50000", "ek lakh tak", "up to 1 lakh", "below 1 lakh"],
          "₹1–3 lakh": ["एक से तीन लाख", "1 से 3 लाख", "दो लाख", "2 लाख", "डेढ़ लाख", "ढाई लाख", "तीन लाख तक", "3 लाख तक", "1 to 3 lakh", "do lakh"],
          "Above ₹3 lakh": ["तीन लाख से ज्यादा", "तीन लाख से ज़्यादा", "3 लाख से ज्यादा", "3 लाख से ज़्यादा", "तीन लाख से अधिक", "3 लाख से अधिक", "चार लाख", "4 लाख", "पांच लाख", "पाँच लाख", "5 लाख", "above 3 lakh"],
        },
        say: {
          "Up to ₹1 lakh": { "hi-IN": "Ek lakh tak", hiSpeech: "एक लाख तक" },
          "₹1–3 lakh": { "hi-IN": "Ek se teen lakh", hiSpeech: "एक से तीन लाख" },
          "Above ₹3 lakh": { "hi-IN": "Teen lakh se zyada", hiSpeech: "तीन लाख से ज़्यादा", "en-IN": "Above 3 lakh rupees" },
        },
        ask: { "hi-IN": "Parivaar ki saal bhar ki kamaai? Ek lakh tak, ek se teen lakh, ya teen lakh se zyada?", "hiSpeech": "परिवार की साल भर की कमाई? एक लाख तक, एक से तीन लाख, या तीन लाख से ज़्यादा?", "en-IN": "Yearly family income: up to 1 lakh, 1 to 3 lakh, or above 3 lakh?" },
        labels: { "hi-IN": "Saalana kamaai", "hiSpeech": "सालाना कमाई" },
      },
      otp: {
        type: "otp", size: 6, verify: "123456", resetBy: "mobile", quiet: true, label: "OTP", placeholder: "6 digits", terms: ["otp", "ओटीपी"],
        ask: { "hi-IN": "Aapke phone par OTP aaya hoga. Number boliye.", "hiSpeech": "आपके फ़ोन पर ओटीपी आया होगा। नंबर बोलिए।", "en-IN": "Say the six-digit OTP sent to your phone." },
        labels: { "hi-IN": "OTP", "hiSpeech": "ओटीपी" },
      },
    },
    model: {
      task: "fills in a new ration card application (National Food Security Act)",
      submit: "submit",
      hints: {
        cardType: "Antyodaya (AAY, yellow card) is for the poorest families; Priority Household (PHH, pink card, BPL) for other eligible families. Do not choose one from income or hardship alone: only when the user names the card or its colour",
        income: "yearly income of the whole family; a monthly figure x 12 (\"महीने के 8 हज़ार\" is 96,000 a year -> Up to ₹1 lakh)",
      },
      notes: [
        '"known" holds answers already given; use it (field "district" with known state Bihar and reply "पटना" means "Patna").',
        'Field "members": the number of people in the family, including the head ("मैं, पत्नी और तीन बच्चे" is 5).',
      ],
      examples: [
        ['{"field":"start","reply":"हम पटना में रहते हैं, पीला वाला कार्ड बनवाना है"}', '{"intent":"value","value":null,"field":null,"opening":{"state":"Bihar","district":"Patna","cardType":"Antyodaya (AAY)"},"also":null}'],
        ['{"field":"father","reply":"जी पति का नाम रामलाल यादव है"}', '{"intent":"value","value":"रामलाल यादव","field":null,"opening":null,"also":null}'],
        ['{"field":"members","reply":"मैं, मेरी घरवाली और तीन बच्चे"}', '{"intent":"value","value":"5","field":null,"opening":null,"also":null}'],
      ],
    },
  };
  (globalThis.VOISEVA_FORMS ||= {}).ration = form;
}
