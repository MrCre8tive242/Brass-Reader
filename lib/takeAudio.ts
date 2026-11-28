/**
 * Turning raw microphone samples into a take that sounds right on replay. Raw PCM, not the browser's compressed
 * recorder: on iPhones the compressed recorder (with a time slice) dropped out and sounded muffled.
 */

/** What was wrong with the level of a take, for a hint to the player. */
export interface TakeLevel {
  /** The loudest sample before any change (0..1). */
  peak: number;
  /** Share of samples at the very top: the microphone was overloaded (distortion). */
  clipped: number;
  /** How much the take was turned up to be heard clearly. */
  gain: number;
}

const TARGET = 0.89; // -1 dB
const MAX_GAIN = 6; // a quiet take comes up, but room hiss is not blown up

/**
 * Clean a take in place: take away any DC offset (a slow drift some phone microphones have), then bring the loudest
 * moment to just under full scale. One fixed gain for the whole take: nothing pumps in and out.
 */
export function cleanTake(samples: Float32Array, rate: number): TakeLevel {
  let peak = 0, clip = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    if (a >= 0.985) clip++;
  }
  // DC blocker (first-order high-pass at about 20 Hz): below every brass note
  const r = Math.exp((-2 * Math.PI * 20) / rate);
  let x1 = 0, y1 = 0, after = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = x - x1 + r * y1;
    x1 = x; y1 = y;
    samples[i] = y;
    const a = Math.abs(y);
    if (a > after) after = a;
  }
  const gain = after > 0 ? Math.min(MAX_GAIN, TARGET / after) : 1;
  if (gain !== 1) for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return { peak, clipped: samples.length ? clip / samples.length : 0, gain };
}

/** A plain-words hint about the level, or null when it was fine. */
export function levelHint(l: TakeLevel): string | null {
  if (l.clipped > 0.0005) return 'That take was too loud for the microphone and may sound rough. Hold the phone further away (about an arm’s length) or point it a little away from the bell.';
  if (l.peak < 0.02) return 'That take was very quiet. Check nothing covers the microphone, and keep the phone closer.';
  return null;
}
