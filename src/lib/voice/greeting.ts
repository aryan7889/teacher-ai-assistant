import type { LanguageName } from "../languages.ts";

/** What the assistant says first. Sent with the call, because Sarvam sends no caption for a greeting set in the dashboard. */
export type CallKind = "outgoing" | "incoming" | "enquiry";

/** `outgoing` asks who is speaking and shares nothing yet. All of them say that this is an AI assistant. */
const greetings: Record<LanguageName, Record<CallKind, (name: string, institute: string) => string>> = {
  English: {
    outgoing: (name) => `Hello, I'm an AI assistant calling for your child's class teacher. Am I speaking with ${name}?`,
    incoming: (name) => `Hello ${name}, I'm the class teacher's AI assistant. What would you like to know?`,
    enquiry: (name, institute) => `Hello ${name}, I'm the AI assistant of ${institute}. What would you like to know?`,
  },
  Hindi: {
    outgoing: (name) => `नमस्ते, मैं आपके बच्चे के क्लास टीचर का AI असिस्टेंट हूँ। क्या मेरी बात ${name} से हो रही है?`,
    incoming: (name) => `नमस्ते ${name}, मैं क्लास टीचर का AI असिस्टेंट हूँ। आप क्या जानना चाहेंगे?`,
    enquiry: (name, institute) => `नमस्ते ${name}, मैं ${institute} का AI असिस्टेंट हूँ। आप क्या जानना चाहेंगे?`,
  },
  Bengali: {
    outgoing: (name) => `নমস্কার, আমি আপনার সন্তানের ক্লাস টিচারের AI অ্যাসিস্ট্যান্ট। আমি কি ${name}-এর সঙ্গে কথা বলছি?`,
    incoming: (name) => `নমস্কার ${name}, আমি ক্লাস টিচারের AI অ্যাসিস্ট্যান্ট। আপনি কী জানতে চান?`,
    enquiry: (name, institute) => `নমস্কার ${name}, আমি ${institute}-এর AI অ্যাসিস্ট্যান্ট। আপনি কী জানতে চান?`,
  },
  Gujarati: {
    outgoing: (name) => `નમસ્તે, હું તમારા બાળકના ક્લાસ ટીચરનો AI આસિસ્ટન્ટ છું. શું હું ${name} સાથે વાત કરી રહ્યો છું?`,
    incoming: (name) => `નમસ્તે ${name}, હું ક્લાસ ટીચરનો AI આસિસ્ટન્ટ છું. તમે શું જાણવા માંગો છો?`,
    enquiry: (name, institute) => `નમસ્તે ${name}, હું ${institute}નો AI આસિસ્ટન્ટ છું. તમે શું જાણવા માંગો છો?`,
  },
  Kannada: {
    outgoing: (name) => `ನಮಸ್ಕಾರ, ನಾನು ನಿಮ್ಮ ಮಗುವಿನ ಕ್ಲಾಸ್ ಟೀಚರ್ ಅವರ AI ಅಸಿಸ್ಟೆಂಟ್. ನಾನು ${name} ಅವರ ಜೊತೆ ಮಾತನಾಡುತ್ತಿದ್ದೇನೆಯೇ?`,
    incoming: (name) => `ನಮಸ್ಕಾರ ${name}, ನಾನು ಕ್ಲಾಸ್ ಟೀಚರ್ ಅವರ AI ಅಸಿಸ್ಟೆಂಟ್. ನೀವು ಏನು ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ?`,
    enquiry: (name, institute) => `ನಮಸ್ಕಾರ ${name}, ನಾನು ${institute} ನ AI ಅಸಿಸ್ಟೆಂಟ್. ನೀವು ಏನು ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ?`,
  },
  Malayalam: {
    outgoing: (name) => `നമസ്കാരം, ഞാൻ നിങ്ങളുടെ കുട്ടിയുടെ ക്ലാസ് ടീച്ചറുടെ AI അസിസ്റ്റന്റ് ആണ്. ഞാൻ സംസാരിക്കുന്നത് ${name} നോടാണോ?`,
    incoming: (name) => `നമസ്കാരം ${name}, ഞാൻ ക്ലാസ് ടീച്ചറുടെ AI അസിസ്റ്റന്റ് ആണ്. നിങ്ങൾക്ക് എന്താണ് അറിയേണ്ടത്?`,
    enquiry: (name, institute) => `നമസ്കാരം ${name}, ഞാൻ ${institute} ന്റെ AI അസിസ്റ്റന്റ് ആണ്. നിങ്ങൾക്ക് എന്താണ് അറിയേണ്ടത്?`,
  },
  Marathi: {
    outgoing: (name) => `नमस्कार, मी तुमच्या मुलाच्या क्लास टीचरचा AI असिस्टंट आहे. मी ${name} यांच्याशी बोलत आहे का?`,
    incoming: (name) => `नमस्कार ${name}, मी क्लास टीचरचा AI असिस्टंट आहे. तुम्हाला काय जाणून घ्यायचे आहे?`,
    enquiry: (name, institute) => `नमस्कार ${name}, मी ${institute} चा AI असिस्टंट आहे. तुम्हाला काय जाणून घ्यायचे आहे?`,
  },
  Tamil: {
    outgoing: (name) => `வணக்கம், நான் உங்கள் குழந்தையின் கிளாஸ் டீச்சரின் AI அசிஸ்டென்ட். நான் ${name} அவர்களுடன் பேசுகிறேனா?`,
    incoming: (name) => `வணக்கம் ${name}, நான் கிளாஸ் டீச்சரின் AI அசிஸ்டென்ட். நீங்கள் என்ன தெரிந்துகொள்ள விரும்புகிறீர்கள்?`,
    enquiry: (name, institute) => `வணக்கம் ${name}, நான் ${institute} உடைய AI அசிஸ்டென்ட். நீங்கள் என்ன தெரிந்துகொள்ள விரும்புகிறீர்கள்?`,
  },
  Telugu: {
    outgoing: (name) => `నమస్కారం, నేను మీ పిల్లల క్లాస్ టీచర్ యొక్క AI అసిస్టెంట్‌ని. నేను ${name} గారితో మాట్లాడుతున్నానా?`,
    incoming: (name) => `నమస్కారం ${name} గారు, నేను క్లాస్ టీచర్ యొక్క AI అసిస్టెంట్‌ని. మీరు ఏమి తెలుసుకోవాలనుకుంటున్నారు?`,
    enquiry: (name, institute) => `నమస్కారం ${name} గారు, నేను ${institute} యొక్క AI అసిస్టెంట్‌ని. మీరు ఏమి తెలుసుకోవాలనుకుంటున్నారు?`,
  },
};

export const greeting = (kind: CallKind, language: LanguageName, name: string, institute = "") => greetings[language][kind](name, institute);
