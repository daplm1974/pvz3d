(function () {
  'use strict';
  const PV = window.PV;
  const A = (PV.Audio = { ctx: null });

  A.init = function () {
    if (A.ctx) return;
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) A.ctx = new C();
    } catch (e) { A.ctx = null; }
  };

  A.blip = function (f0, f1, dur, type, vol) {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    const o = A.ctx.createOscillator();
    const g = A.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(A.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  };

  // === copied from HPT hud_audio procedural ambience spirit (:504, :1106):
  // brown-noise rain bed through lowpass, gain follows weather (no audio assets) ===
  A.rainBed = function (on) {
    if (!A.ctx) return;
    if (!A.bed) {
      const len = Math.floor(A.ctx.sampleRate * 2);
      const buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
      const src = A.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = A.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 1100;
      const g = A.ctx.createGain();
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(A.ctx.destination);
      src.start();
      A.bed = g;
    }
    A.bed.gain.setTargetAtTime(on ? 0.05 : 0.0, A.ctx.currentTime, 0.4);
  };

  // === copied from HPT hud_audio: wind bed (:521-525, :1129-1130) pink noise
  // through bandpass 360Hz Q0.85, freq/gain follow level; and bird chirps (:739-765)
  // 2-3 sine notes 2.3-3.7kHz with up-down ramps + random stereo pan ===
  A.wind = function (lvl) {
    if (!A.ctx) return;
    if (!A.windN) {
      const len = Math.floor(A.ctx.sampleRate * 2);
      const buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const src = A.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = A.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 360; f.Q.value = 0.85;
      const g = A.ctx.createGain();
      g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(A.ctx.destination);
      src.start();
      A.windN = { f: f, g: g };
    }
    const t = A.ctx.currentTime;
    A.windN.f.frequency.setTargetAtTime(240 + lvl * 420, t, 0.22);
    A.windN.g.gain.setTargetAtTime(lvl * 0.072, t, 0.22);
  };

  A.bird = function (level) {
    if (!A.ctx || level < 0.05) return;
    const now = A.ctx.currentTime;
    const notes = 2 + ((Math.random() * 2) | 0);
    const baseF = 2300 + Math.random() * 1400;
    const panner = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = (Math.random() * 2 - 1) * 0.82; panner.connect(A.ctx.destination); }
    const dest = panner || A.ctx.destination;
    for (let i = 0; i < notes; i++) {
      const t0 = now + i * (0.09 + Math.random() * 0.04);
      const o = A.ctx.createOscillator();
      o.type = 'sine';
      const fA = baseF * (0.94 + Math.random() * 0.14);
      const fB = fA * (1.12 + Math.random() * 0.15);
      o.frequency.setValueAtTime(fA, t0);
      o.frequency.exponentialRampToValueAtTime(fB, t0 + 0.038);
      o.frequency.exponentialRampToValueAtTime(fA * 0.96, t0 + 0.078);
      const g = A.ctx.createGain();
      const peak = 0.017 * level;
      g.gain.setValueAtTime(0.0004, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0004, t0 + 0.082);
      o.connect(g); g.connect(dest);
      o.onended = function () { try { o.disconnect(); g.disconnect(); if (i === notes - 1 && panner) panner.disconnect(); } catch (e) {} };
      o.start(t0); o.stop(t0 + 0.088);
    }
  };

  // === copied from HPT hud_audio :784-812 raindrop impact: glass ping
  // (sine 1.3-2.7kHz -> x0.62) + laminated body thump (triangle 320-560Hz -> x0.45),
  // random stereo pan ===
  A.drop = function (intensity) {
    if (!A.ctx || intensity < 0.05) return;
    const now = A.ctx.currentTime;
    const panner = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null;
    if (panner) { panner.pan.value = (Math.random() * 2 - 1) * 0.82; panner.connect(A.ctx.destination); }
    const dest = panner || A.ctx.destination;
    const ping = A.ctx.createOscillator();
    ping.type = 'sine';
    const fHi = 1350 + Math.random() * 1350;
    ping.frequency.setValueAtTime(fHi, now);
    ping.frequency.exponentialRampToValueAtTime(fHi * 0.62, now + 0.024);
    const gHi = A.ctx.createGain();
    gHi.gain.setValueAtTime(0.022 * intensity, now);
    gHi.gain.exponentialRampToValueAtTime(0.0004, now + 0.028);
    ping.connect(gHi); gHi.connect(dest);
    ping.onended = function () { try { ping.disconnect(); gHi.disconnect(); } catch (e) {} };
    ping.start(now); ping.stop(now + 0.032);
    const body = A.ctx.createOscillator();
    body.type = 'triangle';
    const fLo = 320 + Math.random() * 240;
    body.frequency.setValueAtTime(fLo, now);
    body.frequency.exponentialRampToValueAtTime(fLo * 0.45, now + 0.034);
    const gLo = A.ctx.createGain();
    gLo.gain.setValueAtTime(0.020 * intensity, now);
    gLo.gain.exponentialRampToValueAtTime(0.0004, now + 0.038);
    body.connect(gLo); gLo.connect(dest);
    body.onended = function () { try { body.disconnect(); gLo.disconnect(); if (panner) panner.disconnect(); } catch (e) {} };
    body.start(now); body.stop(now + 0.042);
  };

  A.place = function () { A.blip(200, 140, 0.10, 'square', 0.15); };
  A.deny = function () { A.blip(160, 120, 0.12, 'sawtooth', 0.12); };
  A.shoot = function () { A.blip(700, 950, 0.06, 'triangle', 0.10); };
  A.hit = function () { A.blip(140, 90, 0.07, 'square', 0.12); };
  A.sun = function () { A.blip(900, 1400, 0.10, 'sine', 0.14); };
  A.horn = function () { A.blip(90, 70, 0.5, 'sawtooth', 0.15); };
  A.win = function () { A.blip(500, 1000, 0.4, 'triangle', 0.15); };
  A.lose = function () { A.blip(300, 80, 0.6, 'sawtooth', 0.15); };
})();