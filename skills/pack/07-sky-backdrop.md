# Pack 07 — 天空穹顶 FS（sky_backdrop.js）

来源：Hillpasstrail `src/sky_backdrop.js`（AGPL-3.0）。
pvz3d 对应：sky.js 三层渐变（简化版）；本 pack 是 HPT 完整版，含云/银边/风暴闪电。
结构：dome 顶点 `aPos * 1450.0 + uCamPos`，`gl_Position = p.xyww`（深度恒 1）。

## 天空 FS 主体（:271-359，逐字节选）
```glsl
#version 300 es
precision highp float;
in vec3 vDir;
uniform vec3 uLightDir;
uniform vec3 uSkyZenith;
uniform vec3 uSkyMid;
uniform vec3 uSkyHorizon;
uniform vec3 uCloudBright;
uniform vec3 uCloudDark;
uniform float uTime;
uniform float uStorm;
uniform float uClear;
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x),
             mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p * 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float y = max(d.y, 0.001);
  // Overcast Rainy Alpine Sky with Rayleigh/Mie Atmospheric Refraction
  vec3 zenith  = uSkyZenith;
  vec3 midSky  = uSkyMid;
  vec3 horizon = uSkyHorizon;
  vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.18, y));
  col = mix(col, zenith, smoothstep(0.14, 0.58, y));

  float sunDot = max(dot(d, uLightDir), 0.0);
  // Physical Rayleigh + Mie forward atmospheric refraction halo through rain cloud veil
  vec3 mieTint = mix(uCloudBright, uSkyHorizon * 1.15, 0.35);
  col += mieTint * (0.18 * pow(sunDot, 2.6) + 0.26 * pow(sunDot, 12.0));

  // Dense Layered Overcast Rain Clouds with Dramatic Silver-Lined Cloud-Breaks
  vec2 uv = d.xz / (y + 0.18) * 1.18 + vec2(uTime * 0.005, -uTime * 0.003);
  float c1 = fbm(uv * 1.15);
  float c2 = fbm(uv * 2.65 + vec2(c1 * 1.25, -c1 * 0.90));
  float c3 = fbm(uv * 5.20 - vec2(c2 * 0.68, c1 * 0.54));
  float cloudShape = c1 * 0.52 + c2 * 0.34 + c3 * 0.18;
  float dens = smoothstep(mix(0.36, 0.50, uClear), mix(0.64, 0.78, uClear), cloudShape) * mix(1.0, 0.72, uClear);

  // Lower ridge-hugging cumulus bank (sculpted, never a flat grey sheet)
  float az = atan(d.z, d.x);
  float ridgeCloud = fbm(vec2(az * 3.0 + uTime * 0.004, y * 7.8)) * 0.65 + fbm(vec2(az * 6.8, y * 14.5)) * 0.35;
  float lowBank = smoothstep(mix(0.40, 0.54, uClear), mix(0.68, 0.80, uClear), ridgeCloud) * smoothstep(0.015, 0.08, y) * smoothstep(0.38, 0.14, y) * mix(1.0, 0.55, uClear);
  float totalCloud = clamp(max(dens * smoothstep(0.015, 0.06, y), lowBank * 0.92), 0.0, 0.96);

  float litEdge = fbm((uv + uLightDir.xz * 0.28) * 1.15);
  float silverRim = smoothstep(0.18, 0.68, c1 - litEdge) * smoothstep(0.92, 0.36, totalCloud) * (0.45 + 0.55 * pow(sunDot, 2.0));
  float cLight = clamp((c1 - litEdge) * 5.4 + 0.36 + pow(sunDot, 2.2) * 0.28 + (c3 - 0.5) * 0.38 + lowBank * 0.12, 0.0, 1.0);
  vec3 cBelly  = uCloudDark;
  vec3 cMid    = mix(uCloudDark, uCloudBright, 0.52);
  vec3 cBright = uCloudBright;
  // Clean 3-tier anime cel cloud shading + luminous Mie silver-lining rim
  vec3 cloudCol = mix(cBelly, cMid, smoothstep(0.16, 0.42, cLight));
  cloudCol = mix(cloudCol, cBright, smoothstep(0.48, 0.76, cLight));
  cloudCol += uCloudBright * silverRim * 0.32;
  // Procedural Storm Sheet-Lightning Cloud Illumination
  if (uStorm > 0.1) {
    float boltCell = floor(uTime * 0.42);
    float boltAz = (hash21(vec2(boltCell, 3.7)) - 0.5) * 2.4;
    float boltDist = length(vec2(az - boltAz, (y - 0.24) * 3.2));
    float flashPulse = pow(max(0.0, sin(uTime * 1.85) * sin(uTime * 4.3 + 0.9)), 8.0);
    float sheetGlow = exp(-boltDist * boltDist * 4.2) * (0.28 + 1.45 * flashPulse) * uStorm;
    cloudCol += vec3(0.68, 0.84, 1.35) * sheetGlow * totalCloud;
  }
  col = mix(col, cloudCol, totalCloud);
  // Subtle Slanting Tyndall Sky Shafts through cloud gaps
```
（源文件 :359+ 继续 tyndall 光 shaft 实现，本 pack 未收；要抄读源仓该行号。）

## Uniform 接线（:499-504，逐字节选）
```js
if (this.skyProg.u.uSkyZenith) gl.uniform3fv(this.skyProg.u.uSkyZenith, PV.LIGHT.skyZenith);
if (this.skyProg.u.uStorm) gl.uniform1f(this.skyProg.u.uStorm, PV.LIGHT.weatherKey === 'downpour' ? 1.0 : 0.0);
```

**移植要点**：①云三层 fbm 域扭曲（c2 吃 c1、c3 吃 c2）才有卷曲感 ②银边 =
c1 与"光偏移版 c1"之差 ③uClear 同时控云量阈值和密度（clear 档云稀薄）
④风暴闪电 = 每 0.42s 换 boltAz 格 + 双 sin 乘积 8 次幂脉冲（不是随机闪）。
pvz3d 接入点：sky.js FS 替换 + weather.js 的 skyZenith/skyMid/skyHorizon/
cloudBright/cloudDark 字段已有（pack/01），缺 cloudBright/cloudDark 消费。