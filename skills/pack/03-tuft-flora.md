# 03 草 tuft / 花簇 / 蕨 rosette（逐字）

源：Hillpasstrail-main/src/blades_flowers.js:54-156（几何）+ :302-350（实例 VS/FS）
pvz3d 已实证移植 = slice 36/37（花簇+蕨 instanced，wind=0 安全范式）。

## 花簇几何（:54-100）
```js
  function buildFlowerClusterGeo() {
    const pos=[], nrm=[], col=[], idx=[];
    let base = 0;
    const addLeafBlade = (ox, oz, ang, len, h) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const sx = -sa * 0.045, sz = ca * 0.045;
      const sb = base;
      pos.push(ox - sx, 0.0, oz - sz,  ox + sx, 0.0, oz + sz,  ox + ca*len, h, oz + sa*len);
      nrm.push(ca*0.3, 0.92, sa*0.3,   ca*0.3, 0.92, sa*0.3,   ca*0.4, 0.88, sa*0.4);
      col.push(0.04, 0.13, 0.04,       0.04, 0.13, 0.04,       0.08, 0.22, 0.07);
      idx.push(sb, sb+1, sb+2);
      base += 3;
    };
    const addNaturalBloom = (ox, oy, oz, r, tiltX, tiltZ, c) => {
      const segs = 5;
      const cIdx = base++;
      pos.push(ox, oy, oz);
      nrm.push(tiltX * 0.5, 0.88, tiltZ * 0.5);
      col.push(c[0]*0.78, c[1]*0.78, c[2]*0.78);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2 + ox * 4.0;
        const pr = r * (0.85 + 0.25 * Math.sin(i * 2.3));
        const px = Math.cos(a) * pr, pz = Math.sin(a) * pr;
        const py = r * 0.32 + px * tiltX + pz * tiltZ;
        pos.push(ox + px, oy + py, oz + pz);
        nrm.push(Math.cos(a) * 0.35 + tiltX * 0.4, 0.85, Math.sin(a) * 0.35 + tiltZ * 0.4);
        col.push(c[0], c[1], c[2]);
        base++;
      }
      for (let i = 0; i < segs; i++) idx.push(cIdx, cIdx + 1 + i, cIdx + 2 + i);
    };
    for (let li = 0; li < 9; li++) {
      const a = (li / 9) * Math.PI * 2 + 0.3;
      addLeafBlade(Math.cos(a) * 0.06, Math.sin(a) * 0.06, a, 0.32 + (li % 2) * 0.10, 0.18 + (li % 3) * 0.06);
    }
    // Rich alpine violet/lavender/magenta wildflower bush blooms
    addNaturalBloom( 0.00, 0.28,  0.00, 0.092,  0.35,  0.20, [0.58, 0.32, 0.86]);
    addNaturalBloom( 0.18, 0.22,  0.14, 0.082, -0.40,  0.30, [0.84, 0.38, 0.68]);
    addNaturalBloom(-0.20, 0.24,  0.12, 0.084,  0.30, -0.35, [0.88, 0.90, 0.86]);
    addNaturalBloom( 0.14, 0.19, -0.18, 0.085, -0.25, -0.40, [0.48, 0.30, 0.88]);
    addNaturalBloom(-0.16, 0.20, -0.16, 0.074,  0.42,  0.15, [0.88, 0.72, 0.24]);
    addNaturalBloom( 0.26, 0.18, -0.04, 0.076, -0.35,  0.25, [0.70, 0.36, 0.86]);
    addNaturalBloom(-0.25, 0.19,  0.03, 0.078,  0.22, -0.38, [0.86, 0.44, 0.72]);
    addNaturalBloom( 0.05, 0.23,  0.22, 0.072, -0.18,  0.42, [0.64, 0.42, 0.88]);
    addNaturalBloom(-0.08, 0.26, -0.08, 0.074,  0.28,  0.28, [0.52, 0.34, 0.84]);
    return { positions: pos, normals: nrm, colors: col, indices: idx };
  }
```

