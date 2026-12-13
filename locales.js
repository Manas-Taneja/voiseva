"use strict";

const languages = { "hi-IN": "Hindi", "en-IN": "English", "ta-IN": "Tamil", "te-IN": "Telugu", "bn-IN": "Bengali", "mr-IN": "Marathi", "ml-IN": "Malayalam" };

// Messages shared by every form, in localeColumns order. A form's own questions are in forms/*.js,
// and a form can override any of these in its "prompts" (the OPD form says "book" instead of "submit").
// Keep the Hindi captions in Roman script and use Devanagari for synthesis.
const prompts = {
  welcome: ["Main form bharne mein madad kar sakta hoon. Mic dabaiye aur boliye.", "मैं फ़ॉर्म भरने में मदद कर सकता हूँ। माइक दबाइए और बोलिए।", "I can help fill in the form. Tap the mic and speak.", "படிவத்தை நிரப்ப உதவுகிறேன். மைக்கை அழுத்திப் பேசுங்கள்.", "ఫారం నింపడానికి సహాయం చేస్తాను. మైక్ నొక్కి మాట్లాడండి.", "ফর্ম পূরণ করতে সাহায্য করতে পারি। মাইকে চাপ দিয়ে বলুন।", "फॉर्म भरण्यास मदत करतो. माइक दाबून बोला.", "ഫോം പൂരിപ്പിക്കാൻ സഹായിക്കാം. മൈക്ക് അമർത്തി സംസാരിക്കൂ."],
  right: ["Sahi?", "सही?", "Is that correct?", "சரியா?", "సరేనా?", "ঠিক আছে?", "बरोबर?", "ശരിയാണോ?"],
  book: ["Form jama kar doon?", "फ़ॉर्म जमा कर दूँ?", "Shall I submit the form?", "படிவத்தைச் சமர்ப்பிக்கவா?", "ఫారం సమర్పించాలా?", "ফর্ম জমা দেব?", "फॉर्म सबमिट करू?", "ഫോം സമർപ്പിക്കട്ടെ?"],
  booked: ["Form jama ho gaya. Aavedan sankhya", "फ़ॉर्म जमा हो गया। आवेदन संख्या", "Form submitted. Application number", "சந்திப்பு முன்பதிவு செய்யப்பட்டது. பதிவு எண்", "అపాయింట్‌మెంట్ బుక్ అయింది. బుకింగ్ ఐడీ", "অ্যাপয়েন্টমেন্ট বুক হয়েছে। বুকিং আইডি", "अपॉइंटमेंट बुक झाली. बुकिंग आयडी", "അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്തു. ബുക്കിംഗ് ഐഡി"],
  noise: ["Awaaz saaf nahi aayi, phir se boliye.", "आवाज़ साफ़ नहीं आई, फिर से बोलिए।", "I couldn't hear clearly. Please say it again.", "குரல் தெளிவாகக் கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.", "స్పష్టంగా వినిపించలేదు. మళ్లీ చెప్పండి.", "স্পষ্ট শুনতে পাইনি। আবার বলুন।", "आवाज स्पष्ट ऐकू आला नाही. पुन्हा बोला.", "ശബ്ദം വ്യക്തമായില്ല. വീണ്ടും പറയൂ."],
  wrongOtp: ["OTP galat hai, phir se boliye.", "ओटीपी ग़लत है, फिर से बोलिए।", "The OTP is incorrect. Please say it again.", "ஓடிபி தவறு. மீண்டும் சொல்லுங்கள்.", "ఓటీపీ తప్పు. మళ్లీ చెప్పండి.", "ওটিপি ভুল। আবার বলুন।", "ओटीपी चुकीचा आहे. पुन्हा सांगा.", "ഒടിപി തെറ്റാണ്. വീണ്ടും പറയൂ."],
  noMatch: ["Ye nahi mila. Inmein se chuniye:", "यह नहीं मिला। इनमें से चुनिए:", "No match. Choose from these options:", "பொருத்தம் இல்லை. இவற்றில் ஒன்றைத் தேர்ந்தெடுங்கள்:", "సరిపోలలేదు. వీటిలో ఒకటి ఎంచుకోండి:", "মেলেনি। এগুলোর মধ্যে বেছে নিন:", "जुळले नाही. यातून निवडा:", "പൊരുത്തം കിട്ടിയില്ല. ഇവയിൽ ഒന്ന് തിരഞ്ഞെടുക്കൂ:"],
  edit: ["Kaunsa jawab badalna hai?", "कौनसा जवाब बदलना है?", "Which answer would you like to change?", "எந்தப் பதிலை மாற்ற வேண்டும்?", "ఏ సమాధానం మార్చాలి?", "কোন উত্তরটি বদলাবেন?", "कोणते उत्तर बदलायचे?", "ഏത് ഉത്തരം മാറ്റണം?"],
  step: ["Step {n} of {total}.", "{total} में से चरण {n}।", "Step {n} of {total}.", "{total} இல் {n} ஆம் படி.", "{total}లో {n}వ దశ.", "{total}টির মধ্যে {n} নম্বর ধাপ।", "{total} पैकी टप्पा {n}.", "{total}ൽ {n}ാം ഘട്ടം."],
  review: ["Jaankari check kijiye.", "जानकारी जाँचिए।", "Review the details.", "முன்பதிவு விவரங்களைச் சரிபார்க்கவும்.", "బుకింగ్ వివరాలు తనిఖీ చేయండి.", "বুকিংয়ের বিবরণ যাচাই করুন।", "बुकिंगचे तपशील तपासा.", "ബുക്കിംഗ് വിവരങ്ങൾ പരിശോധിക്കൂ."],
  moreDigits: ["Baaki ank boliye.", "बाकी अंक बोलिए।", "Say the remaining digits.", "மீதி இலக்கங்களைச் சொல்லுங்கள்.", "మిగతా అంకెలు చెప్పండి.", "বাকি অঙ্কগুলো বলুন।", "उरलेले अंक बोला.", "ബാക്കി അക്കങ്ങൾ പറയൂ."],
  moreOtp: ["Chhe ank poore kijiye.", "छह अंक पूरे कीजिए।", "Finish saying the six digits.", "ஆறு இலக்கங்களையும் சொல்லுங்கள்.", "ఆరు అంకెలు పూర్తి చేయండి.", "ছয়টি অঙ্ক সম্পূর্ণ করুন।", "सहा अंक पूर्ण करा.", "ആറ് അക്കങ്ങളും പറയൂ."],
};

const localeColumns = ["hi-IN", "hiSpeech", "en-IN", "ta-IN", "te-IN", "bn-IN", "mr-IN", "ml-IN"];
