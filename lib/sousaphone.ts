import type { Voice } from './voices';

// The sample library supplies a concert tuba. Preserve the recorded articulation,
// adding body in the low register and the upper partials of a forward-facing bell.
export function marchingBell(ctx: BaseAudioContext, out: AudioNode) {
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 155;
  body.Q.value = .72;
  body.gain.value = 2;
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 940;
  presence.Q.value = .8;
  presence.gain.value = 3.2;
  const trim = ctx.createGain();
  trim.gain.value = .78;
  body.connect(presence).connect(trim).connect(out);
  return body;
}

// Additive brass reinforcement. Also runs on its own if the samples are offline.
// Use the same envelope and pitch in live sessions and offline video rendering.
export function sousaphoneVoice(ctx: BaseAudioContext, out: AudioNode, sample?: Voice): Voice {
  const active = new Map<OscillatorNode, GainNode>();
  const harmonics = new Float32Array([0, .83, 1, .76, .6, .44, .36, .32, .24, .2, .16, .13, .1, .08, .07, .055, .04, .03, .02]);
  const wave = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
  return {
    start(event) {
      sample?.start(event);
      const { note, time, duration, velocity } = event;
      const hz = 440 * 2 ** ((note - 69) / 12);
      const peak = (sample ? .058 : .25) * velocity;
      const end = time + Math.max(.045, duration);
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.setValueAtTime(hz * .982, time);
      osc.frequency.exponentialRampToValueAtTime(hz, time + .033);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = .45;
      const sustain = 410 + 2.4 * hz + 340 * velocity;
      filter.frequency.setValueAtTime(hz * 3, time);
      filter.frequency.linearRampToValueAtTime(sustain * 1.95, time + .021);
      filter.frequency.exponentialRampToValueAtTime(sustain, Math.min(time + .115, end));
      filter.frequency.exponentialRampToValueAtTime(hz * 2, end + .075);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(peak, time + .022);
      gain.gain.linearRampToValueAtTime(.76 * peak, Math.min(time + .13, end));
      gain.gain.setValueAtTime(.76 * peak, end);
      gain.gain.linearRampToValueAtTime(0, end + .078);
      osc.connect(filter).connect(gain).connect(out);
      active.set(osc, gain);
      osc.onended = () => { gain.disconnect(); active.delete(osc); };
      osc.start(time);
      osc.stop(end + .08);
    },
    stop() {
      sample?.stop();
      for (const [osc, gain] of active) {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0, ctx.currentTime, .003);
        osc.stop(ctx.currentTime + .02);
      }
      active.clear();
    },
  };
}
