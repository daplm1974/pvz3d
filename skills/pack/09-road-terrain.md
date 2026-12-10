# Pack 09 — 道路模板表 + 隧道湿沥青 FS（track_ground.js）

来源：Hillpasstrail `src/track_ground.js`（AGPL-3.0）。
pvz3d 对应：path.js 样条路（森林小路）；本 pack 是 HPT 赛道模板表 + 路面 FS 技法。
桥段 kit 已在 pack/02；本 pack 补"路本身"。

## 路段模板表（:40-63 逐字节选，7 biome × 33 模板的头部）
```js
// Theme 0: Switchback Pass (Steep climbs, descents, banked hairpins, crests)
gentle_curve:      { name: 'ALPINE PASS',          curv: 0.0056, elev:  0.115, elevProfile: 'climb_steep',  bank: 0.07, wet: 0.48, sharp: false, hillMode: -1, surfMode: 0, sign: -1, biome: 0, themeId: 0 },
hairpin:           { name: 'SWITCHBACK CLIMB',     curv: 0.0114, elev:  0.135, elevProfile: 'climb_steep',  bank: 0.12, wet: 0.50, sharp: true,  hillMode: -1, surfMode: 0, sign: -1, biome: 0, themeId: 0 },
switchback_descent:{ name: 'SWITCHBACK PLUNGE',    curv: 0.0108, elev: -0.132, elevProfile: 'descent_fast', bank: 0.11, wet: 0.52, sharp: true,  hillMode:  1, surfMode: 0, sign:  1, biome: 0, themeId: 0 },
hill_undulation:   { name: 'RIDGE CREST JUMP',     curv: 0.0048, elev:  0.148, elevProfile: 'crest_jump',   bank: 0.06, wet: 0.48, sharp: false, hillMode:  1, surfMode: 0, sign:  1, biome: 0, themeId: 0 },
village_pass:      { name: 'PINE HAMLET',          curv: 0.0044, elev:  0.078, elevProfile: 'roller_waves', bank: 0.04, wet: 0.46, sharp: false, hillMode: -1, surfMode: 0, sign:  1, biome: 1, themeId: 0 },
alpine_hamlet:     { name: 'TIMBER VILLAGE',       curv: 0.0046, elev: -0.082, elevProfile: 'descent_fast', bank: 0.05, wet: 0.46, sharp: false, hillMode: -1, surfMode: 0, sign:  1, biome: 1, themeId: 0 },
flower_valley:     { name: 'WILDFLOWER GLEN',      curv: 0.0048, elev:  0.086, elevProfile: 'roller_waves', bank: 0.05, wet: 0.44, sharp: false, hillMode: -1, surfMode: 0, sign: -1, biome: 2, themeId: 0 },
canyon_right:      { name: 'BASALT GORGE',         curv: 0.0076, elev:  0.120, elevProfile: 'climb_steep',  bank: 0.08, wet: 0.50, sharp: false, hillMode:  1, surfMode: 0, sign:  1, biome: 0, themeId: 0 },
straight:          { name: 'VALLEY ROLLERS',       curv: 0.0014, elev:  0.110, elevProfile: 'roller_waves', bank: 0.01, wet: 0.46, sharp: false, hillMode: -1, surfMode: 0, sign:  1, biome: 2, themeId: 0 },
// Theme 1: High-Altitude Mountain Peak / Ridge (Snow-dusted granite, talus scree, windbreaks, weather station)
peak_climb:        { name: 'ALPINE PEAK ASCENT',   curv: 0.0072, elev:  0.152, elevProfile: 'climb_steep',  bank: 0.09, wet: 0.56, sharp: false, hillMode: -1, surfMode: 0, sign: -1, biome: 0, themeId: 1 },
summit_crest:      { name: 'SUMMIT PASS CREST',    curv: 0.0058, elev:  0.158, elevProfile: 'crest_jump',   bank: 0.08, wet: 0.58, sharp: false, hillMode:  1, surfMode: 0, sign:  1, biome: 0, themeId: 1 },
scree_descent:     { name: 'GLACIER SCREE DROP',   curv: 0.0082, elev: -0.146, elevProfile: 'descent_fast', bank: 0.10, wet: 0.60, sharp: true,  hillMode: -1, surfMode: 0, sign: -1, biome: 0, themeId: 1 },
// Theme 2: Lakeside Island Loop (Animated 3D reflective lake, seawall boardwalk, mid-lake island & lighthouse, reeds)
lake_overlook:     { name: 'LAKESIDE LOOP',        curv: 0.0056, elev:  0.016, elevProfile: 'flat_water',   bank: 0.04, wet: 0.52, sharp: false, hillMode: -1, surfMode: 0, sign:  1, biome: 1, themeId: 2 },
lakeside_bay:      { name: 'ALPINE LAKESIDE BAY',  curv: 0.0068, elev:  0.014, elevProfile: 'flat_water',   bank: 0.05, wet: 0.56, sharp: false, hillMode: -1, surfMode: 0, sign: -1, biome: 1, themeId: 2 },
water_crossing:    { name: 'LAKESIDE RIVER FORD',  curv: 0.0042, elev: -0.014, elevProfile: 'flat_water',   bank: 0.03, wet: 0.88, sharp: false, hillMode: -1, surfMode: 0, sign: -1, biome: 2, themeId: 2 },
// Theme 3: Cliffside Cloud Edge (Sheer rock wall, deep abyss cloud-sea, cantilevered steel-cable guardrail)
misty_cliffside:   { name: 'CLIFFSIDE CLOUD EDGE', curv: 0.0072, elev:  0.118, elevProfile: 'roller_waves', bank: 0.09, wet: 0.54, sharp: false, hillMode: -1, surfMode: 0, sign: -1, biome: 0, themeId: 3 },
```
契约字段：`curv` 曲率 / `elev` 坡度 / `elevProfile` 高程曲线名 / `bank` 倾角 /
`wet` 湿滑基础值 / `sharp` 急弯旗标 / `hillMode` 坡向 / `surfMode` 路面材质 /
`sign` 方向 / `biome`+`themeId` 场景族。特殊段 roster（:90-99）：
rock_tunnel / timber_bridge / viaduct_gorge / cedar_tunnel 等按 theme 挂载。