## 蕨 rosette 几何（:103-156）
```js
  function buildFernGeo() {
    const pos = [], nrm = [], col = [], idx = [];
    let base = 0;
    const fronds = 11;
    for (let f = 0; f < fronds; f++) {
      const ang = (f / fronds) * Math.PI * 2 + (f % 3) * 0.16;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const fx = ca, fz = sa, sx = -sa, sz = ca;
      const len = 0.68 + (f % 3) * 0.16;
      const maxH = 0.38 + (f % 2) * 0.12;
      // Central arching rachis stem + 6 pairs of serrated side pinnae leaflets!
      const pairs = 6;
      for (let p = 0; p < pairs; p++) {
        const t0 = 0.12 + (p / pairs) * 0.78;
        const t1 = Math.min(0.98, t0 + 0.14);
        const env = Math.sin(t0 * Math.PI) * 0.85 + 0.15;
        const leafW = (0.19 + (f % 2) * 0.04) * env;
        const y0 = Math.sin(t0 * Math.PI * 0.78) * maxH;
        const y1 = Math.sin(t1 * Math.PI * 0.78) * maxH;
        const yTip = Math.max(0.02, (y0 + y1) * 0.5 - leafW * 0.18);
        const d0 = t0 * len, d1 = t1 * len, dMid = (t0 + 0.09) * len;
        const cStem = [0.035 + t0 * 0.06, 0.125 + t0 * 0.14, 0.035 + t0 * 0.04];
        const cTip  = [0.075 + t0 * 0.11, 0.215 + t0 * 0.17, 0.050 + t0 * 0.05];
        for (const sgn of [-1, 1]) {
          const b = base;
          pos.push(
            fx * d0, y0, fz * d0,
            fx * d1, y1, fz * d1,
            fx * dMid + sx * sgn * leafW, yTip, fz * dMid + sz * sgn * leafW
          );
          const nx = fx * 0.22 + sx * sgn * 0.25, ny = 0.92, nz = fz * 0.22 + sz * sgn * 0.25;
          nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
          col.push(cStem[0], cStem[1], cStem[2], cStem[0], cStem[1], cStem[2], cTip[0], cTip[1], cTip[2]);
          idx.push(b, b + 1, b + 2);
          base += 3;
        }
      }
      // Graceful pointed frond tip
      const bTip = base;
      const dA = len * 0.86, yA = Math.sin(0.86 * Math.PI * 0.78) * maxH;
      const yE = Math.sin(1.00 * Math.PI * 0.78) * maxH * 0.85;
      pos.push(
        fx * dA - sx * 0.045, yA, fz * dA - sz * 0.045,
        fx * dA + sx * 0.045, yA, fz * dA + sz * 0.045,
        fx * len, yE, fz * len
      );
      nrm.push(fx * 0.35, 0.90, fz * 0.35, fx * 0.35, 0.90, fz * 0.35, fx * 0.45, 0.85, fz * 0.45);
      col.push(0.11, 0.26, 0.07, 0.11, 0.26, 0.07, 0.16, 0.34, 0.10);
      idx.push(bTip, bTip + 1, bTip + 2);
      base += 3;
    }
    return { positions: pos, normals: nrm, colors: col, indices: idx };
  }
```

## 实例 VS（:302-332）：clip 远裁 + 215m 地毯稀疏化 + easePop + 风
```glsl
        void main() {
          vec4 clipC = uViewProj * vec4(aInstA.xyz, 1.0);
          if (clipC.w < -4.0 || abs(clipC.x) > clipC.w * 1.25 + 4.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float dist = length(aInstA.xyz - uCamPos);
          // Zero-Loss Far Vegetation Extension: continuous grass carpet out to 215m with stochastic far thinning + width compensation!
          float farKeep = smoothstep(215.0, 145.0, dist);
          float thinProb = mix(1.0, 0.42, smoothstep(98.0, 215.0, dist));
          float thinKeep = (dist < 98.0) ? 1.0 : step(fract(aInstB.x * 7.13 + aInstB.w * 3.17), thinProb);
          if (farKeep * thinKeep < 0.02) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float cy = cos(aInstB.x), sy = sin(aInstB.x);
          float t = aCol.x;
          float farWidthComp = 1.0 + smoothstep(65.0, 195.0, dist) * 0.85;
          float easePop = 1.0 - pow(1.0 - farKeep, 3.0);
          vec3 p = vec3(aPos.x * aInstB.y * farWidthComp, aPos.y * aInstA.w * easePop, aPos.z * aInstB.y * farWidthComp);
          float wind = sin(uTime * 2.4 + aInstA.x * 0.24 + aInstA.z * 0.21) * 0.11 * t * t;
          p.x += wind;

          vec3 rp = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
          vec3 rn = normalize(vec3(aNrm.x * cy + aNrm.z * sy, aNrm.y, -aNrm.x * sy + aNrm.z * cy));
          vec3 wp = aInstA.xyz + rp - vec3(0.0, 0.18 * (1.0 - easePop), 0.0);

          vWorldPos = wp; vNrm = rn; vH = t; vSpecies = aInstB.z; vTint = aInstB.w;
          gl_Position = uViewProj * vec4(wp, 1.0);
        }
```

## FS 调色板头（:343-350，续 :351-370 多物种四色）
```glsl
          vec3 N = normalize(vNrm);
          vec3 V = normalize(uCamPos - vWorldPos);
          // Multi-species rich alpine turf palette: deep pine-moss grass, lush emerald clover, olive wild-grass, & subtle warm sedge!
          float bId = floor(vTint);
          float tVar = fract(vTint);
          vec3 rootCol = vec3(0.022, 0.072, 0.036);
          vec3 midCol  = vSpecies < 0.32 ? vec3(0.058, 0.175, 0.068)
```

## 宿主适配注记
- 实例 buffer 布局：dataA=xyz+heightScale(w)，dataB=yaw,width,species,tint；
  宿主 attr loc 对表（坑 #20：源 loc1=normal/loc2=uv/loc3=color 与 pvz3d
  loc1=color/loc2=normal/loc3=sway 差位，需重指）。
- 宿主若逐帧 wind=1 实例不可见（坑 #21 类 artifact）：新消费者走 wind=0 路径
  （pvz3d 实证），wind 分支留 dormant。
- FS 调色板续段 :351-370 按宿主物种表裁物种数，别裁 root/mid/tip 三段渐变。

## 验收门
- 实例数 == 放置数（dump dataA 核对）；特写见蕨锯齿羽片与花头五段环