// All voices are short, self-stopping and generated in the browser.
export function createAudio() {
  let ctx, bus, hiss, muted = false, phase = 0, foot = 0;
  const level = 0.68;

  // Only called from gestures. A blocked/suspended device never stalls the game.
  function unlock() {
    try {
      if (!ctx || ctx.state === 'closed') {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        bus = ctx.createGain();
        bus.gain.value = muted ? 0 : level;
        bus.connect(ctx.destination);
        const rate = ctx.sampleRate;
        hiss = ctx.createBuffer(1, Math.ceil(rate * .65), rate);
        const data = hiss.getChannelData(0);
        let seed = 0x21473;
        for (let i = 0; i < data.length; ++i) {
          seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
          data[i] = seed / 2147483648;
        }
        // A single silent frame primes the output on iOS.
        const prime = ctx.createBufferSource();
        prime.buffer = ctx.createBuffer(1, 1, rate);
        prime.connect(bus);
        prime.start();
      }
      if (ctx.state !== 'running') ctx.resume()?.catch(() => {});
    } catch (_) { /* Browsers may disable audio entirely. */ }
  }

  function setMuted(value) {
    muted = !!value;
    if (!bus || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(muted ? 0 : level, now, .003);
  }

  function voice(source, out, at, duration, peak, attack) {
    const env = ctx.createGain(), end = at + duration;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, at + attack);
    env.gain.exponentialRampToValueAtTime(.0001, end);
    env.gain.linearRampToValueAtTime(0, end + .003);
    out.connect(env);
    env.connect(bus);
    source.start(at);
    source.stop(end + .004);
  }

  function note(at, hz, endHz, duration, peak, type = 'sine', attack = .004) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    if (hz !== endHz) osc.frequency.exponentialRampToValueAtTime(endHz, at + duration * .68);
    voice(osc, osc, at, duration, peak, attack);
  }

  function air(at, hz, endHz, duration, peak, attack, q) {
    const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    noise.buffer = hiss;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(hz, at);
    filter.frequency.exponentialRampToValueAtTime(endHz, at + duration * .70);
    noise.connect(filter);
    voice(noise, filter, at, duration, peak, attack);
  }

  function play(type, combo = 1) {
    if (muted || !ctx || ctx.state !== 'running' || !hiss) return;
    const t = ctx.currentTime + .002;
    switch (type) {
      case 'pedal':
      case 'tick': {
        const high = (foot ^= 1);
        air(t, high ? 3100 : 2450, 990, .034, .15, .001, 1.25);
        note(t, high ? 960 : 770, 430, .042, .045, 'triangle', .001);
        break;
      }
      case 'jump':
        air(t, 400, 3050, .40, .34, .085, .72);
        note(t, 198, 475, .24, .083, 'sine', .026);
        break;
      case 'pickup':
      case 'fish': {
        // Climb the pentatonic scale without growing louder on a long streak.
        const n = Math.min(5, Math.max(0, (combo | 0) - 1));
        const f = [523.25, 587.33, 659.26, 783.99, 880, 1046.5][n];
        note(t, f, f, .22, .164);
        note(t, f * 2.01, f * 2, .10, .034);
        note(t + .055, f * 1.5, f * 1.5, .315, .104);
        break;
      }
      case 'crash':
        note(t, 164, 43, .36, .42, 'triangle');
        air(t, 1830, 190, .36, .48, .005, .50);
        note(t + .065, 240, 80, .25, .18, 'sine');
        air(t + .125, 3440, 540, .30, .20, .003, .80);
        break;
    }
  }

  function tick(dt, speed, active) {
    if (!active || !(speed > 0)) { phase = 0; return; }
    if (!(dt > 0)) return;
    phase += Math.min(dt, .12) * Math.min(5, 1.2 + speed * .115);
    if (phase >= 1) { phase %= 1; play('pedal'); }
  }
  return { unlock, setMuted, play, tick };
}
