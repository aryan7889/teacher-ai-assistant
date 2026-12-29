/**
 * The languages of a call. `name` is Sarvam's own name for it. Safe to use in the browser.
 * Voice Agents also speaks Punjabi and Odia, but in real calls it said a fee of 28,000 as 80,000 in Punjabi and garbled
 * it in Odia. Before adding a language, ask for fees in several real calls and listen.
 */
export const languageList = [
  { code: "en-IN", name: "English", label: "English" },
  { code: "hi-IN", name: "Hindi", label: "हिन्दी" },
  { code: "bn-IN", name: "Bengali", label: "বাংলা" },
  { code: "gu-IN", name: "Gujarati", label: "ગુજરાતી" },
  { code: "kn-IN", name: "Kannada", label: "ಕನ್ನಡ" },
  { code: "ml-IN", name: "Malayalam", label: "മലയാളം" },
  { code: "mr-IN", name: "Marathi", label: "मराठी" },
  { code: "ta-IN", name: "Tamil", label: "தமிழ்" },
  { code: "te-IN", name: "Telugu", label: "తెలుగు" },
] as const;

export type Language = (typeof languageList)[number]["code"];
export type LanguageName = (typeof languageList)[number]["name"];
export const languages = Object.fromEntries(languageList.map(({ code, name }) => [code, name])) as Record<Language, LanguageName>;
/** For a menu: the language's own name first, so that its speakers find it. */
export const menuLabel = ({ name, label }: (typeof languageList)[number]) => (name === label ? name : `${label} (${name})`);
