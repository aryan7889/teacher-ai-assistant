/**
 * Lip sync from real speech audio.
 *
 * 1. Measure loudness and hiss (high-band energy) every 10 ms.
 * 2. Align the sentence's visemes to those measurements with dynamic
 *    programming: vowels want loud frames, lip closures want dips, sibilants
 *    want hiss, pauses want silence.
 * 3. Play the result against the audio clock.
 *
 * Text in a script `visemes.ts` cannot read still works: shapes are then picked
 * from the audio alone.
 */
import { textToPhones, type Phone, type Viseme } from "./visemes";

const HOP = 0.01;

export type VisemeCue = { viseme: Viseme; start: number; end: number; gain: number };
export type SpeechTrack = { cues: VisemeCue[]; energy: Float32Array; wordStarts: number[]; duration: number };

type Features = { energy: Float32Array; hiss: Float32Array; bright: Float32Array };

function measure(samples: Float32Array, rate: number): Features {
  const size = Math.round(rate * HOP);
  const count = Math.max(1, Math.floor(samples.length / size));
  const energy = new Float32Array(count);
  const hiss = new Float32Array(count);
  const bright = new Float32Array(count);
  // One-pole splits near 900 Hz and 3.5 kHz.
  const kLow = 1 - Math.exp((-2 * Math.PI * 900) / rate);
  const kMid = 1 - Math.exp((-2 * Math.PI * 3500) / rate);
  let low = 0;
  let mid = 0;
  let peak = 1e-6;
  for (let f = 0; f < count; f++) {
    let total = 1e-9;
    let middle = 0;
    let high = 0;
    for (let i = f * size; i < (f + 1) * size; i++) {
      const x = samples[i];
      low += kLow * (x - low);
      mid += kMid * (x - mid);
      total += x * x;
      middle += (mid - low) ** 2;
      high += (x - mid) ** 2;
    }
    energy[f] = Math.sqrt(total / size);
    hiss[f] = Math.min(1, (high / total) * 2.2);
    bright[f] = Math.min(1, (middle / total) * 2);
    peak = Math.max(peak, energy[f]);
  }
  // Loudness on a perceptual 0..1 scale: 40 dB below the peak is silence.
  for (let f = 0; f < count; f++) energy[f] = Math.max(0, 1 + (20 * Math.log10(energy[f] / peak + 1e-6)) / 40);
  const smooth = energy.slice();
  for (let f = 1; f < count - 1; f++) smooth[f] = (energy[f - 1] + 2 * energy[f] + energy[f + 1]) / 4;
  return { energy: smooth, hiss, bright };
}

const VOWELS = new Set<Phone>(["aa", "E", "I", "O", "U"]);
const HISSES = new Set<Phone>(["SS", "CH"]);
/** Shapes the eye checks first: lips must visibly meet, however brief the sound. */
const LIPS = new Set<Phone>(["PP", "FF"]);
const CLOSURES = new Set<Phone>(["PP", "DD", "kk"]);

/** Typical relative length, used only as a gentle prior. */
const weight = (phone: Phone) => (phone === "sil" ? 1.6 : VOWELS.has(phone) ? 1.5 : HISSES.has(phone) ? 1.2 : 0.8);

function mismatch(phone: Phone, e: number, h: number): number {
  if (phone === "sil") return e * 3;
  const silence = e < 0.22 ? 0.9 : 0;
  if (VOWELS.has(phone)) return (1 - e) * 1.4 + h * 0.8 + silence;
  if (HISSES.has(phone)) return (1 - h) * 1.1 + silence * 0.6;
  // The constant stops a closure from sitting through a pause that belongs to `sil`.
  if (phone === "PP") return 0.4 + e * 1.3 + h * 0.4;
  if (CLOSURES.has(phone)) return 0.35 + e * 0.8 + h * 0.2;
  return Math.abs(e - 0.6) + h * 0.3 + silence * 0.5;
}