## 隧道湿沥青 FS（:359-400，逐字节选）
```glsl
// === TUNNEL WET ASPHALT & CURB (vSurfMode == 2) ===
if (vSurfMode > 1.5 && vAttr.x <= 1.25) {
  if (vAttr.x <= 1.02) {
    vec2 uvA = vec2(vUv.x * 11.2, vAttr.z) / 1.6;
    // 2-Step Height Parallax Occlusion Mapping (POM) for wet tunnel asphalt & side drainage channels
    float tPomFade = smoothstep(38.0, 6.0, viewDist);
    vec2 tViewXZ = V.xz / (abs(V.y) + 0.52);
    if (tPomFade > 0.01) {
      float th0 = texture(uRoadNrm, uvA * 0.36).a;
      uvA -= tViewXZ * (0.5 - th0) * 0.042 * tPomFade;
      float th1 = texture(uRoadNrm, uvA * 0.36).a;
      uvA -= tViewXZ * (0.5 - th1) * 0.022 * tPomFade;
    }
    vec3 roadTex = texture(uRoadAlb, uvA * 0.36).rgb;
    vec3 nTex = texture(uRoadNrm, uvA * 0.36).xyz * 2.0 - 1.0;
    float microGrain = pvNoise2(vWorldPos.xz * 14.0) * 0.55 + pvNoise2(vWorldPos.xz * 32.0) * 0.45;
    vec3 asp = mix(vec3(0.032, 0.036, 0.042), vec3(0.090, 0.096, 0.106), roadTex.r * 0.65 + microGrain * 0.35);
    float tTrack = exp(-pow((vUv.x - 0.32) / 0.09, 2.0)) + exp(-pow((vUv.x - 0.68) / 0.09, 2.0));
    asp *= mix(1.0, 0.68, clamp(tTrack, 0.0, 1.0));
    // === CONTINUOUS LONGITUDINAL TUNNEL DRAINAGE CHANNELS (长排水渠) ON BOTH ROAD EDGES ===
    float sideEdgeDist = min(vUv.x, 1.0 - vUv.x);
    float gutterLipL = smoothstep(0.012, 0.003, abs(sideEdgeDist - 0.088));
    float gutterLipR = smoothstep(0.010, 0.003, abs(sideEdgeDist - 0.016));
    float gutterRecess = smoothstep(0.082, 0.064, sideEdgeDist) * smoothstep(0.016, 0.028, sideEdgeDist);
    float grateSlotZ = smoothstep(0.28, 0.62, sin(vAttr.z * 38.0));
    float grateBarZ  = smoothstep(0.92, 0.98, abs(sin(vAttr.z * 3.14159)));
    float grateMask  = gutterRecess * max(grateSlotZ * 0.72, grateBarZ);
    float gutterWater = gutterRecess * (1.0 - grateMask * 0.68);
    // Organic 16m mud-to-asphalt tire-track feathering at tunnel portals (ZERO razor-sharp seam!)
    float tLocalS = clamp(vAttr.z - uSegSStart, 0.0, 120.0);
    float tPortalDist = min(tLocalS, 120.0 - tLocalS);
    float tInteriorFade = smoothstep(0.5, 13.5, tPortalDist);
    float tMudNoise = pvFbm2(vec2(vUv.x * 7.5, vAttr.z * 0.24));
    float tMudDrag = 1.0 - smoothstep(1.5, 17.5, tPortalDist + (tMudNoise - 0.5) * 7.5 - clamp(tTrack, 0.0, 1.0) * 3.8);
    float cLine1 = smoothstep(0.011, 0.004, abs(vUv.x - 0.486));
    float cLine2 = smoothstep(0.011, 0.004, abs(vUv.x - 0.514));
    float lineWear = smoothstep(0.28, 0.72, pvNoise2(vec2(vUv.x * 18.0, vAttr.z * 0.6)));
    float edgeLine = smoothstep(0.016, 0.006, abs(vUv.x - 0.112)) + smoothstep(0.016, 0.006, abs(vUv.x - 0.888));
    float lineMask = 1.0 - tMudDrag * 0.92;
    asp = mix(asp, vec3(0.72, 0.52, 0.12), clamp(cLine1 + cLine2, 0.0, 1.0) * (0.45 + 0.55 * lineWear) * lineMask);
    asp = mix(asp, vec3(0.58, 0.61, 0.64), clamp(edgeLine, 0.0, 1.0) * 0.55 * lineMask);
    // Dark recessed concrete trough + cast-iron grate bars + bright wet concrete curb lips
```
（源文件 :400+ 继续混凝土槽/铸铁栅 bar 实现，本 pack 未收。）

**移植要点**：①模板表 = 数据驱动路段（pvz3d path.js 样条可借 `bank/wet/sharp`
字段做弯道倾角与湿滑）②POM 两步视差（0.042+0.022 偏移，距离淡出）③车辙
= 双高斯 exp(-((x-0.32)/0.09)²) 压暗 0.68 ④隧道口泥→沥青 16m 羽化零硬缝
⑤排水渠 = 边距 smoothstep 唇 + sin 栅格槽。