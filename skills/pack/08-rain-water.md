# Pack 08 — 分层雨丝 + 溅射/ Lens 雨滴（fx_rain.js + frame_post.js）

来源：Hillpasstrail `src/fx_rain.js`、`src/frame_post.js`（AGPL-3.0）。
pvz3d 对应：rain3d.js 单层雨丝；本 pack 是 HPT 三层分层版 + 落地溅射 + 镜头雨滴。

## 三层雨丝参数表（fx_rain.js :484-523，逐字节选）
```js
// Item 4: Stratified Rain (Near fast short lens streaks + Mid faint slope rain, ZERO far streaks!)
if (!inTunnel) {
  const rp = this.rainProg;
  const dens = renderer.quality.rainScale * PV.LIGHT.rainDensity;
  const opac = PV.LIGHT.rainOpacity;
  if (dens > 0.005 && opac > 0.005) {
    gl.useProgram(rp.prog);
    gl.uniformMatrix4fv(rp.u.uViewProj, false, renderer.vpMat);
    gl.uniform3fv(rp.u.uCamPos, renderer.camPos);
    gl.uniform3fv(rp.u.uCamRight, camRight);
    if (rp.u.uCarFwd) gl.uniform3fv(rp.u.uCarFwd, renderer.carFwd || FALLBACK_FWD);
    if (rp.u.uSpeedNorm) gl.uniform1f(rp.u.uSpeedNorm, spdN);
    gl.uniform1f(rp.u.uTime, time);
    // Tier 1: Fine silky near-lens cyber back-swept rain streaks
    gl.uniform1f(rp.u.uBoxW, 14.0);
    gl.uniform1f(rp.u.uBoxH, 11.5);
    gl.uniform1f(rp.u.uSpeed, 30.0);
    gl.uniform1f(rp.u.uStreakLen, 0.86);
    gl.uniform1f(rp.u.uStreakW, 0.0028);
    gl.uniform1f(rp.u.uAlpha, 0.30 * opac);
    gl.bindVertexArray(this.nearRainVao);
    gl.drawArrays(gl.TRIANGLES, 0, Math.min(MAX_RAIN_NEAR, Math.floor(MAX_RAIN_NEAR * dens)) * 6);
    // Tier 2: Midground fine angled alpine rain curtain
    gl.uniform1f(rp.u.uBoxW, 34.0);
    gl.uniform1f(rp.u.uBoxH, 17.0);
    gl.uniform1f(rp.u.uSpeed, 26.0);
    gl.uniform1f(rp.u.uStreakLen, 1.05);
    gl.uniform1f(rp.u.uStreakW, 0.0046);
    gl.uniform1f(rp.u.uAlpha, 0.17 * opac);
    gl.bindVertexArray(this.midRainVao);
    gl.drawArrays(gl.TRIANGLES, 0, Math.min(MAX_RAIN_MID, Math.floor(MAX_RAIN_MID * dens)) * 6);
    // Tier 3: Far atmospheric rain veil drifting across pine canopy
    gl.uniform1f(rp.u.uBoxW, 62.0);
    gl.uniform1f(rp.u.uBoxH, 24.0);
    gl.uniform1f(rp.u.uSpeed, 19.0);
    gl.uniform1f(rp.u.uStreakLen, 1.48);
    gl.uniform1f(rp.u.uStreakW, 0.0095);
    // ...alpha + drawArrays 同构（:524+）
```

## 溅射池（fx_rain.js :297-322 契约摘要）
雨滴落地 → 环形涟漪 quad（add-blend，半径随龄扩张、alpha 随龄衰减）+
mist puff（大半径低 alpha）；池大小 = quality.rainScale 决定；每滴雨
spawn 时记录落点 y=地面高度，涟漪贴地（y+0.01）避免 z-fight。

## 镜头雨滴 aperture（frame_post.js :552-562，逐字节选）
```glsl
// V8 WEATHER-LINKED OPTICAL LENS & COCKPIT GLASS REFRACTION / SUN-GLINT DIRTY SPOTS
// - Rainy Chase: full camera-lens refractive droplets + dirty-lens smudges
// - Rainy 1st-Person Cockpit: fullscreen camera-lens drops OFF -> ONLY pixel-exact
//   windshield & side-window glass (linZ > 1.08m) gets optical refractive droplets + smudges!
// - Clear / Sunny Weather: ZERO wet raindrops, leaving sun-illuminated dusty/dirty spots
//   that glint warmly when sunlight hits the camera lens or car glass!
float isCockpit = clamp(uCockpitMode, 0.0, 1.0);
// Pixel-exact cockpit glass aperture mask via depth buffer (solid cabin interior < 0.96m, exterior through glass > 1.12m)
float glassAperture = smoothstep(0.96, 1.12, linZ);
float surfaceMask = mix(1.0, glassAperture, isCockpit);
// Raindrops strictly tied to active rain or puddle splash (0.0 in clear/sunny weather!)
float activeRain = smoothstep(0.06, 0.52, uRainLevel);
```

**移植要点**：①三层 = 盒宽 14/34/62 + 速度 30/26/19 + 长 0.86/1.05/1.48 +
宽 0.0028/0.0046/0.0095 + alpha 0.30/0.17/…（近快短细亮、远慢长粗淡）
②密度子集绘制 `floor(MAX * dens) * 6`（顶点数即密度旋钮，零分支）
③镜头雨滴必须挂 activeRain 门（晴天 0 滴，只留灰尘斑点）
④pvz3d 接入点：rain3d.js 拆两 VAO（near/mid）+ weather.rainDensity 驱动。