function align(phones: Phone[], { energy, hiss }: Features): number[] {
  const n = phones.length;
  const frames = energy.length;
  const ends: number[] = [];
  let sum = 0;
  for (const phone of phones) ends.push((sum += weight(phone)));
  const cost = new Float32Array(n).fill(Infinity);
  const step = new Int8Array(n * frames); // how many phones we advanced on entering this frame
  cost[0] = 0;
  for (let f = 0; f < frames; f++) {
    for (let p = n - 1; p >= 0; p--) {
      let best = cost[p];
      let from = 0;
      if (p > 0 && f > 0 && cost[p - 1] + 0.12 < best) {
        best = cost[p - 1] + 0.12;
        from = 1;
      }
      // Pauses are optional, so a phone may follow the one before a `sil`.
      if (p > 1 && f > 0 && phones[p - 1] === "sil" && cost[p - 2] + 0.12 < best) {
        best = cost[p - 2] + 0.12;
        from = 2;
      }
      const drift = Math.abs((ends[p] - weight(phones[p]) / 2) / sum - f / frames);
      cost[p] = best + mismatch(phones[p], energy[f], hiss[f]) + drift * 2;
      step[f * n + p] = from;
    }
  }
  const path = new Array<number>(frames);
  let p = cost[n - 1] <= cost[Math.max(0, n - 2)] ? n - 1 : n - 2;
  p = Math.max(p, 0);
  for (let f = frames - 1; f >= 0; f--) {
    path[f] = p;
    p -= step[f * n + p];
  }
  return path;
}

/** Shapes chosen from sound alone, for scripts the text rules do not cover. */
function fromSound({ energy, hiss, bright }: Features): Phone[] {
  return Array.from(energy, (e, f) => {
    if (e < 0.25) return "sil";
    if (hiss[f] > 0.55) return "SS";
    if (e < 0.5) return "nn";
    if (bright[f] > 0.55) return e > 0.8 ? "E" : "I";
    return e > 0.85 ? "aa" : bright[f] < 0.2 ? "U" : "O";
  });
}

export function buildTrack(text: string, samples: Float32Array, rate: number): SpeechTrack {
  const features = measure(samples, rate);
  const { phones, words } = textToPhones(text);
  const readable = phones.filter((phone) => phone !== "sil").length >= Math.max(2, text.length * 0.25);
  const frames = features.energy.length;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const cues: VisemeCue[] = [];
  const wordStarts = new Array<number>(wordCount).fill(NaN);

  const labels: Phone[] = [];
  const keys: number[] = [];
  if (readable && phones.length < frames) {
    align(phones, features).forEach((p, f) => {
      labels.push(phones[p]);
      keys.push(p);
      if (words[p] >= 0 && Number.isNaN(wordStarts[words[p]])) wordStarts[words[p]] = f * HOP;
    });
  } else {
    fromSound(features).forEach((phone) => {
      keys.push(labels.length && labels.at(-1) === phone ? keys.at(-1)! : labels.length);
      labels.push(phone);
    });
  }
  for (let w = 0; w < wordCount; w++) {
    if (Number.isNaN(wordStarts[w])) wordStarts[w] = w ? wordStarts[w - 1] : 0;
    if (!readable) wordStarts[w] = (w / wordCount) * frames * HOP;
  }

  for (let f = 0; f < frames; ) {
    let g = f;
    let loud = 0;
    while (g < frames && keys[g] === keys[f]) loud = Math.max(loud, features.energy[g++]);
    const viseme = labels[f];
    if (viseme !== "sil") cues.push({ viseme, start: f * HOP, end: g * HOP, gain: LIPS.has(viseme) ? 1 : 0.55 + 0.45 * loud });
    f = g;
  }
  return { cues, energy: features.energy, wordStarts, duration: samples.length / rate };
}

const LEAD = 0.05; // mouths move slightly before the sound

/** Blend weights at time `t`, with neighbouring shapes overlapping. */
export function sampleTrack(track: SpeechTrack, t: number, out: Partial<Record<Viseme, number>>) {
  for (const cue of track.cues) {
    if (cue.end + 0.09 < t) continue;
    if (cue.start - LEAD > t) break;
    const quick = LIPS.has(cue.viseme);
    const rise = Math.min(1, (t - (cue.start - LEAD)) / (quick ? 0.04 : 0.07));
    const fall = Math.min(1, (cue.end + 0.05 - t) / (quick ? 0.05 : 0.08));
    const w = Math.max(0, Math.min(rise, fall));
    out[cue.viseme] = Math.max(out[cue.viseme] ?? 0, w * w * (3 - 2 * w) * cue.gain);
  }
}

export const energyAt = (track: SpeechTrack, t: number) =>
  track.energy[Math.min(track.energy.length - 1, Math.max(0, Math.floor(t / HOP)))] ?? 0;
