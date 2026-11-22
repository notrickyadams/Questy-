// Chiptune sound effects generated with WebAudio (no audio files).
(function () {
  'use strict';

  const freq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

  // Each song schedules notes starting at time t. Notes are MIDI numbers (60 = middle C).
  const SONGS = {
    add(s, t) {
      s.tone(84, t, 0.05);
      s.tone(91, t + 0.05, 0.08);
    },
    complete(s, t) {
      [72, 76, 79, 84].forEach((n, i) => s.tone(n, t + i * 0.065, 0.07));
      s.tone(88, t + 0.26, 0.2);
      s.tone(48, t, 0.4, { type: 'triangle', gain: 0.9 });
    },
    levelup(s, t) {
      [67, 72, 76, 79].forEach((n, i) => s.tone(n, t + i * 0.1, 0.1));
      s.tone(84, t + 0.4, 0.55, { vibrato: true });
      s.tone(79, t + 0.4, 0.55, { gain: 0.35 });
      [48, 52, 55].forEach((n, i) => s.tone(n, t + i * 0.13, 0.13, { type: 'triangle', gain: 0.9 }));
      s.tone(48, t + 0.4, 0.55, { type: 'triangle', gain: 0.9 });
    },
    loot(s, t) {
      [79, 83, 86, 91, 95].forEach((n, i) => s.tone(n, t + i * 0.05, 0.06, { gain: 0.45 }));
      s.tone(98, t + 0.27, 0.3, { vibrato: true, gain: 0.45 });
    },
    focus(s, t) {
      [72, 79, 84].forEach((n, i) => s.tone(n, t + i * 0.16, 0.14, { type: 'triangle', gain: 0.9 }));
      s.tone(88, t + 0.5, 0.35, { type: 'triangle', gain: 0.9 });
    },
    reminder(s, t) {
      for (let i = 0; i < 3; i++) {
        s.tone(81, t + i * 0.2, 0.08);
        s.tone(76, t + i * 0.2 + 0.09, 0.08);
      }
    },
  };

  const Sfx = {
    ctx: null,
    master: null,
    enabled: true,
    volume: 0.6,

    configure({ soundEnabled, volume } = {}) {
      if (typeof soundEnabled === 'boolean') this.enabled = soundEnabled;
      if (Number.isFinite(volume)) this.volume = Math.min(1, Math.max(0, volume));
      if (this.master) this.master.gain.value = this.volume * 0.25;
    },

    ensure() {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
      }
      this.master.gain.value = this.volume * 0.25;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },

    tone(midi, start, dur, { type = 'square', gain = 0.6, vibrato = false } = {}) {
      const { ctx } = this;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq(midi), start);
      if (vibrato) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = 7;
        depth.gain.value = freq(midi) * 0.015;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(start);
        lfo.stop(start + dur + 0.02);
      }
      // Fast attack and release to avoid clicks.
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(gain, start + 0.005);
      env.gain.setValueAtTime(gain, start + dur * 0.75);
      env.gain.linearRampToValueAtTime(0, start + dur);
      osc.connect(env).connect(this.master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    },

    play(name) {
      if (!this.enabled || this.volume <= 0 || !SONGS[name]) return;
      try {
        const ctx = this.ensure();
        SONGS[name](this, ctx.currentTime + 0.01);
      } catch (err) {
        console.warn('[sound]', err);
      }
    },
  };

  window.Sfx = Sfx;
})();
