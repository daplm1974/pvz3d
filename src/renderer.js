(function () {
  'use strict';
  const PV = window.PV;
  const R = (PV.Renderer = { gl: null, canvas: null, prog: null, u: {}, w: 0, h: 0 });

  const VS = [
    '#version 300 es',
    'layout(location=0) in vec3 aPos;',
    'layout(location=1) in vec3 aColor;',
    'layout(location=2) in vec3 aNormal;',
    'layout(location=3) in float aSway;',
    'uniform mat4 uProj, uView, uModel;',
    'uniform highp float uTime;',
    'uniform float uUvScale;',
    'layout(location=4) in vec2 aUv;',
    'layout(location=5) in vec2 aOff;',
    'layout(location=6) in float aAO;',
    'uniform vec3 uCamRight; uniform vec3 uCamUp;',
    'uniform vec3 uCamPos;',
    'uniform float uCull;',
    'uniform float uFall;',
    'uniform float uSplash;',
    'uniform float uWet;',
    'out vec3 vC; out vec3 vN; out vec3 vW;',
    'out vec2 vUvT;',
    'out vec2 vUvA;',
    'out float vAO;',
    'out float vDist;',
    'void main() {',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  wp.x += sin(uTime * 2.0 + wp.z * 3.0 + wp.x * 1.3) * 0.05 * aSway;',
    '  wp.z += cos(uTime * 1.6 + wp.x * 2.0) * 0.04 * aSway;',
    // rain3d: wrap falling streaks (HPT fx_rain loop), uniform-gated
    '  if (uFall > 0.5) wp.y = mod(wp.y - uTime * 9.0, 12.0);',
    '  vAO = aAO;',
    // HPT leafCards cull: vertices behind the camera plane flip through the
    // perspective divide into screen-spanning slivers
    '  vec4 cc = uProj * uView * vec4(wp.xyz, 1.0);',
    // card-pass-only cull (giant ground quads must NOT be culled per-vertex);
    // 2.0m near bound: cards on top of the camera magnify into screen bands
    '  if (uCull > 0.5 && cc.w < 6.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
    // camera-billboard leaf cards (HPT leafCards: uCamRight*aOff.x + uCamUp*aOff.y)
    // === copied from HPT fx_rain splash spirit: ground impact bursts, aAO=phase ===
    '  if (uSplash > 0.5) {',
    '    float ph = fract(uTime * 0.9 + aAO * 6.2831);',
    '    float k = 1.0 - ph;',
    '    wp.y += 0.10 * k * k;',
    '    wp.xyz += (uCamRight * aOff.x + uCamUp * aOff.y) * k;',
    '  } else {',
    '  wp.xyz += (uCamRight * aOff.x + uCamUp * aOff.y);',
    '  }',
    '  vec4 vp = uView * wp;',
    '  vW = wp.xyz; vN = mat3(uModel) * aNormal; vC = aColor;',
    '  vUvT = wp.xz * uUvScale;',
    '  vUvA = aUv;',
    '  vDist = length(vp.xyz);',
    '  gl_Position = uProj * vp;',
    '}',
  ].join('\n');

  // === copied sky dome from HPT sky_backdrop: warm horizon -> deep zenith + sun glow ===
  const SKYVS = [
    '#version 300 es',
    'precision mediump float;',
    'layout(location = 0) in vec2 aPos;',
    'uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uFwd;',
    'uniform float uTan; uniform float uAspect;',
    'out vec3 vDir;',
    'void main() {',
    '  vDir = normalize(uCamRight * (aPos.x * uTan * uAspect) + uCamUp * (aPos.y * uTan) + uFwd);',
    '  gl_Position = vec4(aPos, 0.999, 1.0);',
    '}',
  ].join('\n');
  const SKYFS = [
    '#version 300 es',
    'precision mediump float;',
    'in vec3 vDir;',
    'uniform vec3 uSunDir;',
    'uniform vec3 uMoodT;',
    // === slice 41: three-layer sky colors from the weather table (HPT
    // sky_backdrop zenith/mid/horizon contract; pack/01 field list). Defaults
    // below = pre-slice-41 hardcoded values so game mode keeps its look. ===
    'uniform vec3 uZen;',
    'uniform vec3 uMid;',
    'uniform vec3 uHor;',
    'uniform float uStorm;',
    'uniform highp float uTimeS;',
    'out vec4 o;',
    // === copied from HPT sky_backdrop ridgedFbm peaks (:138-159): 2-layer
    // atmospheric ridge silhouette behind the gradient ===
    'float h21s(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float nz2(vec2 p) {',
    '  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(h21s(i), h21s(i + vec2(1, 0)), f.x), mix(h21s(i + vec2(0, 1)), h21s(i + vec2(1, 1)), f.x), f.y);',
    '}',
    'float ridgedFbm(vec2 p) {',
    '  float v = 0.0; float a = 0.5;',
    '  for (int k = 0; k < 4; k++) { float n = 1.0 - abs(nz2(p) * 2.0 - 1.0); v += a * n * n; p *= 2.13; a *= 0.5; }',
    '  return v;',
    '}',
    'void main() {',
    '  vec3 GND = vec3(0.42, 0.50, 0.56);',
    // three-layer gradient: horizon -> mid -> zenith (weather-driven uniforms)
    '  vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.34, vDir.y));',
    '  col = mix(col, uZen, smoothstep(0.28, 0.72, vDir.y));',
    '  col = mix(GND, col, smoothstep(-0.25, 0.0, vDir.y));',
    '  float az = atan(vDir.x, vDir.z);',
    '  float r2 = ridgedFbm(vec2(az * 4.6, 8.1));',
    '  float r1 = ridgedFbm(vec2(az * 1.9, 2.7));',
    '  float ph2 = 0.008 + r2 * 0.05;',
    '  float ph1 = 0.015 + r1 * 0.085;',
    '  col = mix(col, vec3(0.52, 0.58, 0.66), smoothstep(ph2 + 0.008, ph2 - 0.008, vDir.y) * 0.55);',
    '  col = mix(col, vec3(0.38, 0.45, 0.52), smoothstep(ph1 + 0.010, ph1 - 0.010, vDir.y) * 0.8);',
    // === copied from HPT sky_backdrop :348-355 sheet-lightning: cell-random bolt
    // azimuth, exp falloff, double-sin flash pulse, storm-gated ===
    '  if (uStorm > 0.1) {',
    '    float boltCell = floor(uTimeS * 0.42);',
    '    float boltAz = (h21s(vec2(boltCell, 3.7)) - 0.5) * 2.4;',
    '    float boltDist = length(vec2(az - boltAz, (vDir.y - 0.24) * 3.2));',
    '    float flashPulse = pow(max(0.0, sin(uTimeS * 1.85) * sin(uTimeS * 4.3 + 0.9)), 8.0);',
    '    float sheetGlow = exp(-boltDist * boltDist * 4.2) * (0.28 + 1.45 * flashPulse) * uStorm;',
    '    col += vec3(0.68, 0.84, 1.35) * sheetGlow;',
    '    col += vec3(0.50, 0.60, 0.80) * flashPulse * uStorm * 0.12;',
    '  }',
    '  col *= uMoodT;',
    '  float sd = max(dot(vDir, uSunDir), 0.0);',
    '  col += vec3(1.0, 0.90, 0.70) * pow(sd, 180.0) * 0.8;',
    '  col += vec3(1.0, 0.85, 0.65) * pow(sd, 10.0) * 0.18;',
    '  o = vec4(col, 1.0);',
    '}',
  ].join('\n');

  const FS = [
    '#version 300 es',
    'precision mediump float;',
    'in vec3 vC; in vec3 vN; in vec3 vW;',
    'in vec2 vUvT;',
    'in vec2 vUvA;',
    'in float vAO;',
    'in float vDist;',
    'uniform vec3 uLight; uniform vec3 uColorMul; uniform float uAlpha; uniform float uUnlit;',
    'uniform vec3 uFogColor; uniform vec2 uFogNF;',
    'uniform sampler2D uAlb; uniform sampler2D uNrm;',
    'uniform float uUseTex; uniform float uNrmStr;',
    'uniform vec3 uCamPos; uniform float uWet;',
    // === slice 41: weather-driven light rig (HPT glsl_common field contract:
    // dir/color -> light dir+color, hemiSky/hemiGround -> hemisphere bounce).
    // Defaults = the pre-slice-41 hardcoded values, so game mode is unchanged.
    // FS-only names (VS never declares them) => no cross-stage precision clash. ===
    'uniform vec3 uLightC;',
    'uniform vec3 uHemiSky;',
    'uniform vec3 uHemiGround;',
    'uniform highp float uTime;',
    'uniform float uDapple;',
    'out vec4 o;',
    'float h21(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }',
    // === copied from HPT track_ground rainRipples3Oct (:192-245): 2-octave rain ring ripples ===
    'vec3 rainRipples(vec2 wp, float t, float vDist) {',
    '  vec3 tot = vec3(0.0);',
    '  float nearFade = smoothstep(30.0, 21.0, vDist);',
    '  if (nearFade > 0.02) {',
    '    vec2 p = wp * 0.88; vec2 bc = floor(p); vec2 f = fract(p);',
    '    for (int dy = -2; dy <= 2; dy++) {',
    '      for (int dx = -2; dx <= 2; dx++) {',
    '        vec2 cell = bc + vec2(float(dx), float(dy));',
    '        float h = h21(cell + 13.7);',
    '        if (h < 0.36) continue;',
    '        float ph = fract(t * (0.92 + h * 0.32) + h * 3.7);',
    '        vec2 center = vec2(float(dx), float(dy)) + 0.15 + 0.70 * vec2(h21(cell + 3.1), h21(cell + 9.7));',
    '        vec2 d = f - center; float dist = length(d) + 1e-4;',
    '        float ringR = ph * 1.48;',
    '        float fade = (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.07, ph);',
    '        float ring1 = exp(-pow((dist - ringR) / 0.048, 2.0)) * fade;',
    '        float ring2 = exp(-pow((dist - ringR * 0.68) / 0.032, 2.0)) * fade * 0.56;',
    '        float wave = sin((dist - ringR) * 42.0) * (ring1 + ring2);',
    '        tot.xy += (d / dist) * wave * 0.175 * nearFade;',
    '        tot.z += (ring1 * 0.54 + ring2 * 0.24) * nearFade;',
    '      }',
    '    }',
    '  }',
    '  {',
    '    vec2 p = wp * 2.25; vec2 bc = floor(p); vec2 f = fract(p);',
    '    for (int dy = -1; dy <= 1; dy++) {',
    '      for (int dx = -1; dx <= 1; dx++) {',
    '        vec2 cell = bc + vec2(float(dx), float(dy));',
    '        float h = h21(cell + 51.3);',
    '        float ph = fract(t * (1.42 + h * 0.36) + h * 5.1);',
    '        vec2 center = vec2(float(dx), float(dy)) + 0.18 + 0.64 * vec2(h21(cell + 11.4), h21(cell + 23.9));',
    '        vec2 d = f - center; float dist = length(d) + 1e-4;',
    '        float ringR = ph * 0.84;',
    '        float fade = (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.08, ph);',
    '        float ring1 = exp(-pow((dist - ringR) / 0.036, 2.0)) * fade;',
    '        float wave = sin((dist - ringR) * 52.0) * ring1;',
    '        tot.xy += (d / dist) * wave * 0.105;',
    '        tot.z += ring1 * 0.36;',
    '      }',
    '    }',
    '  }',
    '  return tot;',
    '}',
    'void main() {',
    // albedo: vertex color x procedural texture (HPT-style painterly detail)
    '  vec3 alb = vC * uColorMul;',
    // === copied from HPT track_ground :977-979 moss albedo patches:
    // fbm-ish moss cushions on upward-facing dirt (vertex-color brown gate) ===
    '  float mossM = step(vC.g, vC.r * 0.9) * step(vW.y, 0.05) * (1.0 - uUnlit);',
    '  float mnz = 0.5 + 0.5 * sin(vW.x * 0.9 + sin(vW.z * 1.3) * 2.1);',
    '  alb = mix(alb, vec3(0.055, 0.135, 0.048), mossM * smoothstep(0.45, 0.78, mnz) * 0.62);',
    '  vec3 n = normalize(vN);',
    '  if (uUseTex > 3.5) {',
    // bark: vertical grain sampled by world height (HPT textures.js bark family)
    '    vec4 bt = texture(uAlb, vec2((vW.x + vW.z) * 3.0, vW.y * 2.0));',
    '    alb *= pow(bt.rgb, vec3(1.0 / 2.2)) * 2.0;',
    '  } else if (uUseTex > 2.5) {',
    // contact-AO quad: radial alpha mask, color stays black (vertex color)
    '  } else if (uUseTex > 1.5) {',
    // leaf card atlas: distance-faded alpha cut (HPT: mix(0.42,0.20,dist 28..150))
    '    vec4 lt = texture(uAlb, vUvA);',
    '    if (lt.a < mix(0.42, 0.12, smoothstep(12.0, 45.0, vDist))) discard;',
    '    alb *= pow(lt.rgb, vec3(1.0 / 2.2)) * 2.2;',
    '  } else if (uUseTex > 0.5) {',
    // texture sampled linearized; bring back to sRGB domain so it acts as a
    // ~1.0-mean brushstroke multiplier (not a double-darkening albedo)
    '    vec3 ts = pow(texture(uAlb, vUvT).rgb, vec3(1.0 / 2.2)) * 2.6;',
    '    alb *= ts;',
    '    vec3 tn = texture(uNrm, vUvT).rgb * 2.0 - 1.0;',
    '    n = normalize(n + vec3(tn.x, 0.0, tn.y) * uNrmStr);',
    '  }',
    '  alb = pow(alb, vec3(2.2));',
    '  float d = max(dot(n, normalize(uLight)), 0.0);',
    '  vec3 amb = mix(uHemiGround, uHemiSky, 0.5 + 0.5 * n.y);',
    // === copied wet-ground model from HPT track_ground (puddle mask + fresnel sky) ===
    '  float puddle = 0.0;',
    '  if (uUseTex < 1.5 && uWet > 0.0) {',
    '    vec2 pp = vW.xz * 0.35;',
    '    vec2 ip = floor(pp); vec2 fp = fract(pp);',
    '    fp = fp * fp * (3.0 - 2.0 * fp);',
    '    float h00 = fract(sin(dot(ip, vec2(127.1, 311.7))) * 43758.5453);',
    '    float h10 = fract(sin(dot(ip + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);',
    '    float h01 = fract(sin(dot(ip + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);',
    '    float h11 = fract(sin(dot(ip + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);',
    '    float nz = mix(mix(h00, h10, fp.x), mix(h01, h11, fp.x), fp.y);',
    '    puddle = smoothstep(0.52, 0.72, nz) * uWet;',
    '    n = normalize(mix(n, vec3(0.0, 1.0, 0.0), puddle * 0.8));',
    '    alb *= mix(1.0, 0.55, puddle);',
    '  }',
    '  vec3 col = alb * (amb + uLightC * d);',
    '  if (puddle > 0.01) {',
    '    vec3 V = normalize(uCamPos - vW);',
    '    vec3 Rf = reflect(-V, n);',
    '    float fres = pow(1.0 - max(dot(V, n), 0.0), 3.0);',
    '    col += vec3(0.45, 0.55, 0.68) * fres * puddle * 0.8;',
    '    col += vec3(1.0, 0.95, 0.85) * pow(max(dot(Rf, normalize(uLight)), 0.0), 90.0) * puddle * 0.6;',
    // animated rain-impact ring ripples (HPT rainRipples3Oct): normal perturbation + sparkle
    '    vec3 rip = rainRipples(vW.xz, uTime, vDist);',
    '    n = normalize(n + vec3(rip.x, 0.0, rip.y) * puddle);',
    '    col += vec3(0.82, 0.88, 0.96) * rip.z * puddle * 0.45;',
    '  }',
    // inner canopy occlusion dims deep cards (HPT vInnerAO shade multiply)
    '  if (uUseTex > 1.5) col *= mix(0.5, 1.0, vAO);',
    '  col = mix(col, alb, uUnlit);',
    '  vec3 fogC = pow(uFogColor, vec3(2.2));',
    '  float f = smoothstep(uFogNF.x, uFogNF.y, vDist) * (1.0 - uUnlit);',
    '  col = mix(col, fogC, f * 0.85);',
    // === copied from HPT glsl_common :593-596 valley mist ribbon:
    // drifting low band, exp height falloff, distance-integrated ===
    '  float drift = 0.72 + 0.28 * (0.5 + 0.5 * sin(vW.x * 0.11 + uTime * 0.05) * sin(vW.z * 0.13 - uTime * 0.03));',
    '  float vband = exp(-max(vW.y + 3.0, 0.0) * 0.052) * drift;',
    '  float fValley = (1.0 - exp(-vDist * 0.03)) * vband * 0.62;',
    '  col = mix(col, vec3(0.26, 0.34, 0.40), clamp(fValley, 0.0, 0.7) * (1.0 - uUnlit * 0.5));',
    // dapple shade for shadow quads: leaf-gap light pattern (HPT canopy-shadow spirit)
    '  if (uDapple > 0.5) {',
    '    col *= mix(0.30, 1.15, texture(uAlb, vUvT).r);',
    '  }',
    // linear out; post pass does ACES tonemap + sRGB encode
    // contact-AO radial mask multiplies output alpha (HPT contactAO quads);
    // when wet, ground alpha carries the puddle mask for the post SSR pass
    // (HPT SPEC_LOCK: alpha channel is the SSR puddle mask)
    '  float oa = uAlpha;',
    '  if (uUseTex > 2.5) oa *= texture(uAlb, vUvA).a;',
    '  if (uWet > 0.0 && uUseTex < 1.5) oa = puddle;',
    '  o = vec4(max(col, vec3(0.0)), oa);',
    '}',
  ].join('\n');

  const PVS = [
    '#version 300 es',
    'in vec2 aPos;',
    'out vec2 vUv;',
    'void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }',
  ].join('\n');

  // === copied post chain from HPT frame_post.js (bloom / kuwahara / grain / lens rain) ===
  const BRIGHT = [
    '#version 300 es',
    'precision mediump float;',
    'in vec2 vUv;',
    'uniform sampler2D uTex;',
    'out vec4 o;',
    'void main() {',
    '  vec3 c = texture(uTex, vUv).rgb;',
    '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
    '  float w = max(l - 0.55, 0.0) / (l + 0.001);',
    '  o = vec4(c * w, 1.0);',
    '}',
  ].join('\n');

  const BLUR = [
    '#version 300 es',
    'precision mediump float;',
    'in vec2 vUv;',
    'uniform sampler2D uTex;',
    'uniform vec2 uDir;',
    'out vec4 o;',
    'void main() {',
    '  vec3 c = texture(uTex, vUv).rgb * 0.227027;',
    '  c += texture(uTex, vUv + uDir * 1.3846).rgb * 0.316216;',
    '  c += texture(uTex, vUv - uDir * 1.3846).rgb * 0.316216;',
    '  c += texture(uTex, vUv + uDir * 3.2308).rgb * 0.070270;',
    '  c += texture(uTex, vUv - uDir * 3.2308).rgb * 0.070270;',
    '  o = vec4(c, 1.0);',
    '}',
  ].join('\n');

  const KUW = [
    '#version 300 es',
    'precision mediump float;',
    'in vec2 vUv;',
    'uniform sampler2D uTex;',
    'uniform vec2 uTexel;',
    'out vec4 o;',
    'void main() {',
    // 4-quadrant 3x3 kuwahara: flat areas get the quadrant mean (oil-brush smoothing),
    // edges keep detail via inverse-variance weights
    '  vec3 m[4]; vec3 v[4];',
    '  vec2 qo[4]; qo[0] = vec2(-1.0, -1.0); qo[1] = vec2(1.0, -1.0);',
    '  qo[2] = vec2(-1.0, 1.0); qo[3] = vec2(1.0, 1.0);',
    '  for (int q = 0; q < 4; q++) {',
    '    vec3 s = vec3(0.0); vec3 s2 = vec3(0.0);',
    '    for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) {',
    '      vec2 uv = vUv + (qo[q] * vec2(1.0, 0.5) + vec2(float(i) - 1.0, float(j) - 1.0) * 0.5) * uTexel;',
    '      vec3 c = texture(uTex, uv).rgb;',
    '      s += c; s2 += c * c;',
    '    }',
    '    m[q] = s / 9.0;',
    '    v[q] = abs(s2 / 9.0 - m[q] * m[q]);',
    '  }',
    '  float w[4]; float tot = 0.0;',
    '  for (int q = 0; q < 4; q++) { w[q] = 1.0 / (1.0 + (v[q].r + v[q].g + v[q].b) * 24.0); tot += w[q]; }',
    '  vec3 c = (m[0] * w[0] + m[1] * w[1] + m[2] * w[2] + m[3] * w[3]) / tot;',
    '  o = vec4(c, 1.0);',
    '}',
  ].join('\n');

  const PFS = [
    '#version 300 es',
    'precision mediump float;',
    'in vec2 vUv;',
    'uniform sampler2D uTex; uniform vec2 uRes;',
    'uniform sampler2D uBloom; uniform sampler2D uKuh;',
    'uniform float uRain; uniform float uTimeR;',
    'out vec4 o;',
    'uniform sampler2D uDepth;',
    'uniform float uNear; uniform float uFar;',
    'uniform float uFocus; uniform float uDof;',
    'uniform float uSsr; uniform float uKuhMix;',
    'uniform float uFilterId; uniform float uEyeExposure;',
    'uniform float uPauseBlur;',
    // === copied from HPT frame_post evalCAS (:314-324): contrast-adaptive sharpen ===
    'vec3 evalCAS(vec2 uv, vec3 c, float strength) {',
    '  vec2 tx = vec2(1.0 / uRes.x, 1.0 / uRes.y);',
    '  vec3 n = texture(uTex, uv + vec2(0.0, tx.y)).rgb;',
    '  vec3 s = texture(uTex, uv - vec2(0.0, tx.y)).rgb;',
    '  vec3 e = texture(uTex, uv + vec2(tx.x, 0.0)).rgb;',
    '  vec3 w = texture(uTex, uv - vec2(tx.x, 0.0)).rgb;',
    '  vec3 mn = min(c, min(min(n, s), min(e, w)));',
    '  vec3 mx = max(c, max(max(n, s), max(e, w)));',
    '  vec3 amp = clamp(min(mn, 2.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0);',
    '  amp = sqrt(amp) * (-0.15 * strength);',
    '  return clamp((c + (n + s + e + w) * amp) / (1.0 + 4.0 * amp), 0.0, 8.0);',
    '}',
    'void main() {',
    '  vec3 c = texture(uTex, vUv).rgb;',
    // depth-of-field circle of confusion (HPT frame_post cinematic DOF)
    '  float dz = texture(uDepth, vUv).r;',
    '  float vz = (2.0 * uNear * uFar) / (uFar + uNear - (dz * 2.0 - 1.0) * (uFar - uNear));',
    '  c = evalCAS(vUv, c, smoothstep(55.0, 14.0, vz) * 0.6);',
    '  float coc = clamp(abs(vz - uFocus) / (uFocus * 0.9), 0.0, 1.0) * uDof;',
    '  if (coc > 0.02) {',
    '    vec2 r = coc * 6.0 / uRes;',
    '    vec3 b = c;',
    '    b += texture(uTex, vUv + vec2(r.x, 0.0)).rgb;',
    '    b += texture(uTex, vUv - vec2(r.x, 0.0)).rgb;',
    '    b += texture(uTex, vUv + vec2(0.0, r.y)).rgb;',
    '    b += texture(uTex, vUv - vec2(0.0, r.y)).rgb;',
    '    b += texture(uTex, vUv + r).rgb;',
    '    b += texture(uTex, vUv - r).rgb;',
    '    c = b / 7.0;',
    '  }',
    // painterly kuwahara blend + HDR bloom add (HPT frame_post chain)
    '  c = mix(c, texture(uKuh, vUv).rgb, uKuhMix);',
    '  c += texture(uBloom, vUv).rgb * 0.45;',
    // === copied SSR from HPT frame_post: 32-step march + 4-step binary refine ===
    '  float aC = texture(uTex, vUv).a;',
    '  if (uSsr > 0.5 && aC > 0.04 && aC < 0.999 && vz < 78.0) {',
    '    float puddleMask = clamp(aC, 0.0, 1.0);',
    '    float distFade = smoothstep(78.0, 12.0, vz);',
    '    float rip1 = sin(vUv.x * 195.0 + vUv.y * 85.0 + uTimeR * 5.2);',
    '    float rip2 = cos(vUv.x * 130.0 - vUv.y * 145.0 - uTimeR * 4.1);',
    '    vec2 ripOff = vec2(rip1 * 0.0045 + rip2 * 0.0028, rip2 * 0.0022);',
    '    float horizonY = 0.54;',
    '    vec2 marchUv = vUv;',
    '    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);',
    '    vec3 ssrCol = vec3(0.0);',
    '    float ssrHit = 0.0;',
    '    float stepSize = 0.0086;',
    '    vec2 prevUv = vUv;',
    '    for (int si = 0; si < 32; si++) {',
    '      float tStep = stepSize * (1.0 + float(si) * 0.095);',
    '      float dirX = (0.50 - marchUv.x) * 0.06 + ripOff.x * 2.6;',
    '      marchUv += vec2(dirX * tStep, tStep);',
    '      if (marchUv.y > 0.985 || marchUv.x < 0.005 || marchUv.x > 0.995) break;',
    '      vec2 sampleUv = clamp(marchUv + ripOff * (0.35 + 0.65 * float(si) / 32.0), vec2(0.003), vec2(0.997));',
    '      float sz = (2.0 * uNear * uFar) / (uFar + uNear - (texture(uDepth, sampleUv).r * 2.0 - 1.0) * (uFar - uNear));',
    '      vec4 sc = texture(uTex, sampleUv);',
    '      bool isNotPuddle = !(sc.a > 0.04 && sc.a < 0.999);',
    '      bool isEnvHit = (sz >= vz * 0.52) && (sampleUv.y > vUv.y + 0.020 + jitter * 0.005);',
    '      if (isNotPuddle && isEnvHit) {',
    '        vec2 lo = prevUv, hi = sampleUv;',
    '        for (int bi = 0; bi < 4; bi++) {',
    '          vec2 mid = 0.5 * (lo + hi);',
    '          float mz = (2.0 * uNear * uFar) / (uFar + uNear - (texture(uDepth, mid).r * 2.0 - 1.0) * (uFar - uNear));',
    '          float ma = texture(uTex, mid).a;',
    '          bool mHit = !(ma > 0.04 && ma < 0.999) && (mz >= vz * 0.52 || ma >= 0.999);',
    '          if (mHit) hi = mid; else lo = mid;',
    '        }',
    '        vec2 hUv = clamp(hi + ripOff * 0.52, vec2(0.003), vec2(0.997));',
    '        vec2 tx = vec2(2.4 / uRes.x, 0.0);',
    '        ssrCol = texture(uTex, hUv).rgb * 0.54',
    '               + texture(uTex, clamp(hUv + tx, 0.003, 0.997)).rgb * 0.23',
    '               + texture(uTex, clamp(hUv - tx, 0.003, 0.997)).rgb * 0.23',
    '               + texture(uBloom, hUv).rgb * 0.35;',
    '        float edgeFade = smoothstep(0.98, 0.82, hUv.y) * smoothstep(0.00, 0.06, hUv.x) * smoothstep(1.00, 0.94, hUv.x);',
    '        ssrHit = edgeFade * smoothstep(horizonY + 0.16, 0.05, vUv.y);',
    '        break;',
    '      }',
    '      prevUv = sampleUv;',
    '    }',
    '    if (ssrHit > 0.01) {',
    '      float fresnelPud = mix(0.38, 0.78, smoothstep(3.5, 36.0, vz)) * puddleMask * distFade * ssrHit;',
    '      c = mix(c, ssrCol * 0.96, clamp(fresnelPud, 0.0, 0.78));',
    '    }',
    '  }',
    // === copied from HPT frame_post :627-634 radial chromatic dispersion
    // (speed surge N/A here; constant lens fringe) ===
    '  vec2 delta = vUv - 0.5;',
    '  float rad = length(delta);',
    '  float caAmt = smoothstep(0.38, 0.94, rad) * 0.0012;',
    '  if (caAmt > 0.0004) {',
    '    vec2 caDir = normalize(delta + vec2(1e-5)) * caAmt;',
    '    c.r = mix(c.r, texture(uTex, clamp(vUv + caDir, 0.002, 0.998)).r, 0.34);',
    '    c.b = mix(c.b, texture(uTex, clamp(vUv - caDir, 0.002, 0.998)).b, 0.34);',
    '  }',
    // === copied from HPT frame_post :644-680 eye-exposure + 6 color grade presets
    // (VERDANT/GOLDEN/CYBER/FILM/NOIR/CINEMA); pvz3d native vignette kept ===
    '  float effExp = max(0.42, uEyeExposure);',
    '  vec3 ecol = c * effExp + vec3(0.002);',
    '  ecol = (ecol * (2.51 * ecol + 0.03)) / (ecol * (2.43 * ecol + 0.59) + 0.14);',
    '  c = ecol;',
    '  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));',
    '  int fid = int(uFilterId + 0.5);',
    '  if (fid == 1) {',
    '    c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);',
    '    c *= mix(vec3(0.95, 1.02, 1.05), vec3(1.09, 1.06, 0.96), smoothstep(0.15, 0.78, lum));',
    '    c = mix(vec3(lum), c, 1.24);',
    '    c += vec3(0.015, 0.018, 0.008) * (1.0 - lum);',
    '  } else if (fid == 2) {',
    '    c = mix(c, c * c * (3.0 - 2.0 * c), 0.26);',
    '    c *= mix(vec3(0.94, 0.90, 0.86), vec3(1.16, 1.03, 0.82), smoothstep(0.10, 0.76, lum));',
    '    c = mix(vec3(lum), c, 1.14);',
    '  } else if (fid == 3) {',
    '    c = mix(c, c * c * (3.0 - 2.0 * c), 0.34);',
    '    c *= mix(vec3(0.76, 0.98, 1.14), vec3(1.14, 0.94, 1.08), smoothstep(0.16, 0.74, lum));',
    '    c = mix(vec3(lum), c, 1.22);',
    '  } else if (fid == 4) {',
    '    c = mix(c, c * c * (3.0 - 2.0 * c), 0.24);',
    '    c *= mix(vec3(0.88, 0.96, 1.08), vec3(1.06, 1.04, 0.98), smoothstep(0.12, 0.74, lum));',
    '    c = mix(vec3(lum), c, 1.28);',
    '  } else if (fid == 5) {',
    '    float warmAccent = smoothstep(0.08, 0.28, c.r - max(c.g, c.b) * 0.78);',
    '    c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);',
    '    c = mix(vec3(lum) * vec3(0.92, 0.96, 1.02), c * vec3(1.18, 0.96, 0.88), clamp(0.28 + warmAccent * 0.85, 0.0, 1.0));',
    '  } else {',
    '    c = mix(c, c * c * (3.0 - 2.0 * c), 0.26);',
    '    c *= mix(vec3(0.91, 0.98, 1.04), vec3(1.10, 1.05, 0.95), smoothstep(0.14, 0.74, lum));',
    '    c = mix(vec3(lum), c, 1.18);',
    '  }',
    // === copied from HPT frame_post :684-704 pause bokeh: 12-tap golden-angle
    // blur (per-tap ACES), center-weighted, velvet blue dimming ===
    '  if (uPauseBlur > 0.001) {',
    '    float pb = clamp(uPauseBlur, 0.0, 1.0);',
    '    vec2 bRad = vec2(0.0085 / max(uRes.y / uRes.x, 0.5), 0.0085) * pb;',
    '    vec3 bAcc = c * 0.20;',
    '    float wSum = 0.20;',
    '    for (int bi = 0; bi < 12; bi++) {',
    '      float ang = float(bi) * 2.3999632;',
    '      float rr = sqrt((float(bi) + 0.5) / 12.0);',
    '      vec2 bUv = clamp(vUv + vec2(cos(ang), sin(ang)) * bRad * rr, vec2(0.002), vec2(0.998));',
    '      vec3 s0 = texture(uTex, bUv).rgb;',
    '      vec3 sc = (s0 * (2.51 * s0 + 0.03)) / (s0 * (2.43 * s0 + 0.59) + 0.14);',
    '      bAcc += sc;',
    '      wSum += 1.0;',
    '    }',
    '    vec3 blurCol = (bAcc / wSum) * (1.0 - smoothstep(0.32, 0.96, rad) * 0.34);',
    '    float bLum = dot(blurCol, vec3(0.2126, 0.7152, 0.0722));',
    '    blurCol = mix(blurCol, vec3(bLum) * vec3(0.90, 0.95, 1.05), 0.24 * pb);',
    '    blurCol *= mix(vec3(1.0), vec3(0.70, 0.74, 0.82), 0.52 * pb);',
    '    c = mix(c, blurCol, pb);',
    '  }',
    '  c = clamp(c, 0.0, 1.0);',
    '  c = pow(c, vec3(1.0 / 2.2));',
    // vignette + dither against banding (pvz3d native)
    '  vec2 q = vUv - 0.5;',
    '  c *= 1.0 - dot(q, q) * 0.80;',
    '  float n = fract(sin(dot(vUv * uRes, vec2(12.9898, 78.233))) * 43758.5453);',
    '  c += (n - 0.5) / 255.0;',
    // animated film grain (HPT 电影颗粒)
    '  float g = fract(sin(dot(vUv * uRes + vec2(uTimeR * 61.0, uTimeR * 37.0), vec2(12.9898, 78.233))) * 43758.5453);',
    '  c += (g - 0.5) * 0.045;',
    // screen-space rain streaks + wet desaturation (HPT fx_rain spirit)
    '  if (uRain > 0.0) {',
    '    vec2 cell = vec2(floor(vUv.x * 220.0), floor(vUv.y * 7.0 + uTimeR * 9.0));',
    '    float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);',
    '    float streak = step(0.982, h) * uRain;',
    '    c = mix(c, vec3(0.75, 0.82, 0.88), streak * 0.5);',
    '    c *= 1.0 - uRain * 0.10;',
    // lens rain droplets (HPT 镜头雨滴 MAX): slow-drifting bead highlights
    '    vec2 dg = floor(vUv * vec2(26.0, 15.0) + vec2(0.0, uTimeR * 0.7));',
    '    float dh = fract(sin(dot(dg, vec2(12.9898, 78.233))) * 43758.5453);',
    '    vec2 df = fract(vUv * vec2(26.0, 15.0) + vec2(0.0, uTimeR * 0.7)) - 0.5;',
    '    float drop = smoothstep(0.30, 0.18, length(df)) * step(0.90, dh) * uRain;',
    '    c += vec3(0.10, 0.12, 0.14) * drop;',
    '  }',
    '  o = vec4(max(c, vec3(0.0)), 1.0);',
    '}',
  ].join('\n');

  R.init = function (canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) return false;
    R.gl = gl; R.canvas = canvas;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, VS); gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) throw new Error('VS: ' + gl.getShaderInfoLog(vs));
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, FS); gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) throw new Error('FS: ' + gl.getShaderInfoLog(fs));
    const pr = gl.createProgram();
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('LINK: ' + gl.getProgramInfoLog(pr));
    R.prog = pr;
    gl.useProgram(pr);
    R.u = {
      proj: gl.getUniformLocation(pr, 'uProj'),
      view: gl.getUniformLocation(pr, 'uView'),
      model: gl.getUniformLocation(pr, 'uModel'),
      light: gl.getUniformLocation(pr, 'uLight'),
      mul: gl.getUniformLocation(pr, 'uColorMul'),
      alpha: gl.getUniformLocation(pr, 'uAlpha'),
      unlit: gl.getUniformLocation(pr, 'uUnlit'),
      fogColor: gl.getUniformLocation(pr, 'uFogColor'),
      fogNF: gl.getUniformLocation(pr, 'uFogNF'),
      time: gl.getUniformLocation(pr, 'uTime'),
      uvScale: gl.getUniformLocation(pr, 'uUvScale'),
      useTex: gl.getUniformLocation(pr, 'uUseTex'),
      dapple: gl.getUniformLocation(pr, 'uDapple'),
      nrmStr: gl.getUniformLocation(pr, 'uNrmStr'),
      alb: gl.getUniformLocation(pr, 'uAlb'),
      nrm: gl.getUniformLocation(pr, 'uNrm'),
      camRight: gl.getUniformLocation(pr, 'uCamRight'),
      camUp: gl.getUniformLocation(pr, 'uCamUp'),
      cull: gl.getUniformLocation(pr, 'uCull'),
      fall: gl.getUniformLocation(pr, 'uFall'),
      splash: gl.getUniformLocation(pr, 'uSplash'),
      camPos: gl.getUniformLocation(pr, 'uCamPos'),
      wet: gl.getUniformLocation(pr, 'uWet'),
      lightC: gl.getUniformLocation(pr, 'uLightC'),
      hemiSky: gl.getUniformLocation(pr, 'uHemiSky'),
      hemiGround: gl.getUniformLocation(pr, 'uHemiGround'),
    };
    gl.uniform1f(R.u.cull, 0);
    gl.uniform1f(R.u.fall, 0);
    gl.uniform1f(R.u.wet, 0);
    gl.uniform3f(R.u.lightC, 0.66, 0.60, 0.50);
    gl.uniform3f(R.u.hemiSky, 0.30, 0.38, 0.44);
    gl.uniform3f(R.u.hemiGround, 0.10, 0.13, 0.09);
    gl.uniform3f(R.u.camRight, 1, 0, 0);
    gl.uniform3f(R.u.camUp, 0, 1, 0);
    gl.uniform1i(R.u.alb, 3);
    gl.uniform1i(R.u.nrm, 4);
    gl.uniform1f(R.u.useTex, 0);
    gl.uniform1f(R.u.uvScale, 1);
    gl.uniform1f(R.u.nrmStr, 1);
    gl.uniform1f(R.u.dapple, 0);
    // === slice 35: instanced scene program (shares FS with main pass).
    // VS layout: loc0 pos / loc1 color / loc2 normal + loc4/5 instance vec4
    // (HPT createInstancedMesh convention: aInstA=xyz+scale, aInstB=yaw/w/sp/tint)
    const VS_INST = [
      '#version 300 es',
      'layout(location=0) in vec3 aPos;',
      'layout(location=1) in vec3 aColor;',
      'layout(location=2) in vec3 aNormal;',
      'layout(location=3) in float aHeight;',
      'layout(location=4) in vec4 aInstA;',
      'layout(location=5) in vec4 aInstB;',
      'uniform mat4 uProj, uView;',
      'uniform float uUvScale;',
      'uniform float uWind;',
      'uniform highp float uTime;',
      'uniform mediump vec3 uCamPosI;', // renamed: FS uCamPos link-check quirk in Chrome
      'out vec3 vC; out vec3 vN; out vec3 vW;',
      'out vec2 vUvT;',
      'out vec2 vUvA;',
      'out float vAO;',
      'out float vDist;',
      // HPT blades_flowers tuft palette (:346 multi-species turf), VS-side species pick
      '  vec3 pal(float s) {',
      '    if (s < 0.5) return vec3(0.16, 0.34, 0.14);',
      '    if (s < 1.5) return vec3(0.24, 0.46, 0.18);',
      '    if (s < 2.5) return vec3(0.30, 0.42, 0.14);',
      '    if (s < 3.5) return vec3(0.42, 0.44, 0.18);',
      '    return vec3(0.45, 0.42, 0.16);',
      '  }',
      'void main() {',
      '  vec3 p = aPos * aInstA.w;',
      '  float cy = cos(aInstB.x), sy = sin(aInstB.x);',
      '  vec3 rp = vec3(p.x * cy - p.z * sy, p.y, p.x * sy + p.z * cy);',
      '  rp.xz *= aInstB.y;',
      // === HPT tuft VS (:303-328) port: clip cull, far thin-out, width comp,
      // easePop pop-in, wind sway; gated by uWind so static instanced meshes
      // (pebbles) stay untouched ===
      '  if (uWind > 0.5) {',
      '    vec4 clipC = uProj * uView * vec4(aInstA.xyz, 1.0);',
      '    if (clipC.w < -4.0 || abs(clipC.x) > clipC.w * 1.25 + 4.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '    float dist = length(aInstA.xyz - uCamPosI);',
      '    float farKeep = smoothstep(215.0, 145.0, dist);',
      '    float thinProb = mix(1.0, 0.42, smoothstep(98.0, 215.0, dist));',
      '    float thinKeep = (dist < 98.0) ? 1.0 : step(fract(aInstB.x * 7.13 + aInstB.w * 3.17), thinProb);',
      '    if (farKeep * thinKeep < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '    float fwc = 1.0 + smoothstep(65.0, 195.0, dist) * 0.85;',
      '    float easePop = 1.0 - pow(1.0 - farKeep, 3.0);',
      '    rp.xz *= fwc;',
      '    rp.y *= easePop;',
      '    float t = aHeight;',
      '    rp.x += sin(uTime * 2.4 + aInstA.x * 0.24 + aInstA.z * 0.21) * 0.11 * t * t;',
      '    rp -= vec3(0.0, 0.18 * (1.0 - easePop), 0.0);',
      '  }',
      '  vec3 wp = aInstA.xyz + rp;',
      '  vec3 n = vec3(aNormal.x * cy - aNormal.z * sy, aNormal.y, aNormal.x * sy + aNormal.z * cy);',
      '  vW = wp; vN = n;',
      '  vC = (uWind > 0.5 ? pal(aInstB.z) : aColor) * aInstB.w;',
      '  vUvT = wp.xz * uUvScale;',
      '  vUvA = vec2(0.0);',
      '  vAO = 1.0;',
      '  vec4 vp = uView * vec4(wp, 1.0);',
      '  vDist = length(vp.xyz);',
      '  gl_Position = uProj * vp;',
      '}',
    ].join('\n');
    const ivs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(ivs, VS_INST); gl.compileShader(ivs);
    if (!gl.getShaderParameter(ivs, gl.COMPILE_STATUS)) throw new Error('VS_INST: ' + gl.getShaderInfoLog(ivs));
    R.instProg = gl.createProgram();
    gl.attachShader(R.instProg, ivs); gl.attachShader(R.instProg, fs); gl.linkProgram(R.instProg);
    if (!gl.getProgramParameter(R.instProg, gl.LINK_STATUS)) throw new Error('INSTLINK: ' + gl.getProgramInfoLog(R.instProg));
    R.iu = {
      proj: gl.getUniformLocation(R.instProg, 'uProj'),
      view: gl.getUniformLocation(R.instProg, 'uView'),
      uvScale: gl.getUniformLocation(R.instProg, 'uUvScale'),
      camPos: gl.getUniformLocation(R.instProg, 'uCamPosI'),
      light: gl.getUniformLocation(R.instProg, 'uLight'),
      mul: gl.getUniformLocation(R.instProg, 'uColorMul'),
      alpha: gl.getUniformLocation(R.instProg, 'uAlpha'),
      unlit: gl.getUniformLocation(R.instProg, 'uUnlit'),
      fogColor: gl.getUniformLocation(R.instProg, 'uFogColor'),
      fogNF: gl.getUniformLocation(R.instProg, 'uFogNF'),
      useTex: gl.getUniformLocation(R.instProg, 'uUseTex'),
      nrmStr: gl.getUniformLocation(R.instProg, 'uNrmStr'),
      dapple: gl.getUniformLocation(R.instProg, 'uDapple'),
      wind: gl.getUniformLocation(R.instProg, 'uWind'),
      time: gl.getUniformLocation(R.instProg, 'uTime'),
      lightC: gl.getUniformLocation(R.instProg, 'uLightC'),
      hemiSky: gl.getUniformLocation(R.instProg, 'uHemiSky'),
      hemiGround: gl.getUniformLocation(R.instProg, 'uHemiGround'),
    };
    gl.uniform1f(R.iu.wind, 0);
    gl.uniform1f(R.iu.useTex, 0);
    gl.uniform1f(R.iu.uvScale, 1);
    gl.uniform1f(R.iu.nrmStr, 1);
    gl.uniform1f(R.iu.dapple, 0);
    gl.uniform1f(R.iu.alpha, 1);
    gl.uniform1f(R.iu.unlit, 0);
    gl.uniform3f(R.iu.lightC, 0.66, 0.60, 0.50);
    gl.uniform3f(R.iu.hemiSky, 0.30, 0.38, 0.44);
    gl.uniform3f(R.iu.hemiGround, 0.10, 0.13, 0.09);
    // post program + fullscreen triangle
    const pvs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(pvs, PVS); gl.compileShader(pvs);
    if (!gl.getShaderParameter(pvs, gl.COMPILE_STATUS)) throw new Error('PVS: ' + gl.getShaderInfoLog(pvs));
    const pfs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(pfs, PFS); gl.compileShader(pfs);
    if (!gl.getShaderParameter(pfs, gl.COMPILE_STATUS)) throw new Error('PFS: ' + gl.getShaderInfoLog(pfs));
    R.postProg = gl.createProgram();
    gl.attachShader(R.postProg, pvs); gl.attachShader(R.postProg, pfs); gl.linkProgram(R.postProg);
    if (!gl.getProgramParameter(R.postProg, gl.LINK_STATUS)) throw new Error('POSTLINK: ' + gl.getProgramInfoLog(R.postProg));
    R.pu = {
      tex: gl.getUniformLocation(R.postProg, 'uTex'),
      res: gl.getUniformLocation(R.postProg, 'uRes'),
      rain: gl.getUniformLocation(R.postProg, 'uRain'),
      timer: gl.getUniformLocation(R.postProg, 'uTimeR'),
      bloom: gl.getUniformLocation(R.postProg, 'uBloom'),
      kuh: gl.getUniformLocation(R.postProg, 'uKuh'),
      depth: gl.getUniformLocation(R.postProg, 'uDepth'),
      near: gl.getUniformLocation(R.postProg, 'uNear'),
      far: gl.getUniformLocation(R.postProg, 'uFar'),
      focus: gl.getUniformLocation(R.postProg, 'uFocus'),
      dof: gl.getUniformLocation(R.postProg, 'uDof'),
      ssr: gl.getUniformLocation(R.postProg, 'uSsr'),
      kuhMix: gl.getUniformLocation(R.postProg, 'uKuhMix'),
      filterId: gl.getUniformLocation(R.postProg, 'uFilterId'),
      eyeExposure: gl.getUniformLocation(R.postProg, 'uEyeExposure'),
      pauseBlur: gl.getUniformLocation(R.postProg, 'uPauseBlur'),
    };
    gl.uniform1f(R.pu.ssr, 0);
    gl.uniform1f(R.pu.kuhMix, 0.35);
    gl.uniform1i(R.pu.bloom, 1);
    gl.uniform1i(R.pu.kuh, 2);
    gl.uniform1i(R.pu.depth, 3);
    gl.uniform1f(R.pu.near, 0.1);
    gl.uniform1f(R.pu.far, 100);
    gl.uniform1f(R.pu.focus, 12);
    gl.uniform1f(R.pu.dof, 0);
    // extra post programs: bright pass / separable blur / kuwahara
    function mkPost(fsSrc) {
      const v = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(v, PVS); gl.compileShader(v);
      if (!gl.getShaderParameter(v, gl.COMPILE_STATUS)) throw new Error('PVS2: ' + gl.getShaderInfoLog(v));
      const f = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(f, fsSrc); gl.compileShader(f);
      if (!gl.getShaderParameter(f, gl.COMPILE_STATUS)) throw new Error('PFS2: ' + gl.getShaderInfoLog(f));
      const p = gl.createProgram();
      gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('POSTLINK2: ' + gl.getProgramInfoLog(p));
      return p;
    }
    R.brightProg = mkPost(BRIGHT);
    R.blurProg = mkPost(BLUR);
    R.kuhProg = mkPost(KUW);
    R.bu = { tex: gl.getUniformLocation(R.brightProg, 'uTex') };
    R.lu = { tex: gl.getUniformLocation(R.blurProg, 'uTex'), dir: gl.getUniformLocation(R.blurProg, 'uDir') };
    R.ku = { tex: gl.getUniformLocation(R.kuhProg, 'uTex'), texel: gl.getUniformLocation(R.kuhProg, 'uTexel') };
    R.rainV = 0; R.rainT = 0;
    const tri = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    R.postVao = gl.createVertexArray();
    gl.bindVertexArray(R.postVao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    // sky dome program (HPT sky_backdrop gradient + sun glow)
    const svs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(svs, SKYVS); gl.compileShader(svs);
    if (!gl.getShaderParameter(svs, gl.COMPILE_STATUS)) throw new Error('SKYVS: ' + gl.getShaderInfoLog(svs));
    const sfs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(sfs, SKYFS); gl.compileShader(sfs);
    if (!gl.getShaderParameter(sfs, gl.COMPILE_STATUS)) throw new Error('SKYFS: ' + gl.getShaderInfoLog(sfs));
    R.skyProg = gl.createProgram();
    gl.attachShader(R.skyProg, svs); gl.attachShader(R.skyProg, sfs); gl.linkProgram(R.skyProg);
    if (!gl.getProgramParameter(R.skyProg, gl.LINK_STATUS)) throw new Error('SKYLINK: ' + gl.getProgramInfoLog(R.skyProg));
    R.su = {
      right: gl.getUniformLocation(R.skyProg, 'uCamRight'),
      up: gl.getUniformLocation(R.skyProg, 'uCamUp'),
      fwd: gl.getUniformLocation(R.skyProg, 'uFwd'),
      tan: gl.getUniformLocation(R.skyProg, 'uTan'),
      aspect: gl.getUniformLocation(R.skyProg, 'uAspect'),
      sun: gl.getUniformLocation(R.skyProg, 'uSunDir'),
      storm: gl.getUniformLocation(R.skyProg, 'uStorm'),
      timeS: gl.getUniformLocation(R.skyProg, 'uTimeS'),
      moodT: gl.getUniformLocation(R.skyProg, 'uMoodT'),
      zen: gl.getUniformLocation(R.skyProg, 'uZen'),
      mid: gl.getUniformLocation(R.skyProg, 'uMid'),
      hor: gl.getUniformLocation(R.skyProg, 'uHor'),
    };
    gl.uniform3f(R.su.zen, 0.26, 0.42, 0.68);
    gl.uniform3f(R.su.mid, 0.60, 0.59, 0.63);
    gl.uniform3f(R.su.hor, 0.86, 0.72, 0.56);
    R.fboW = 0; R.fboH = 0;
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.55, 0.68, 0.80, 1);
    return true;
  };

  R.ensureFbo = function () {
    const gl = R.gl;
    if (R.fboW === R.w && R.fboH === R.h) return;
    if (R.fbo) gl.deleteFramebuffer(R.fbo);
    if (R.tex) gl.deleteTexture(R.tex);
    if (R.depth) gl.deleteRenderbuffer(R.depth);
    R.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, R.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, R.w, R.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // depth as samplable texture (post DOF reads it, HPT frame_post spirit)
    if (R.depthTex) gl.deleteTexture(R.depthTex);
    R.depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, R.depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, R.w, R.h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    R.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.tex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, R.depthTex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('FBO incomplete');
    // half-res aux targets: bloom ping-pong + kuwahara (HPT post chain)
    const hw = Math.max(1, R.w >> 1), hh = Math.max(1, R.h >> 1);
    R.hw = hw; R.hh = hh;
    function auxTex() {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hw, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    function auxFbo(t) {
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return f;
    }
    if (R.aA) gl.deleteFramebuffer(R.aA);
    if (R.aB) gl.deleteFramebuffer(R.aB);
    if (R.aK) gl.deleteFramebuffer(R.aK);
    if (R.aAt) gl.deleteTexture(R.aAt);
    if (R.aBt) gl.deleteTexture(R.aBt);
    if (R.aKt) gl.deleteTexture(R.aKt);
    R.aAt = auxTex(); R.aBt = auxTex(); R.aKt = auxTex();
    R.aA = auxFbo(R.aAt);
    R.aB = auxFbo(R.aBt);
    R.aK = auxFbo(R.aKt);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    R.fboW = R.w; R.fboH = R.h;
  };

  // post chain: bright -> blur H/V (bloom) -> kuwahara -> graded composite
  R.endFrame = function () {
    const gl = R.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(R.postVao);
    if (R.postOff) {
      // debug: skip aux passes, feed scene into bloom/kuh slots
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, R.w, R.h);
      gl.useProgram(R.postProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, R.tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, R.tex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, R.tex);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, R.depthTex);
      gl.uniform2f(R.pu.res, R.w, R.h);
      gl.uniform1f(R.pu.rain, R.rainV);
      gl.uniform1f(R.pu.timer, R.rainT);
      gl.uniform1f(R.pu.filterId, PV.FILTER || 0);
      gl.uniform1f(R.pu.eyeExposure, R.eyeV || 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
      gl.enable(gl.DEPTH_TEST);
      return;
    }
    // 1. bright pass (half res)
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.aA);
    gl.viewport(0, 0, R.hw, R.hh);
    gl.useProgram(R.brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, R.tex);
    gl.uniform1i(R.bu.tex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 2. separable blur ping-pong
    gl.useProgram(R.blurProg);
    gl.uniform1i(R.lu.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.aB);
    gl.bindTexture(gl.TEXTURE_2D, R.aAt);
    gl.uniform2f(R.lu.dir, 1 / R.hw, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.aA);
    gl.bindTexture(gl.TEXTURE_2D, R.aBt);
    gl.uniform2f(R.lu.dir, 0, 1 / R.hh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 3. kuwahara painterly pass (half res)
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.aK);
    gl.useProgram(R.kuhProg);
    gl.bindTexture(gl.TEXTURE_2D, R.tex);
    gl.uniform1i(R.ku.tex, 0);
    gl.uniform2f(R.ku.texel, 1 / R.w, 1 / R.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 4. composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, R.w, R.h);
    gl.useProgram(R.postProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, R.tex);
    gl.uniform1i(R.pu.tex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, R.aAt);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, R.aKt);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, R.depthTex);
    gl.uniform2f(R.pu.res, R.w, R.h);
    gl.uniform1f(R.pu.rain, R.rainV);
    gl.uniform1f(R.pu.timer, R.rainT);
    gl.uniform1f(R.pu.filterId, PV.FILTER || 0);
    gl.uniform1f(R.pu.eyeExposure, R.eyeV || 1);
    gl.uniform1f(R.pu.pauseBlur, R.pbV || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
  };

  // sky dome pass: fullscreen gradient behind everything (depth write off)
  R.drawSky = function () {
    const gl = R.gl;
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(R.skyProg);
    gl.bindVertexArray(R.postVao);
    gl.uniform3f(R.su.right, R.br[0], R.br[1], R.br[2]);
    gl.uniform3f(R.su.up, R.br[3], R.br[4], R.br[5]);
    gl.uniform3f(R.su.fwd, R.fwd[0], R.fwd[1], R.fwd[2]);
    gl.uniform1f(R.su.tan, R.tanV);
    gl.uniform1f(R.su.aspect, R.w / R.h);
    gl.uniform1f(R.su.storm, R.wxStorm !== undefined ? R.wxStorm : (R.rainV || 0));
    gl.uniform1f(R.su.timeS, R.skyT || 0);
    const mt = R.moodSky || [1, 1, 1];
    gl.uniform3f(R.su.moodT, mt[0], mt[1], mt[2]);
    // three-layer sky: weather table values or pre-slice-41 defaults
    const sz = R.skyZen || [0.26, 0.42, 0.68];
    const sm = R.skyMid || [0.60, 0.59, 0.63];
    const sh = R.skyHor || [0.86, 0.72, 0.56];
    gl.uniform3f(R.su.zen, sz[0], sz[1], sz[2]);
    gl.uniform3f(R.su.mid, sm[0], sm[1], sm[2]);
    gl.uniform3f(R.su.hor, sh[0], sh[1], sh[2]);
    gl.uniform3f(R.su.sun, R.wx ? R.wxDir[0] : -0.44, R.wx ? R.wxDir[1] : 0.78, R.wx ? R.wxDir[2] : 0.39);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.useProgram(R.prog);
  };

  // cinematic DOF: focus distance + max CoC (main sets per camera preset)
  R.setDof = function (focus, max) {
    R.gl.uniform1f(R.pu.focus, focus);
    R.gl.uniform1f(R.pu.dof, max);
  };

  R.dprScale = 1; // auto-perf ladder (slice 40): render-scale steps under the quality dpr cap
  R.resize = function () {
    const q = PV.QUALITY[PV.QUALITY_KEY];
    const dpr = Math.min(window.devicePixelRatio || 1, q.dpr) * (R.dprScale || 1);
    const w = Math.max(1, Math.floor(R.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(R.canvas.clientHeight * dpr));
    if (R.canvas.width !== w || R.canvas.height !== h) { R.canvas.width = w; R.canvas.height = h; }
    R.w = w; R.h = h;
    // quality-gated post chain (HPT preset pattern): kuwahara mix + SSR switch
    R.kuhMix = q.kuh ? 0.35 : 0.0;
    R.ssrOn = q.ssr ? 1 : 0;
    if (R.pu.kuhMix) R.gl.uniform1f(R.pu.kuhMix, R.kuhMix);
    R.setRain(R.rainV || 0, R.rainT || 0);
  };

  // === slice 35: instanced draw helper (scene FS shared with main pass) ===
  R.drawInstanced = function (mesh, n, tuft) {
    const gl = R.gl;
    gl.useProgram(R.instProg);
    gl.uniform1f(R.iu.wind, tuft ? 1 : 0);
    gl.uniform1f(R.iu.time, R.curTime || 0);
    gl.uniformMatrix4fv(R.iu.proj, false, R.curProj);
    gl.uniformMatrix4fv(R.iu.view, false, R.curView);
    gl.uniform1f(R.iu.uvScale, 1);
    if (PV.Cam && PV.Cam.eye) gl.uniform3f(R.iu.camPos, PV.Cam.eye[0], PV.Cam.eye[1], PV.Cam.eye[2]);
    const ild = R.wx ? R.wxDir : [-0.45, 0.80, 0.40];
    gl.uniform3f(R.iu.light, ild[0], ild[1], ild[2]);
    const ilc = R.wx ? [R.wx.color[0] * 0.52, R.wx.color[1] * 0.52, R.wx.color[2] * 0.52] : [0.66, 0.60, 0.50];
    const ihs = R.wx ? R.wx.hemiSky : [0.30, 0.38, 0.44];
    const ihg = R.wx ? R.wx.hemiGround : [0.10, 0.13, 0.09];
    gl.uniform3f(R.iu.lightC, ilc[0], ilc[1], ilc[2]);
    gl.uniform3f(R.iu.hemiSky, ihs[0], ihs[1], ihs[2]);
    gl.uniform3f(R.iu.hemiGround, ihg[0], ihg[1], ihg[2]);
    gl.uniform3f(R.iu.mul, 1, 1, 1);
    gl.uniform1f(R.iu.alpha, 1);
    gl.uniform1f(R.iu.unlit, 0);
    gl.uniform1f(R.iu.useTex, 0);
    gl.uniform1f(R.iu.nrmStr, 1);
    gl.uniform1f(R.iu.dapple, 0);
    const fg = PV.FOG || { color: [0.6, 0.7, 0.76], near: 16, far: 55 };
    const fgc = R.moodFog || fg.color;
    gl.uniform3f(R.iu.fogColor, fgc[0], fgc[1], fgc[2]);
    gl.uniform2f(R.iu.fogNF, fg.near, fg.far);
    gl.bindVertexArray(mesh.vao);
    if (mesh.indexed) gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, mesh.indexType, 0, n);
    else gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, n);
    gl.bindVertexArray(null);
    gl.useProgram(R.prog);
  };

  R.frame = function (proj, view) {
    const gl = R.gl;
    R.ensureFbo();
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.fbo);
    gl.viewport(0, 0, R.w, R.h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(R.prog);
    gl.uniformMatrix4fv(R.u.proj, false, proj);
    gl.uniformMatrix4fv(R.u.view, false, view);
    R.curProj = proj; R.curView = view;
    // camera basis rows for billboard leaf cards
    R.setBasis(view[0], view[4], view[8], view[1], view[5], view[9]);
    R.br = [view[0], view[4], view[8], view[1], view[5], view[9]];
    R.fwd = [-view[2], -view[6], -view[10]];
    R.tanV = 1 / proj[5];
    if (PV.Cam && PV.Cam.eye) gl.uniform3f(R.u.camPos, PV.Cam.eye[0], PV.Cam.eye[1], PV.Cam.eye[2]);
    // === slice 41: weather light rig. R.wx set => preset dir/color/hemi drive
    // light dir + color + hemisphere bounce; null => pre-slice-41 hardcoded look.
    // color->lightC mapping: preset color (HDR ~0.78-1.38) * 0.52 lands the
    // brightest tier (goldmist 1.38) near the old fixed 0.66 peak (registered
    // adaptation, pack/01 note: dir/color/hemi feed the lighting directly). ===
    const ld = R.wx ? R.wxDir : [-0.45, 0.80, 0.40];
    gl.uniform3f(R.u.light, ld[0], ld[1], ld[2]);
    const lc = R.wx ? [R.wx.color[0] * 0.52, R.wx.color[1] * 0.52, R.wx.color[2] * 0.52] : [0.66, 0.60, 0.50];
    const hs = R.wx ? R.wx.hemiSky : [0.30, 0.38, 0.44];
    const hg = R.wx ? R.wx.hemiGround : [0.10, 0.13, 0.09];
    gl.uniform3f(R.u.lightC, lc[0], lc[1], lc[2]);
    gl.uniform3f(R.u.hemiSky, hs[0], hs[1], hs[2]);
    gl.uniform3f(R.u.hemiGround, hg[0], hg[1], hg[2]);
    gl.uniform3f(R.u.mul, 1, 1, 1);
    gl.uniform1f(R.u.alpha, 1);
    gl.uniform1f(R.u.unlit, 0);
    gl.uniform1f(R.u.cull, 0);
    const fg = PV.FOG || { color: [0.6, 0.7, 0.76], near: 16, far: 55 };
    const fgc = R.moodFog || fg.color;
    gl.uniform3f(R.u.fogColor, fgc[0], fgc[1], fgc[2]);
    gl.uniform2f(R.u.fogNF, fg.near, fg.far);
  };

  R.setUnlit = function (v) { R.gl.uniform1f(R.u.unlit, v); };
  // NOTE: uniform locations are per-program; these setters run while the POST
  // program may still be bound, so bind the scene program first (GL silently
  // ignores cross-program locations)
  // === copied from HPT frame_post :644/:907 eye-exposure: smoothed adaptation;
  // driver here = weather (storm lifts exposure like HPT's dark-rain adaptation);
  // readback-based auto-exposure NOT ported (documented deviation) ===
  R.setTime = function (t) {
    R.skyT = t;
    const target = (R.rainV > 0.5 ? 1.25 : 1.0) * (R.userExp || 1) * (R.moodExp || 1);
    const e0 = (R.eyeV === undefined ? 1 : R.eyeV);
    R.eyeV = e0 + (target - e0) * 0.03;
    const p0 = (R.pbV === undefined ? 0 : R.pbV);
    R.pbV = p0 + ((R.pbTarget || 0) - p0) * 0.10;
    R.gl.useProgram(R.prog); R.gl.uniform1f(R.u.time, t);
    R.curTime = t;
  };

  // dapple shade for multiplicative shadow quads: dapple(1, uvScale) on, dapple(0) off
  R.dapple = function (on, scale) {
    const gl = R.gl;
    if (!on) { gl.uniform1f(R.u.dapple, 0); return; }
    const t = PV.Tex && PV.Tex.dapple;
    if (!t) { gl.uniform1f(R.u.dapple, 0); return; }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t.a);
    gl.uniform1f(R.u.dapple, 1);
    gl.uniform1f(R.u.uvScale, scale || 0.9);
  };

  // procedural texture for ground-family draws: useTex('lawn'|'soil'|'moss', uvScale, normalStrength); useTex(0) off
  R.useTex = function (fam, scale, str) {
    const gl = R.gl;
    gl.uniform1f(R.u.cull, 0); // ground/plant passes must never be per-vertex culled
    if (!fam) { gl.uniform1f(R.u.useTex, 0); return; }
    const t = PV.Tex && PV.Tex[fam];
    if (!t) { gl.uniform1f(R.u.useTex, 0); return; }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t.a);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, t.n);
    gl.uniform1f(R.u.useTex, 1);
    gl.uniform1f(R.u.uvScale, scale || 1);
    gl.uniform1f(R.u.nrmStr, str || 1);
  };

  // === copied from HPT glsl_common weather presets (:178-193 MIST):
  // fog/sky tint + exposure mood switch (clear=1 / mist=0 palette) ===
  R.setMood = function (v) {
    R.moodV = v;
    R.moodSky = v ? [0.80, 0.85, 0.90] : [1, 1, 1];
    R.moodFog = v ? [0.58, 0.64, 0.68] : null;
    R.moodExp = v ? 0.90 : 1.0;
  };

  // rain weather: setRain(0|1, timeSeconds); wet ground follows rain.
  // slice 41: in path scene the wet chain is driven by weather wetness
  // (R.setWet), not the rain toggle — setRain keeps rainV/SSR bookkeeping and
  // defers the wet uniform to wetV there (registered: game mode unchanged).
  R.setRain = function (v, t) {
    R.rainV = v; R.rainT = t;
    const wet = R.wx ? (R.wetV || 0) : v; // slice 42: weather owns wet in any scene
    R.gl.useProgram(R.prog);
    R.gl.uniform1f(R.u.wet, wet);
    R.gl.useProgram(R.postProg);
    R.gl.uniform1f(R.pu.ssr, wet * (R.ssrOn === undefined ? 1 : R.ssrOn));
  };

  // === slice 41: wetness slider (weather wetness -> slippery chain + SSR gate)
  R.setWet = function (v) {
    R.wetV = v;
    const wet = R.wx ? v : (R.rainV || 0); // slice 42: weather-owned wetness slider
    R.gl.useProgram(R.prog);
    R.gl.uniform1f(R.u.wet, wet);
    R.gl.useProgram(R.postProg);
    R.gl.uniform1f(R.pu.ssr, wet * (R.ssrOn === undefined ? 1 : R.ssrOn));
  };

  // === slice 41: apply a weather preset (pack/01 field contract -> host
  // consumers). Unknown keys never reach here (PV.Weather falls back first).
  // tyndallStrength/cloudBright/cloudDark: no godray/cloud-tint consumer in
  // host — ignored and registered as deviations D2/D3, they do NOT touch
  // exposure (pack/01 rule). ===
  R.setWeather = function (pr, key) {
    R.wx = pr;
    R.wxKey = key;
    const d = pr.dir;
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    R.wxDir = [d[0] / l, d[1] / l, d[2] / l];
    R.skyZen = pr.skyZenith;
    R.skyMid = pr.skyMid;
    R.skyHor = pr.skyHorizon;
    R.moodFog = pr.fogColor;      // fog color override (frame/drawInstanced read moodFog)
    R.moodSky = null;             // weather owns the sky tint now
    R.moodExp = 1.0;
    R.wxStorm = (key === 'downpour') ? 1 : 0; // HPT sky_backdrop :504 storm gate
    R.userExp = pr.exposure;      // exposure -> tone map (setTime)
    R.rainD = pr.rainDensity;     // 3D streak density (rain3d subset draw)
    R.setWet(pr.wetness);
    R.setRain(pr.rainDensity > 0.02 ? Math.min(1, pr.rainOpacity / 1.2) : 0, R.rainT || 0);
  };

  // === slice 41: drop back to the game-mode look (scene switch path -> game)
  R.clearWeather = function () {
    R.wx = null;
    R.wxKey = null;
    R.skyZen = null; R.skyMid = null; R.skyHor = null;
    R.wxStorm = undefined;
    R.userExp = 1;
    R.rainD = 0;
    R.moodFog = R.moodV ? [0.58, 0.64, 0.68] : null;
    R.moodSky = R.moodV ? [0.80, 0.85, 0.90] : [1, 1, 1];
    R.moodExp = R.moodV ? 0.90 : 1.0;
    R.setWet(0);
    R.setRain(R.rainV || 0, R.rainT || 0);
  };

  // camera basis for billboard leaf cards (rows of the view rotation)
  R.setBasis = function (rx, ry, rz, ux, uy, uz) {
    R.dbgBasis = [rx, ry, rz, ux, uy, uz];
    R.gl.uniform3f(R.u.camRight, rx, ry, rz);
    R.gl.uniform3f(R.u.camUp, ux, uy, uz);
  };

  // bark mode: useTexBark('bark') binds bark family + uUseTex=4
  R.useTexBark = function (fam) {
    const gl = R.gl;
    const t = PV.Tex && PV.Tex[fam];
    if (!t) { gl.uniform1f(R.u.useTex, 0); return; }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t.a);
    gl.uniform1f(R.u.useTex, 4);
  };

  // contact-AO mode: useTexAO('ao') binds radial mask + uUseTex=3
  R.useTexAO = function (fam) {
    const gl = R.gl;
    const t = PV.Tex && PV.Tex[fam];
    if (!t) { gl.uniform1f(R.u.useTex, 0); return; }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t.a);
    gl.uniform1f(R.u.useTex, 3);
  };

  // leaf-card atlas mode: useTexCards('leafatlas') binds atlas + uUseTex=2
  R.useTexCards = function (fam) {
    const gl = R.gl;
    const t = PV.Tex && PV.Tex[fam];
    if (!t) { gl.uniform1f(R.u.useTex, 0); return; }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, t.a);
    gl.uniform1f(R.u.useTex, 2);
    gl.uniform1f(R.u.cull, 1);
  };

  R.bind = function (vao) { R.gl.bindVertexArray(vao); };
  R.setModel = function (m) { R.gl.uniformMatrix4fv(R.u.model, false, m); };
  R.setColor = function (r, g, b) { R.gl.uniform3f(R.u.mul, r, g, b); };
  R.setAlpha = function (a) { R.gl.uniform1f(R.u.alpha, a); };
  R.draw = function (n) { R.gl.drawArrays(R.gl.TRIANGLES, 0, n); };

  R.beginBlend = function () {
    const gl = R.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
  };
  // multiplicative blend: dst * src (src = shade factor), immune to alpha confusion
  R.beginMul = function () {
    const gl = R.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    gl.depthMask(false);
  };
  R.endBlend = function () {
    const gl = R.gl;
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  };
})();