import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { languageList, languages, menuLabel } from "./languages.ts";
import { greeting } from "./voice/greeting.ts";

test("every language is one that Sarvam's voice package accepts, and those that said fees wrongly are left out", () => {
  const types = readFileSync("node_modules/@sarvam/voice-agents-sdk/dist/types/language.d.ts", "utf8"); // Not exported.
  const accepted = [...types.matchAll(/= "(\w+)"/g)].map(([, name]) => name);
  assert.deepEqual(accepted.filter((name) => !languageList.some((language) => language.name === name)).sort(), ["Odia", "Punjabi"]);
  for (const { name } of languageList) assert.ok(accepted.includes(name), name);
  assert.equal(new Set(languageList.map(({ code }) => code)).size, languageList.length);
  assert.equal(languages["ta-IN"], "Tamil");
  assert.deepEqual([languageList[0], languageList[2]].map(menuLabel), ["English", "বাংলা (Bengali)"]);
});

test("every greeting is its own, says it is an AI, and names the person and the institute", () => {
  const all = languageList.flatMap(({ name: language }) => {
    const [outgoing, incoming, enquiry] = (["outgoing", "incoming", "enquiry"] as const).map((kind) => greeting(kind, language, "Tara", "Demo Centre"));
    for (const text of [outgoing, incoming, enquiry]) assert.match(text, /AI/, language);
    for (const text of [outgoing, incoming, enquiry]) assert.ok(text.includes("Tara"), language);
    assert.ok(enquiry.includes("Demo Centre"), language);
    return [outgoing, incoming, enquiry];
  });
  assert.equal(new Set(all).size, languageList.length * 3);
});

test("each greeting is written in its language's own script", () => {
  const scripts = { English: /^[\x00-\x7f]+$/, Hindi: /\p{Script=Devanagari}/u, Marathi: /\p{Script=Devanagari}/u, Bengali: /\p{Script=Bengali}/u, Gujarati: /\p{Script=Gujarati}/u, Kannada: /\p{Script=Kannada}/u,
    Malayalam: /\p{Script=Malayalam}/u, Tamil: /\p{Script=Tamil}/u, Telugu: /\p{Script=Telugu}/u };
  for (const { name } of languageList) assert.match(greeting("incoming", name, "Tara"), scripts[name], name);
});
