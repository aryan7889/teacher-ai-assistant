/**
 * Writes amounts in Hindi words next to the digits. In real Hindi calls the agent read "28,000" as twenty-four
 * thousand when it was asked about fees and timings together. With the words beside it, it has nothing to convert.
 */
const small = `शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस
बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस
चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ
साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी
अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`.split(/\s+/);

/** Up to 99,99,999, which is more than any fee. */
export function hindiNumber(value: number) {
  if (value === 0) return small[0];
  const parts = [[Math.floor(value / 100_000), "लाख"], [Math.floor(value / 1000) % 100, "हज़ार"], [Math.floor(value / 100) % 10, "सौ"]] as const;
  return [...parts.filter(([count]) => count).map(([count, unit]) => `${small[count]} ${unit}`), value % 100 ? small[value % 100] : ""].filter(Boolean).join(" ");
}

/** A number beside "rupees", "Rs" or "₹", or one with commas such as 28,000. Dates, times and phone numbers stay as they are. */
const AMOUNT = /(₹\s*|(?<![\p{L}\p{M}])Rs\.?\s*)?(?<![\d.,])(\d{1,3}(?:,\d{2,3})+|\d{1,7})(?![\d]|[.,]\d)(\s*(?:rupees?|रुपये|रुपए|रुपया)(?![\p{L}\p{M}]))?/giu;

export const withHindiAmounts = (text: string) =>
  text.replace(AMOUNT, (whole, before?: string, digits = "", after?: string) => {
    const value = Number(digits.replaceAll(",", ""));
    if (value > 9_999_999) return whole;
    if (before || after) return `${whole} (${hindiNumber(value)} रुपये)`;
    return digits.includes(",") ? `${whole} (${hindiNumber(value)})` : whole;
  });
