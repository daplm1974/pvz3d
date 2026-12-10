# Pack 11 — 后处理扩展：SSR / Kuwahara / 质量档（frame_post.js + glsl_common.js）

来源：Hillpasstrail `src/frame_post.js`、`src/glsl_common.js`（AGPL-3.0）。
pvz3d 对应：renderer.js post 链（滤镜/ACES/暗角已有；SSR/kuh 有简版门控）；
本 pack 是 HPT 完整版：32+4 步 SSR、软 Kuwahara、4 档质量表。

## 水洼 SSR：32 步 march + 4 步二分精化（frame_post.js :410-470，逐字节选）
```glsl
// High-Precision Screen-Space Puddle Reflections (SSR) — optimized 32-step + 4-step binary refinement (0 visual loss, 20% faster!)
if (uSsrOn > 0.5 && centerS.a > 0.622 && centerS.a < 0.715 && linZ < 78.0) {
  float puddleMask = clamp((centerS.a - 0.62) / 0.085, 0.0, 1.0);
  float distFade = smoothstep(78.0, 12.0, linZ);
  // Animated rain-impact capillary ripples on puddle surface
  float rip1 = sin(vUv.x * 195.0 + vUv.y * 85.0 + uTime * 5.2);
  float rip2 = cos(vUv.x * 130.0 - vUv.y * 145.0 - uTime * 4.1);
  vec2 ripOff = vec2(rip1 * 0.0045 + rip2 * 0.0028, rip2 * 0.0022);
  // Planar reflection march upward in screen space with perspective horizon convergence
  float horizonY = 0.54;
  vec2 marchUv = vUv;
  float jitter = ign(gl_FragCoord.xy + fract(uTime * 0.7) * 53.0);
  vec3 ssrCol = vec3(0.0);
  float ssrHit = 0.0;
  float stepSize = 0.0086;
  vec2 prevUv = vUv;
  for (int si = 0; si < 32; si++) {
    float tStep = stepSize * (1.0 + float(si) * 0.095);
    float dirX = (0.50 - marchUv.x) * 0.06 + ripOff.x * 2.6;
    marchUv += vec2(dirX * tStep, tStep);
    if (marchUv.y > 0.985 || marchUv.x < 0.005 || marchUv.x > 0.995) break;
    vec2 sampleUv = clamp(marchUv + ripOff * (0.35 + 0.65 * float(si) / 32.0), vec2(0.003), vec2(0.997));
    float sz = linearDepth(texture(uDepth, sampleUv).r);
    vec4 sc = texture(uScene, sampleUv);
    // Valid reflection hit: above puddle horizon-wise, not a puddle pixel, and either distant scenery/trees/cliffs/sky or car rear
    bool isNotPuddle = !(sc.a > 0.615 && sc.a < 0.715);
    bool isCarHit = (sc.a > 0.72 && sc.a < 0.92) && (linZ < 18.0);
    float minDepthRatio = mix(0.85, 0.52, clamp(uTunnelFactor, 0.0, 1.0));
    bool isEnvHit = (sz >= linZ * minDepthRatio) && (sampleUv.y > vUv.y + 0.020 + jitter * 0.005);
    if (isNotPuddle && (isCarHit || isEnvHit)) {
      // 4-step binary refinement for crisp silhouette reflection edge
      vec2 lo = prevUv, hi = sampleUv;
      for (int bi = 0; bi < 4; bi++) {
        vec2 mid = 0.5 * (lo + hi);
        float mz = linearDepth(texture(uDepth, mid).r);
        float ma = texture(uScene, mid).a;
        bool mHit = !(ma > 0.615 && ma < 0.715) && ((ma > 0.72 && ma < 0.92 && linZ < 18.0) || mz >= linZ * minDepthRatio);
        if (mHit) hi = mid; else lo = mid;
      }
      vec2 hUv = clamp(hi + ripOff * 0.52, vec2(0.003), vec2(0.997));
      // 3-tap glossy wet-surface reflection + bloom emissive pickup (glossy cinema style)
      ssrCol = texture(uScene, hUv).rgb * 0.54
             + texture(uScene, clamp(hUv + vec2(uTexel.x * 2.4, 0.0), 0.003, 0.997)).rgb * 0.23
             + texture(uScene, clamp(hUv - vec2(uTexel.x * 2.4, 0.0), 0.003, 0.997)).rgb * 0.23
             + texture(uBloom, hUv).rgb * 0.35;
      float edgeFade = smoothstep(0.98, 0.82, hUv.y)
                     * smoothstep(0.00, 0.06, hUv.x) * smoothstep(1.00, 0.94, hUv.x);
      ssrHit = edgeFade * smoothstep(horizonY + 0.16, 0.05, vUv.y);
      break;
    }
    prevUv = sampleUv;
  }
  if (ssrHit > 0.01) {
    // Physically plausible wet-puddle Fresnel weighting (stronger at grazing distances, preserves mud edge contrast)
    float fresnelPud = mix(0.38, 0.78, smoothstep(
```
（源文件 :464+ 继续 Fresnel 权重公式，本 pack 未收。）

## Kuwahara 门控（:404-407，逐字节选；evalSoftKuwahara 定义 :326）
```glsl
if (uKuwaharaOn > 0.5 && !isSkyOrMtn && linZ > 28.0 && linZ < 150.0) {
  int rad = (linZ < 110.0) ? 2 : 1;
  float midBlend = smoothstep(28.0, 46.0, linZ) * smoothstep(150.0, 110.0, linZ) * 0.34;
  col = mix(col, evalSoftKuwahara(vUv, rad), midBlend);
}
```
JS 侧（:961-962）：`const useKuw = this.kuwaharaOverride !== null ? this.kuwaharaOverride : this.quality.kuwahara; gl.uniform1f(cp.u.uKuwaharaOn, useKuw ? 1.0 : 0.0);`

## 质量档全表（glsl_common.js :274-277，逐字节选）
```js
low:     { label: 'LOW',      dpr: 1.00, shadowSize: 1024, msaa: 0, bloom: true,  kuwahara: false, ssr: false, lensQuality: 1, grassDensity: 0.55, rainScale: 0.55, fogNear: 42, fogFar: 580 },
med:     { label: 'MED',      dpr: 1.15, shadowSize: 1536, msaa: 2, bloom: true,  kuwahara: false, ssr: false, lensQuality: 1, grassDensity: 0.80, rainScale: 0.85, fogNear: 42, fogFar: 680 },
high:    { label: 'ULTRA',    dpr: 1.50, shadowSize: 2048, msaa: 4, bloom: true,  kuwahara: false, ssr: true, lensQuality: 2, grassDensity: 1.00, rainScale: 1.15, fogNear: 46, fogFar: 920 },
xultra: { label: 'XULTRA',   dpr: 1.75, shadowSize: 4096, msaa: 4, bloom: true,  kuwahara: false, ssr: true, lensQuality: 3, grassDensity: 1.00, rainScale: 1.25, fogNear: 48, fogFar: 980 },
```

**移植要点**：①SSR 命中判据 = alpha 通道语义路由（水洼 0.62-0.715、车 0.72-0.92）
②32 步粗 march + 4 步二分 = 零视觉损失快 20% ③涟漪 ripOff 同时扰动 march
方向和采样 uv ④Kuwahara 只在中距（28-150m）非天空启用 ⑤质量档 4 级比
pvz3d 3 级多 xultra；fogNear/Far 随档变（远档雾更远）。