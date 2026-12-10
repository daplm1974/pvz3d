# Pack 10 — 纹理家族：老砖 + 风化木（textures.js，逐字节选）

来源：Hillpasstrail `src/textures.js`（AGPL-3.0）。
pvz3d 对应：texgen.js（sobel+ashlar 已在 pack/04）；本 pack 补砖/木两族 + 全家族索引。
通用契约：512px Canvas2D 画 albedo+hgt 双 canvas → `buildSobelNormalWithHeight(hgt, strength)`
→ `uploadTex(gl, canvas, srgb, mips)`；mulberry32 定种子保证确定性。

## createAgedBrickPBR（:777-839，逐字节选）
```js
function createAgedBrickPBR(gl) {
  const S = 512;
  const rng = mulberry32(5229);
  const albC = document.createElement('canvas'); albC.width = albC.height = S;
  const actx = albC.getContext('2d');
  const hgtC = document.createElement('canvas'); hgtC.width = hgtC.height = S;
  const hctx = hgtC.getContext('2d');
  // Aged weathered lime mortar
  actx.fillStyle = '#5b564d';
  actx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#242424';
  hctx.fillRect(0, 0, S, S);
  const rows = 16, cols = 8;
  const rowH = S / rows, colW = S / cols;
  const brickPalette = [[138,66,46], [122,56,40], [154,78,52], [108,52,38], [146,84,56], [96,48,38]];
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + off, by = r * rowH;
      const padX = 2.6, padY = 2.4;
      const w = colW - padX * 2, h = rowH - padY * 2;
      const bc = brickPalette[(rng() * brickPalette.length) | 0];
      const tone = 0.80 + rng() * 0.36;
      const cr = Math.min(205, Math.round(bc[0] * tone));
      const cg = Math.min(165, Math.round(bc[1] * tone));
      const cb = Math.min(140, Math.round(bc[2] * tone));
      actx.fillStyle = `rgb(${cr},${cg},${cb})`;
      actx.fillRect(bx + padX, by + padY, w, h);
      // Chipped brick edges & weathered soot
      const hv = 172 + ((rng() * 56) | 0);
      hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hctx.fillRect(bx + padX + 1.5, by + padY + 1.5, w - 3, h - 3);
      for (let k = 0; k < 8; k++) {
        const px = bx + padX + rng() * w, py = by + padY + rng() * h;
        actx.fillStyle = rng() < 0.45 ? 'rgba(32,20,16,0.28)' : 'rgba(195,180,158,0.18)';
        actx.fillRect(px, py, 2 + rng() * 6, 1.5 + rng() * 3.5);
        hctx.fillStyle = 'rgba(70,70,70,0.32)';
        hctx.fillRect(px, py, 2 + rng() * 5, 1.5 + rng() * 3.0);
      }
    }
  }
  // Aged damp grime & peeling plaster weathering patches
  for (let i = 0; i < 28; i++) {
    const x = rng() * S, y = rng() * S, rad = 12 + rng() * 34;
    const g = actx.createRadialGradient(x, y, 2, x, y, rad);
    if (rng() < 0.55) {
      g.addColorStop(0, 'rgba(28,26,22,0.34)');
      g.addColorStop(1, 'rgba(28,26,22,0)');
    } else {
      g.addColorStop(0, 'rgba(54,74,40,0.24)');
      g.addColorStop(1, 'rgba(54,74,40,0)');
    }
    actx.fillStyle = g;
    actx.beginPath(); actx.arc(x, y, rad, 0, Math.PI * 2); actx.fill();
  }
  return {
    albedo: uploadTex(gl, albC, true, false),
    normal: uploadTex(gl, buildSobelNormalWithHeight(hgtC, 4.2), false, false),
  };
}
```

