/**
 * Listens to the learner: opens the microphone, notices when they start and stop
 * talking, and hands over each turn as a 16 kHz WAV.
 */
const BLOCK = 0.02; // seconds, set by mic-worklet.js
const PRE_ROLL = 0.4;
const MIN_SPEECH = 0.24;
const END_SILENCE = 1.1;
const MAX_TURN = 28; // the transcriber accepts up to 30 s
const RATE = 16000;

export type MicrophoneEvents = {
  onSpeechStart: () => void;
  /** They made a sound too short to be speech. */
  onFalseStart: () => void;
  onTurn: (wav: Blob) => void;
  /** The device was unplugged or permission was withdrawn. */
  onLost: () => void;
};

export class Microphone {
  /** Current loudness from 0 to 1, for the waveform. */
  level = 0;

  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private tap: AudioWorkletNode | null = null;
  private closed = false;
  private listening = false;
  private muted = false;
  private blocks: Float32Array[] = [];
  private speaking = false;
  private loudFor = 0;
  private voiced = 0;
  private quietFor = 0;
  private floor = 0.004;

  constructor(private context: AudioContext, private events: MicrophoneEvents) {}

  async open() {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("Microphone needs a secure page", "NotSupportedError");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    if (this.closed) return stream.getTracks().forEach((track) => track.stop());
    this.stream = stream;
    stream.getAudioTracks()[0].addEventListener("ended", () => !this.closed && this.events.onLost());
    try {
      await this.context.audioWorklet.addModule("/teacher/mic-worklet.js");
    } catch (error) {
      this.close();
      throw error;
    }
    if (this.closed) return;
    this.source = this.context.createMediaStreamSource(stream);
    this.tap = new AudioWorkletNode(this.context, "mic-tap", { numberOfOutputs: 0 });
    this.tap.port.onmessage = (event: MessageEvent<Float32Array>) => this.hear(event.data);
    this.source.connect(this.tap);
  }

  /** Off while the teacher talks, so she never answers herself. */
  setListening(on: boolean) {
    this.listening = on;
    this.reset();
  }

  setMuted(on: boolean) {
    this.muted = on;
    this.stream?.getAudioTracks().forEach((track) => (track.enabled = !on));
    this.reset();
  }

  /** Ends the turn now instead of waiting for a pause. */
  finish() {
    if (this.speaking) this.endTurn();
  }

  close() {
    this.closed = true;
    this.listening = false;
    this.reset();
    this.stream?.getTracks().forEach((track) => track.stop());
    this.source?.disconnect();
    if (this.tap) this.tap.port.onmessage = null;
    this.stream = this.source = this.tap = null;
  }

  private reset() {
    this.blocks = [];
    this.speaking = false;
    this.loudFor = this.voiced = this.quietFor = 0;
    this.level = 0;
  }

  private hear(block: Float32Array) {
    if (!this.listening || this.muted) return;
    let sum = 0;
    for (const x of block) sum += x * x;
    const rms = Math.sqrt(sum / block.length);
    this.level += (Math.min(1, Math.sqrt(rms * 6)) - this.level) * 0.45;

    // The floor falls quickly to a quiet room and creeps up under steady noise.
    this.floor += (rms - this.floor) * (rms < this.floor ? 0.1 : this.speaking ? 0.0005 : 0.004);
    const threshold = Math.min(0.08, Math.max(0.009, this.floor * 3));
    const loud = rms > (this.speaking ? threshold * 0.7 : threshold);
    this.blocks.push(block);

    if (!this.speaking) {
      this.loudFor = loud ? this.loudFor + BLOCK : Math.max(0, this.loudFor - BLOCK);
      if (this.blocks.length > PRE_ROLL / BLOCK) this.blocks.shift();
      if (this.loudFor >= 0.1) {
        this.speaking = true;
        this.voiced = this.loudFor;
        this.quietFor = this.loudFor = 0;
        this.events.onSpeechStart();
      }
      return;
    }
    if (loud) {
      this.voiced += BLOCK;
      this.quietFor = 0;
    } else this.quietFor += BLOCK;
    if (this.quietFor >= END_SILENCE || this.blocks.length * BLOCK >= MAX_TURN) this.endTurn();
  }

  private endTurn() {
    const { blocks, voiced } = this;
    this.reset();
    if (voiced < MIN_SPEECH) return this.events.onFalseStart();
    this.listening = false;
    this.events.onTurn(encodeWav(blocks, this.context.sampleRate));
  }
}

function encodeWav(blocks: Float32Array[], rate: number): Blob {
  const length = blocks.reduce((n, block) => n + block.length, 0);
  const all = new Float32Array(length);
  let at = 0;
  for (const block of blocks) {
    all.set(block, at);
    at += block.length;
  }
  const step = rate / RATE;
  const count = Math.floor(length / step);
  const view = new DataView(new ArrayBuffer(44 + count * 2));
  const ascii = (offset: number, text: string) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + count * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    // Averaging the span each output sample covers doubles as the low-pass filter.
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.min(length, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let k = from; k < to; k++) sum += all[k];
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / (to - from))) * 0x7fff, true);
  }
  return new Blob([view.buffer as ArrayBuffer], { type: "audio/wav" });
}
