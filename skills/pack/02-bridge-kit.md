# 02 桥结构 kit 全段（逐字）

源：Hillpasstrail-main/src/track_ground.js:2517-2666
原语契约：addQuad(p0,p1,p2,p3,color,matId) 四角面；addBeam(a,b,radius,color,matId)
圆柱梁；addCylinder(a,b,radius,sides,color,matId) sides 边柱。matId 0=钢 1=石
2=木 4=灯 6=砖（宿主贴图族映射）。pvz3d 已实证移植 = slice 39（house 重绘）。

```js
        const isArchBridge = seg.bridgeStyle === 'arch';
        const steelMain  = isArchBridge ? [0.18, 0.21, 0.23] : [0.15, 0.19, 0.21];
        const steelFlange= [0.10, 0.12, 0.14];
        const steelGusset= [0.22, 0.25, 0.27];
        const timberCurb = [0.20, 0.14, 0.09];
        const stoneAbut  = [0.22, 0.23, 0.24];
        const stoneCap   = [0.27, 0.28, 0.29];
        const amberLamp  = [3.2, 2.05, 0.65];
        const W = ROAD_HALF_W + 0.92;

        // Massive Dressed Stone-Masonry Bridge Abutments with Aged Brick Spandrel Inlays, Overhanging Coping Capstones & Warm Lanterns
        const brickAbut = [0.56, 0.28, 0.19];
        for (const endIdx of [0, N - 2]) {
          const p0 = pts[endIdx], p1 = pts[endIdx + 1];
          const endSign = endIdx === 0 ? -1 : 1;
          const ptA = (p, lat, h, fz) => [p.pos[0] + p.right[0]*lat + p.fwd[0]*fz, p.pos[1] + h, p.pos[2] + p.right[2]*lat + p.fwd[2]*fz];
          for (const side of [-1, 1]) {
            // Sculpted battered (sloped-face) dressed-stone masonry abutment + flared angled wing-wall receding into hillside
            const latIn = side * (W + 0.08);
            const latMid = side * (W + 1.95);
            const latWing = side * (W + 5.4);
            const f0 = endSign * 1.4, f1 = -endSign * 2.6, fWing = endSign * 6.2;
            // Sloped battered inner pier face (wider at base -14m, tapered cleanly to road deck +1.55m)
            addQuad(ptA(p0, latIn - side * 0.12, -14.0, f0), ptA(p0, latIn - side * 0.12, -14.0, f1), ptA(p0, latIn, 1.55, f1), ptA(p0, latIn, 1.55, f0), stoneAbut, 1);
            // Front battered face with recessed aged-brick spandrel panel
            addQuad(ptA(p0, latIn, -14.0, f0), ptA(p0, latMid + side * 0.85, -14.0, f0), ptA(p0, latMid, 1.55, f0), ptA(p0, latIn, 1.55, f0), stoneAbut, 1);
            addQuad(ptA(p0, latIn + side * 0.35, -9.5, f0 + endSign * 0.06), ptA(p0, latMid - side * 0.20, -9.5, f0 + endSign * 0.06), ptA(p0, latMid - side * 0.20, 1.25, f0 + endSign * 0.06), ptA(p0, latIn + side * 0.35, 1.25, f0 + endSign * 0.06), brickAbut, 6);
            // Flared angled stone wing-wall tapering smoothly down into hillside embankment (-0.45m outer bury -> ZERO sticking-up rectangular block!)
            addQuad(ptA(p0, latMid + side * 0.85, -14.0, f0), ptA(p0, latWing, -14.0, fWing), ptA(p0, latWing, -0.45, fWing), ptA(p0, latMid, 1.45, f0), stoneAbut, 1);
            addQuad(ptA(p0, latMid, 1.45, f0), ptA(p0, latWing, -0.45, fWing), ptA(p0, latWing, -0.45, fWing - endSign * 1.2), ptA(p0, latMid, 1.45, f1), stoneCap, 1);
            // Beveled projecting stone coping slab crowning abutment pier
            addQuad(ptA(p0, latIn - side * 0.16, 1.62, f0 + endSign * 0.22), ptA(p0, latMid + side * 0.18, 1.62, f0 + endSign * 0.22), ptA(p0, latMid + side * 0.18, 1.62, f1), ptA(p0, latIn - side * 0.16, 1.62, f1), stoneCap, 1);
            addBeam(ptA(p0, latIn, 1.58, f0), ptA(p0, latIn, 1.58, f1), 0.26, stoneCap, 1);
            // Octagonal stone bollard + hexagonal wrought-iron warm amber lantern
            addCylinder(ptA(p0, latIn + side * 0.45, 1.62, f0 * 0.25), ptA(p0, latIn + side * 0.45, 2.08, f0 * 0.25), 0.34, 8, stoneCap, 1);
            addCylinder(ptA(p0, latIn + side * 0.45, 2.08, f0 * 0.25), ptA(p0, latIn + side * 0.45, 2.34, f0 * 0.25), 0.16, 6, steelFlange, 0);
            addCylinder(ptA(p0, latIn + side * 0.45, 2.34, f0 * 0.25), ptA(p0, latIn + side * 0.45, 2.66, f0 * 0.25), 0.20, 6, amberLamp, 4);
            addCylinder(ptA(p0, latIn + side * 0.45, 2.66, f0 * 0.25), ptA(p0, latIn + side * 0.45, 2.86, f0 * 0.25), 0.28, 6, steelFlange, 0);
          }
        }
        // Curved Under-Deck Stone-and-Brick Viaduct Arch Ribs springing between piers
        for (let i = 4; i < N - 8; i += 8) {
          const spanEnd = Math.min(N - 2, i + 8);
          for (const side of [-1, 1]) {
            const pLat = side * (W * 0.82);
            for (let k = i; k < spanEnd; k++) {
              const u0 = (k - i) / (spanEnd - i), u1 = (k + 1 - i) / (spanEnd - i);
              const y0 = -6.8 + Math.sin(u0 * Math.PI) * 5.8;
              const y1 = -6.8 + Math.sin(u1 * Math.PI) * 5.8;
              addBeam(ptAt(pts[k], pLat, y0), ptAt(pts[k + 1], pLat, y1), 0.56, stoneCap, 1);
              addBeam(ptAt(pts[k], pLat, y0 - 0.52), ptAt(pts[k + 1], pLat, y1 - 0.52), 0.42, brickAbut, 6);
            }
          }
        }

        // 3D Raised Bolted Steel Tread-Plate Wheel Tracks + Timber Wheel-Guard Curbs across bridge deck
        for (let i = 0; i < N - 1; i++) {
          const p0 = pts[i], p1 = pts[i + 1];
          for (const side of [-1, 1]) {
            const tLat = side * 1.72;
            // Raised dark riveted steel runner plates sitting cleanly at y = +0.045m above timber sleepers
            addQuad(
              ptAt(p0, tLat - 0.42, 0.045), ptAt(p0, tLat + 0.42, 0.045),
              ptAt(p1, tLat + 0.42, 0.045), ptAt(p1, tLat - 0.42, 0.045),
              steelFlange, 0
            );
            // Beveled inner & outer steel edge lips for crisp 3D parallax & specular catchlights
            addBeam(ptAt(p0, tLat - 0.42, 0.032), ptAt(p1, tLat - 0.42, 0.032), 0.032, steelMain, 0);
            addBeam(ptAt(p0, tLat + 0.42, 0.032), ptAt(p1, tLat + 0.42, 0.032), 0.032, steelMain, 0);
            // Heavy bolted outer timber wheel-guard curb beam along both edges of the deck
            addBeam(ptAt(p0, side * (ROAD_HALF_W - 0.14), 0.14), ptAt(p1, side * (ROAD_HALF_W - 0.14), 0.14), 0.16, timberCurb, 2);
          }
          // Transverse riveted steel deck expansion joint strips every 4 bays
          if (i % 4 === 0) {
            addBeam(ptAt(p0, -ROAD_HALF_W + 0.2, 0.038), ptAt(p0, ROAD_HALF_W - 0.2, 0.038), 0.06, steelGusset, 0);
          }
        }

        if (isArchBridge) {
          // MONUMENTAL RIVETED PARABOLIC STEEL ARCH BRIDGE
          const archPeakH = 12.2;
          const archHAt = (u) => {
            const s = Math.sin(u * Math.PI);
            return 0.45 + archPeakH * Math.pow(Math.max(0, s), 0.86);
          };
          for (let i = 0; i < N - 1; i++) {
            const p0 = pts[i], p1 = pts[i + 1];
            const u0 = i / (N - 1), u1 = (i + 1) / (N - 1);
            const h0 = archHAt(u0), h1 = archHAt(u1);
            const chordSep = 1.15;
            for (const side of [-1, 1]) {
              const lat = side * W;
              // Low steel side railing + timber curb + bottom I-beam stringer
              addBeam(ptAt(p0, lat - side * 0.26, 0.22), ptAt(p1, lat - side * 0.26, 0.22), 0.16, timberCurb, 2);
              addBeam(ptAt(p0, lat - side * 0.08, 1.12), ptAt(p1, lat - side * 0.08, 1.12), 0.11, steelGusset, 0);
              addBeam(ptAt(p0, lat - side * 0.08, 0.62), ptAt(p1, lat - side * 0.08, 0.62), 0.09, steelFlange, 0);
              addBeam(ptAt(p0, lat, -0.48), ptAt(p1, lat, -0.48), 0.46, steelFlange, 0);
              // Twin-chord laced parabolic steel arch rib (lower chord + upper chord + diagonal web lacing!)
              addBeam(ptAt(p0, lat, h0),             ptAt(p1, lat, h1),             0.42, steelMain, 0);
              addBeam(ptAt(p0, lat, h0 + chordSep),  ptAt(p1, lat, h1 + chordSep),  0.34, steelGusset, 0);
              addBeam(ptAt(p0, lat, h0 - 0.26),      ptAt(p1, lat, h1 - 0.26),      0.22, steelFlange, 0);
              // Diagonal web lacing struts between lower & upper arch chords (signature riveted arch silhouette!)
              addBeam(ptAt(p0, lat, h0), ptAt(p0, lat, h0 + chordSep), 0.14, steelFlange, 0);
              if (i % 2 === 0) {
                addBeam(ptAt(p0, lat, h0), ptAt(p1, lat, h1 + chordSep), 0.11, steelGusset, 0);
              } else {
                addBeam(ptAt(p0, lat, h0 + chordSep), ptAt(p1, lat, h1), 0.11, steelGusset, 0);
              }
              // Vertical steel hanger suspension rods + collar gusset brackets every bay
              if (i >= 2 && i <= N - 3) {
                addBeam(ptAt(p0, lat, 0.10), ptAt(p0, lat, h0 - 0.15), 0.095, steelGusset, 0);
                addBeam(ptAt(p0, lat, 1.05), ptAt(p0, lat, 1.62), 0.18, steelFlange, 0);
                addBeam(ptAt(p0, lat, h0 - 0.68), ptAt(p0, lat, h0 - 0.12), 0.20, steelFlange, 0);
              }
            }
            // Under-deck floor beam
            addBeam(ptAt(p0, -W, -0.55), ptAt(p0, W, -0.55), 0.24, steelFlange, 0);
            // Overhead transverse portal struts + diagonal X-bracing between twin arches where arch clears > 5.4m
            if (h0 > 5.4 && h1 > 5.4) {
              addBeam(ptAt(p0, -W, h0), ptAt(p0, W, h0), 0.24, steelMain, 0);
              addBeam(ptAt(p0, -W, h0 + chordSep), ptAt(p0, W, h0 + chordSep), 0.18, steelGusset, 0);
              // Corner portal knee-braces
              addBeam(ptAt(p0, -W, h0 - 1.1), ptAt(p0, -W + 1.4, h0), 0.11, steelFlange, 0);
              addBeam(ptAt(p0,  W, h0 - 1.1), ptAt(p0,  W - 1.4, h0), 0.11, steelFlange, 0);
              if (i < N - 2) {
                addBeam(ptAt(p0, -W, h0 + chordSep * 0.5), ptAt(p1,  W, h1 + chordSep * 0.5), 0.10, steelFlange, 0);
                addBeam(ptAt(p0,  W, h0 + chordSep * 0.5), ptAt(p1, -W, h1 + chordSep * 0.5), 0.10, steelFlange, 0);
              }
            }
            if (i % 10 === 5) {
              addBeam(ptAt(p0, -W*0.80, -22.0), ptAt(p0, -W*0.80, -0.5), 0.96, stoneAbut, 1);
              addBeam(ptAt(p0,  W*0.80, -22.0), ptAt(p0,  W*0.80, -0.5), 0.96, stoneAbut, 1);
              addBeam(ptAt(p0, -W*0.80, -4.5),  ptAt(p0,  W*0.80, -4.5), 0.58, stoneAbut, 1);
            }
          }
        } else {
          // RIVETED STEEL BOX-TRUSS BRIDGE
          for (let i = 0; i < N - 1; i++) {
            const p0 = pts[i], p1 = pts[i + 1];
            for (const side of [-1, 1]) {
              const lat = side * W;
              addBeam(ptAt(p0, lat - side * 0.26, 0.22), ptAt(p1, lat - side * 0.26, 0.22), 0.16, timberCurb, 2);
              addBeam(ptAt(p0, lat - side * 0.08, 1.02), ptAt(p1, lat - side * 0.08, 1.02), 0.11, steelGusset, 0);
              addBeam(ptAt(p0, lat - side * 0.08, 0.58), ptAt(p1, lat - side * 0.08, 0.58), 0.085, steelFlange, 0);
              addBeam(ptAt(p0, lat, -0.45), ptAt(p1, lat, -0.45), 0.42, steelFlange, 0);
              addBeam(ptAt(p0, lat, 5.10),  ptAt(p1, lat, 5.10),  0.26, steelMain, 0);
              addBeam(ptAt(p0, lat, 5.32),  ptAt(p1, lat, 5.32),  0.15, steelFlange, 0);
              addBeam(ptAt(p0, lat, -0.55), ptAt(p0, lat, 5.20),  0.19, steelMain, 0);
              if (i % 2 === 0) {
                addBeam(ptAt(p0, lat, 0.05), ptAt(p1, lat, 5.10), 0.14, steelMain, 0);
```

（box-truss 余段同构：i%2===1 反向对角 + X 撑闭环，源 :2667-2680 续读即可。）

## 宿主适配注记
- pvz3d 实证：ptA/ptAt 帧向量在静态场景退化为 world 轴 → 用 trs/rotY/rotZ 组合
  替代；朝向坑见 ../hpt-port-workflow（quad 水平 XZ、rotY yaw 公式）。
- matId→宿主贴图族：无 ashlar/brick 族时 flat color 降级并登记（slice 39 先例）。
- amberLamp [3.2,2.05,0.65] 在宿主有 tone map/boost 时先算裁剪，别照抄发白。

## 验收门
- 桥台 battered 斜面 + wing wall 埋地不露方块；拱 rib 双弦+斜缀；lantern 四段栈
- 特写机位见 coping 出挑与伸缩缝条