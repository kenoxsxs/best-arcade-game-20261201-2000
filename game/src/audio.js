// Sound only: every effect is synthesised with WebAudio, no audio files are fetched.
// The synth starts on the first user gesture (browsers block audio before that) and the
// screenshot scenes never call it, so a still frame stays silent.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume();
    return context;
  }

  function tone(frequency, duration, type, gainValue, slideTo) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }

  return {
    /** Call from any user gesture so the context is allowed to start. */
    unlock() {
      ensure();
    },
    /** A short amber blip each time the lantern fires. */
    shoot() {
      tone(880, 0.07, 'square', 0.05, 440);
    },
    /** A splashy burst when a creature is sunk. */
    sink() {
      tone(320, 0.18, 'triangle', 0.12, 90);
    },
    /** A bright chime when a wave passes close by without hitting the boat. */
    nearMiss() {
      tone(1320, 0.12, 'sine', 0.09, 1760);
    },
    /** A low horn when a new wave rolls in. */
    waveHorn() {
      tone(196, 0.5, 'sawtooth', 0.08, 147);
    },
    /** A dull thud when the boat is breached. */
    breach() {
      tone(110, 0.35, 'sawtooth', 0.16, 55);
    },
    /** A rising arpeggio when a lantern-oil pickup is caught. */
    pickup() {
      tone(660, 0.1, 'sine', 0.1, 990);
      tone(990, 0.14, 'sine', 0.08, 1320);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
