// === slice 41: weather.js — 9-tier dynamic weather table (HPT glsl_common.js
// :30-197 verbatim via skills/pack/01-weather-presets.md) + apply rules (:254-256
// spirit: unknown key -> overcast fallback). Table-driven rendering: drive source
// = PV.Weather events (keys ,/. / T auto-cycle / hooks), consumers = renderer
// sky/fog/light/wet/rain-fx setters. ===
(function () {
  'use strict';
  const PV = window.PV;
  const W = (PV.Weather = {
    key: 'clear',
    auto: false,
    autoT: 0,
    autoEvery: 12, // seconds per tier in auto-cycle (spec: "change tier every N seconds")
  });

  // === copied verbatim from HPT glsl_common.js WEATHER_PRESETS (:30-197) ===
  // field contract: every tier isomorphic 15+ fields; a missing field = black
  // sky/fog for that tier (whole-table isomorphism is the contract)
  PV.WEATHER_PRESETS = {
    drizzle: {
      label: 'DRIZZLE',
      dir: [-0.40, 0.48, 0.78],
      color: [1.14, 1.13, 1.10],
      hemiSky: [0.25, 0.34, 0.44],
      hemiGround: [0.068, 0.078, 0.056],
      fogColor: [0.52, 0.60, 0.66],
      skyZenith: [0.15, 0.25, 0.39],
      skyMid: [0.38, 0.48, 0.58],
      skyHorizon: [0.66, 0.73, 0.78],
      cloudBright: [0.92, 0.94, 0.96],
      cloudDark: [0.20, 0.26, 0.34],
      tyndallColor: [0.94, 0.95, 0.88],
      tyndallStrength: 0.72,
      exposure: 0.90,
      rainDensity: 0.58,
      rainOpacity: 0.62,
      wetness: 0.74,
    },
    overcast: {
      label: 'RAIN',
      dir: [-0.36, 0.54, 0.76],
      color: [1.04, 1.07, 1.12],
      hemiSky: [0.22, 0.31, 0.40],
      hemiGround: [0.055, 0.068, 0.048],
      fogColor: [0.46, 0.55, 0.63],
      skyZenith: [0.13, 0.22, 0.34],
      skyMid: [0.33, 0.43, 0.53],
      skyHorizon: [0.58, 0.66, 0.73],
      cloudBright: [0.86, 0.90, 0.94],
      cloudDark: [0.16, 0.22, 0.30],
      tyndallColor: [0.80, 0.89, 0.96],
      tyndallStrength: 0.56,
      exposure: 0.90,
      rainDensity: 1.45,
      rainOpacity: 1.18,
    },
    storm_break: {
      label: 'GODRAY',
      dir: [-0.44, 0.42, 0.79],
      color: [1.18, 1.12, 1.02],
      hemiSky: [0.24, 0.31, 0.40],
      hemiGround: [0.075, 0.080, 0.062],
      fogColor: [0.50, 0.55, 0.60],
      skyZenith: [0.13, 0.21, 0.32],
      skyMid: [0.33, 0.42, 0.52],
      skyHorizon: [0.64, 0.66, 0.67],
      cloudBright: [0.95, 0.93, 0.88],
      cloudDark: [0.16, 0.22, 0.30],
      tyndallColor: [0.98, 0.92, 0.80],
      tyndallStrength: 0.72,
      exposure: 0.90,
      rainDensity: 1.15,
      rainOpacity: 1.05,
    },
    downpour: {
      label: 'STORM',
      dir: [-0.30, 0.60, 0.74],
      color: [0.78, 0.84, 0.90],
      hemiSky: [0.20, 0.25, 0.31],
      hemiGround: [0.052, 0.060, 0.050],
      fogColor: [0.38, 0.43, 0.48],
      skyZenith: [0.12, 0.16, 0.21],
      skyMid: [0.25, 0.30, 0.36],
      skyHorizon: [0.46, 0.51, 0.55],
      cloudBright: [0.62, 0.67, 0.72],
      cloudDark: [0.13, 0.16, 0.21],
      tyndallColor: [0.64, 0.72, 0.80],
      tyndallStrength: 0.28,
      exposure: 0.92,
      rainDensity: 1.95,
      rainOpacity: 1.50,
    },
    dusk: {
      label: 'DUSK',
      dir: [-0.52, 0.26, 0.81],
      color: [1.26, 0.92, 0.68],
      hemiSky: [0.22, 0.26, 0.38],
      hemiGround: [0.070, 0.062, 0.058],
      fogColor: [0.46, 0.44, 0.48],
      skyZenith: [0.12, 0.15, 0.27],
      skyMid: [0.34, 0.32, 0.42],
      skyHorizon: [0.74, 0.56, 0.46],
      cloudBright: [0.96, 0.76, 0.62],
      cloudDark: [0.16, 0.17, 0.26],
      tyndallColor: [1.05, 0.76, 0.52],
      tyndallStrength: 0.78,
      exposure: 0.92,
      rainDensity: 1.05,
      rainOpacity: 0.96,
    },
    dawn: {
      label: 'DAWN',
      dir: [0.48, 0.24, 0.84],
      color: [1.32, 1.08, 0.78],
      hemiSky: [0.28, 0.34, 0.44],
      hemiGround: [0.085, 0.078, 0.062],
      fogColor: [0.64, 0.58, 0.52],
      skyZenith: [0.16, 0.24, 0.38],
      skyMid: [0.46, 0.46, 0.50],
      skyHorizon: [0.88, 0.74, 0.56],
      cloudBright: [1.00, 0.90, 0.72],
      cloudDark: [0.22, 0.25, 0.33],
      tyndallColor: [1.14, 0.92, 0.62],
      tyndallStrength: 0.88,
      exposure: 0.90,
      rainDensity: 0.62,
      rainOpacity: 0.72,
    },
    goldmist: {
      label: 'GOLDMIST',
      dir: [-0.46, 0.28, 0.84],
      color: [1.38, 1.08, 0.66],
      hemiSky: [0.30, 0.32, 0.38],
      hemiGround: [0.095, 0.080, 0.055],
      fogColor: [0.68, 0.56, 0.40],
      skyZenith: [0.14, 0.20, 0.30],
      skyMid: [0.46, 0.40, 0.34],
      skyHorizon: [0.94, 0.74, 0.44],
      cloudBright: [1.05, 0.88, 0.58],
      cloudDark: [0.20, 0.19, 0.22],
      tyndallColor: [1.22, 0.90, 0.46],
      tyndallStrength: 0.98,
      exposure: 0.90,
      rainDensity: 0.78,
      rainOpacity: 0.84,
      wetness: 0.76,
    },
    clear: {
      label: 'CLEAR',
      dir: [-0.42, 0.58, 0.70],
      color: [1.28, 1.22, 1.12],
      hemiSky: [0.28, 0.44, 0.66],
      hemiGround: [0.10, 0.105, 0.075],
      fogColor: [0.54, 0.66, 0.78],
      skyZenith: [0.10, 0.28, 0.58],
      skyMid: [0.34, 0.54, 0.76],
      skyHorizon: [0.76, 0.84, 0.90],
      cloudBright: [1.00, 0.99, 0.96],
      cloudDark: [0.34, 0.44, 0.56],
      tyndallColor: [1.02, 0.96, 0.84],
      tyndallStrength: 0.62,
      exposure: 0.88,
      rainDensity: 0.0,
      rainOpacity: 0.0,
      wetness: 0.22,
    },
    mist: {
      label: 'MIST',
      dir: [-0.38, 0.46, 0.80],
      color: [1.10, 1.08, 1.04],
      hemiSky: [0.26, 0.34, 0.42],
      hemiGround: [0.075, 0.085, 0.068],
      fogColor: [0.58, 0.64, 0.68],
      skyZenith: [0.20, 0.28, 0.36],
      skyMid: [0.46, 0.52, 0.58],
      skyHorizon: [0.74, 0.78, 0.80],
      cloudBright: [0.92, 0.94, 0.95],
      cloudDark: [0.26, 0.32, 0.38],
      tyndallColor: [0.96, 0.95, 0.90],
      tyndallStrength: 0.76,
      exposure: 0.90,
      rainDensity: 0.35,
      rainOpacity: 0.45,
      wetness: 0.62,
    },
  };

  // === DEVIATION D1 (registered, not silent): the source table omits `wetness`
  // for 5 tiers (overcast/storm_break/downpour/dusk/dawn). HPT applyWeather keeps
  // whatever wetness the previous tier had; we make it explicit instead:
  // wetness = clamp(rainDensity * 0.5, 0.15, 0.9) for tiers missing the field.
  // Values below are computed once at load so the gate can assert determinism. ===
  const FIELDS = ['dir', 'color', 'hemiSky', 'hemiGround', 'fogColor', 'skyZenith',
    'skyMid', 'skyHorizon', 'cloudBright', 'cloudDark', 'tyndallColor',
    'tyndallStrength', 'exposure', 'rainDensity', 'rainOpacity'];
  W.filledWetness = {};
  for (const k in PV.WEATHER_PRESETS) {
    const p = PV.WEATHER_PRESETS[k];
    if (p.wetness === undefined) {
      const w = Math.min(0.9, Math.max(0.15, p.rainDensity * 0.5));
      p.wetness = Math.round(w * 1000) / 1000;
      W.filledWetness[k] = p.wetness;
    }
  }

  W.keys = ['drizzle', 'overcast', 'storm_break', 'downpour', 'dusk', 'dawn', 'goldmist', 'clear', 'mist'];

  W.preset = function (key) {
    return PV.WEATHER_PRESETS[key] || PV.WEATHER_PRESETS.overcast;
  };

  // apply rules (HPT :254-256 spirit): unknown key -> overcast fallback, never crash
  W.apply = function (key) {
    if (!PV.WEATHER_PRESETS[key]) key = 'overcast';
    W.key = key;
    W.autoT = 0;
    const R = PV.Renderer;
    if (R && R.setWeather) R.setWeather(W.preset(key), key);
    return key;
  };

  W.next = function (dir) {
    let i = W.keys.indexOf(W.key);
    if (i < 0) i = W.keys.indexOf('clear');
    i = (i + (dir >= 0 ? 1 : -1) + W.keys.length) % W.keys.length;
    return W.apply(W.keys[i]);
  };

  W.setAuto = function (b) { W.auto = !!b; W.autoT = 0; return W.auto; };

  W.tick = function (dt) {
    if (!W.auto) return;
    W.autoT += dt;
    if (W.autoT >= W.autoEvery) { W.autoT = 0; W.next(1); }
  };

  // gate helper: per-tier observable triple (sky/fog/wetness) for the
  // "three elements change together" acceptance check
  W.state = function () {
    const R = PV.Renderer;
    const p = W.preset(W.key);
    return {
      key: W.key,
      auto: W.auto,
      sky: R.skyZen ? R.skyZen.slice() : null,
      fog: R.moodFog ? R.moodFog.slice() : null,
      wet: R.wetV === undefined ? null : R.wetV,
      rainV: R.rainV === undefined ? null : R.rainV,
      exposure: p.exposure,
      rainDensity: p.rainDensity,
    };
  };
})();