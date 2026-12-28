import assert from "node:assert/strict";
import { test } from "node:test";
import { hindiNumber, withHindiAmounts } from "./hindi-amounts.ts";

test("numbers are written the way fees are said in Hindi", () => {
  const cases: [number, string][] = [
    [0, "शून्य"], [7, "सात"], [28, "अट्ठाईस"], [99, "निन्यानवे"], [500, "पाँच सौ"], [1_250, "एक हज़ार दो सौ पचास"], [24_000, "चौबीस हज़ार"],
    [28_000, "अट्ठाईस हज़ार"], [49_999, "उनचास हज़ार नौ सौ निन्यानवे"], [100_000, "एक लाख"], [1_50_500, "एक लाख पचास हज़ार पाँच सौ"],
  ];
  for (const [value, words] of cases) assert.equal(hindiNumber(value), words);
});

test("every number from 1 to 99 has its own word", () => {
  const words = Array.from({ length: 99 }, (_, i) => hindiNumber(i + 1));
  assert.ok(words.every(Boolean));
  assert.equal(new Set(words).size, 99);
});

test("amounts get their words, and the approved digits stay", () => {
  assert.equal(withHindiAmounts("Class 12 Science: 28,000 rupees a year."), "Class 12 Science: 28,000 rupees (अट्ठाईस हज़ार रुपये) a year.");
  assert.equal(withHindiAmounts("₹500 or Rs. 1500"), "₹500 (पाँच सौ रुपये) or Rs. 1500 (एक हज़ार पाँच सौ रुपये)");
  assert.equal(withHindiAmounts("फीस 24,000 रुपये है।"), "फीस 24,000 रुपये (चौबीस हज़ार रुपये) है।");
  assert.equal(withHindiAmounts("Class 11: 24,000. Class 12: 1,20,000."), "Class 11: 24,000 (चौबीस हज़ार). Class 12: 1,20,000 (एक लाख बीस हज़ार).");
});

test("classes, times, dates, phone numbers and part amounts are left alone", () => {
  for (const text of ["Class 12, 4 pm to 6 pm.", "From 5 January 2027.", "Call 9876543210.", "A 10 percent scholarship.", "1.5 lakh rupees", "2.50 rupees", "12,345.50 rupees"]) {
    assert.equal(withHindiAmounts(text), text);
  }
});
