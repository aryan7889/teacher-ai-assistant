/** Plays a ringing tone until the returned function is called. Silent if the browser hasn't been touched yet. */
export function ring(): () => void {
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return () => {};
  }
  const burst = (from: number) => {
    const volume = context.createGain();
    volume.gain.setValueAtTime(0, from);
    volume.gain.linearRampToValueAtTime(0.08, from + 0.05);
    volume.gain.setValueAtTime(0.08, from + 0.4);
    volume.gain.linearRampToValueAtTime(0, from + 0.45);
    volume.connect(context.destination);
    for (const pitch of [400, 450]) {
      const tone = new OscillatorNode(context, { frequency: pitch });
      tone.connect(volume);
      tone.start(from);
      tone.stop(from + 0.5);
    }
  };
  const play = () => {
    burst(context.currentTime);
    burst(context.currentTime + 0.6);
  };
  play();
  const timer = setInterval(play, 3000);
  return () => {
    clearInterval(timer);
    void context.close();
  };
}
