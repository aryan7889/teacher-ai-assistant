/**
 * Text to visemes. The names match the avatar's blendshapes (`viseme_*`).
 * English uses compact letter-to-sound rules; Devanagari is read phonetically.
 * Timing never comes from here: `lip-sync.ts` aligns these shapes to real audio.
 */
export const VISEMES = ["PP", "FF", "TH", "DD", "kk", "CH", "SS", "nn", "RR", "aa", "E", "I", "O", "U"] as const;
export type Viseme = (typeof VISEMES)[number];
export type Phone = Viseme | "sil";

const ENGLISH_RULES: [RegExp, Viseme[]][] = [
  [/^tion/, ["CH", "nn"]],
  [/^(tch|sch)/, ["CH"]],
  [/^igh/, ["aa", "I"]],
  [/^(sh|ch|dge|zh)/, ["CH"]],
  [/^th/, ["TH"]],
  [/^(ph|gh$)/, ["FF"]],
  [/^gh/, []],
  [/^wh/, ["U"]],
  [/^qu/, ["kk", "U"]],
  [/^(ck|cc)/, ["kk"]],
  [/^ng/, ["nn", "kk"]],
  [/^kn/, ["nn"]],
  [/^wr/, ["RR"]],
  [/^(ee|ea|ie|ei)/, ["I"]],
  [/^(oo|ue|ew|ui)/, ["U"]],
  [/^(ou|ow)/, ["aa", "U"]],
  [/^(ai|ay|ey)/, ["E", "I"]],
  [/^(oi|oy)/, ["O", "I"]],
  [/^(au|aw|oa)/, ["O"]],
  [/^(er|ir|ur)(?![aeiou])/, ["RR"]],
  [/^a(?=[^aeiouwy]e\b)/, ["E", "I"]],
  [/^i(?=[^aeiouwy]e\b)/, ["aa", "I"]],
  [/^o(?=[^aeiouwy]e\b)/, ["O", "U"]],
  [/^u(?=[^aeiouwy]e\b)/, ["U"]],
  [/^e$/, []],
  [/^(pp|bb|mm|p|b|m)/, ["PP"]],
  [/^(ff|f|v)/, ["FF"]],
  [/^(tt|dd|ll|t|d|l)/, ["DD"]],
  [/^(nn|n)/, ["nn"]],
  [/^(ss|zz|s|z|c(?=[eiy]))/, ["SS"]],
  [/^x/, ["kk", "SS"]],
  [/^(j|g(?=[ei]))/, ["CH"]],
  [/^(gg|kk|c|k|g|q)/, ["kk"]],
  [/^(rr|r)/, ["RR"]],
  [/^w/, ["U"]],
  [/^h/, []],
  [/^a/, ["aa"]],
  [/^e/, ["E"]],
  [/^[iy]/, ["I"]],
  [/^o/, ["O"]],
  [/^u/, ["aa"]],
];

/** Common words the rules would get wrong. */
const ENGLISH_WORDS: Record<string, Viseme[]> = {
  a: ["aa"], the: ["TH", "aa"], me: ["PP", "I"], we: ["U", "I"], he: ["I"], she: ["CH", "I"], be: ["PP", "I"],
  i: ["aa", "I"], you: ["I", "U"], your: ["I", "O"], are: ["aa", "RR"], one: ["U", "aa", "nn"], two: ["DD", "U"],
  to: ["DD", "U"], do: ["DD", "U"], of: ["aa", "FF"], what: ["U", "aa", "DD"], there: ["TH", "E"], hello: ["E", "DD", "O"],
  my: ["PP", "aa", "I"], why: ["U", "aa", "I"], by: ["PP", "aa", "I"], some: ["SS", "aa", "PP"], have: ["aa", "FF"],
};

const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

const HINDI: Record<string, Viseme[]> = {};
const add = (letters: string, visemes: Viseme[]) => {
  for (const letter of letters) HINDI[letter] = visemes;
};
add("पफबभम", ["PP"]);
add("वफ़", ["FF"]);
add("तथदधटठडढल", ["DD"]);
add("नणङञंँ", ["nn"]);
add("कखगघहक़ख़ग़", ["kk"]);
add("चछजझशष", ["CH"]);
add("सज़", ["SS"]);
add("रऋड़ढ़ृ", ["RR"]);
add("य", ["I"]);
add("आाअ", ["aa"]);
add("इईिी", ["I"]);
add("उऊुू", ["U"]);
add("एेऍ", ["E"]);
add("ऐै", ["aa", "E"]);
add("ओोऑॉ", ["O"]);
add("औौ", ["aa", "O"]);

const isConsonant = (ch: string) => ch >= "क" && ch <= "ह";
const isMatra = (ch: string) => (ch >= "ा" && ch <= "ौ") || ch === "्";

function hindiWord(word: string): Viseme[] {
  const out: Viseme[] = [];
  const letters = [...word.replace(/़/g, "")];
  letters.forEach((ch, i) => {
    out.push(...(HINDI[ch] ?? []));
    const next = letters[i + 1];
    if (isConsonant(ch) && next && !isMatra(next)) out.push("aa"); // inherent vowel
  });
  return out;
}

function englishWord(word: string): Viseme[] {
  if (ENGLISH_WORDS[word]) return ENGLISH_WORDS[word];
  const out: Viseme[] = [];
  let rest = word;
  while (rest) {
    const rule = ENGLISH_RULES.find(([pattern]) => pattern.test(rest));
    const taken = rule ? rest.match(rule[0])![0].length : 1;
    if (rule) out.push(...rule[1]);
    rest = rest.slice(Math.max(taken, 1));
  }
  return out;
}

/** Phones for a sentence, plus which word each phone belongs to (for caption timing). */
export function textToPhones(text: string): { phones: Phone[]; words: number[] } {
  const phones: Phone[] = ["sil"];
  const words: number[] = [-1];
  text.split(/\s+/).filter(Boolean).forEach((token, index) => {
    const spoken = token.toLowerCase().replace(/\d/g, (d) => ` ${DIGITS[+d]} `);
    for (const part of spoken.split(/\s+/)) {
      const word = part.replace(/[^a-z\u0900-\u097f]/g, "");
      const visemes = /[\u0900-\u097f]/.test(word) ? hindiWord(word) : englishWord(word);
      for (const viseme of visemes) {
        phones.push(viseme);
        words.push(index);
      }
    }
    if (/[,.;:!?।…]["')]*$/.test(token)) {
      phones.push("sil");
      words.push(-1);
    }
  });
  if (phones.at(-1) !== "sil") {
    phones.push("sil");
    words.push(-1);
  }
  return { phones, words };
}