## createWeatheredWoodPBR（:841-903，逐字节选）
```js
function createWeatheredWoodPBR(gl) {
  const S = 512;
  const rng = mulberry32(6331);
  const albC = document.createElement('canvas'); albC.width = albC.height = S;
  const actx = albC.getContext('2d');
  const hgtC = document.createElement('canvas'); hgtC.width = hgtC.height = S;
  const hctx = hgtC.getContext('2d');
  actx.fillStyle = '#3a291b';
  actx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, S, S);
  const planks = 8;
  const plankH = S / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    const baseR = 88 + ((rng() * 34) | 0);
    const baseG = 62 + ((rng() * 26) | 0);
    const baseB = 40 + ((rng() * 18) | 0);
    actx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    actx.fillRect(0, y0 + 2, S, plankH - 4);
    const pv = 158 + ((rng() * 44) | 0);
    hctx.fillStyle = `rgb(${pv},${pv},${pv})`;
    hctx.fillRect(0, y0 + 3, S, plankH - 6);
    // Longitudinal fibrous wood grain lines
    for (let f = 0; f < 34; f++) {
      const fy = y0 + 3 + rng() * (plankH - 6);
      const dark = rng() < 0.6;
      actx.strokeStyle = dark ? 'rgba(28,18,10,0.34)' : 'rgba(155,118,78,0.22)';
      actx.lineWidth = 1.0 + rng() * 2.2;
      actx.beginPath();
      actx.moveTo(0, fy);
      actx.bezierCurveTo(S * 0.33, fy + (rng() - 0.5) * 6, S * 0.66, fy + (rng() - 0.5) * 6, S, fy);
      actx.stroke();
      hctx.strokeStyle = dark ? 'rgba(72,72,72,0.38)' : 'rgba(215,215,215,0.24)';
      hctx.lineWidth = 1.2;
      hctx.beginPath();
      hctx.moveTo(0, fy);
      hctx.bezierCurveTo(S * 0.33, fy + (rng() - 0.5) * 5, S * 0.66, fy + (rng() - 0.5) * 5, S, fy);
      hctx.stroke();
    }
    // Plank seam groove + weathered iron nail heads
    actx.fillStyle = 'rgba(14,10,7,0.88)';
    actx.fillRect(0, y0, S, 3);
    hctx.fillStyle = 'rgb(20,20,20)';
    hctx.fillRect(0, y0, S, 3.5);
    // Wood knot
    if (rng() < 0.65) {
      const kx = 40 + rng() * (S - 80), ky = y0 + plankH * (0.3 + rng() * 0.4);
      actx.fillStyle = 'rgba(26,16,9,0.58)';
      actx.beginPath(); actx.ellipse(kx, ky, 9 + rng() * 9, 4 + rng() * 4, 0, 0, Math.PI * 2); actx.fill();
      hctx.fillStyle = 'rgba(55,55,55,0.55)';
      hctx.beginPath(); hctx.ellipse(kx, ky, 9, 4, 0, 0, Math.PI * 2); hctx.fill();
    }
  }
  return {
    albedo: uploadTex(gl, albC, true, false),
    normal: uploadTex(gl, buildSobelNormalWithHeight(hgtC, 4.4), false, false),
  };
}
```

## 纹理全家族索引（同文件，按行号取用）
| 函数 | 行号 | 用途 |
|---|---|---|
| createRoadAggregatePBR | :58 | 沥青骨料（路面 albedo+nrm） |
| createFoliageAtlas2x2 | :153 | 2x2 叶簇 atlas（针叶/阔叶通用） |
| createFarwoodsAtlas | :308 | 远景林 atlas |
| createGrassPBR | :369 | 草 PBR |
| createRockPBR | :420 | 岩石 PBR |
| createCarLiveryPBR | :482 | 车身涂装 |
| createSpraySprites | :566 | 水花 sprite |
| createStoneMasonryPBR | :667 | 石砌（pack/04 已收 sobel 部分） |
| createBirchBarkPBR | :906 | 白桦皮 |
| createSnowRockPBR | :948 | 雪岩 |
| createFlagstonePBR | :998 | 石板路 |
| createRedClayPBR | :1047 | 红粘土 |
| createBambooAtlas2x2 / HydrangeaAtlas2x2 | :1083/:1116 | 竹/绣球 atlas |

**移植要点**：①砖 = 错缝 (r%2)*colW*0.5 + 调色板随机 + tone 0.80-1.16 +
8 处磕碰斑（albedo 深/浅双色、hgt 同步凹）+ 28 处径向霉斑 ②木 = 8 板 +
34 条贝塞尔纤维（albedo/hgt 双描）+ 板缝 3px 深槽 + 65% 概率节子
③sobel strength：砖 4.2、木 4.4（砖缝深、木纹浅）。