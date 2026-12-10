# 04 sobel 法线生成器 + 花岗岩 ashlar PBR（逐字）

源：Hillpasstrail-main/src/textures.js:31-55（sobel）+ :666-775（ashlar）
pvz3d 已实证移植 = slice 28-30（sobel 两版并存；ashlar 未抄，flat color 降级登记）。

## sobel 法线（任意尺寸 + alpha 透传，wrap-aware）
```js
  function buildSobelNormalWithHeight(heightCanvas, strength) {
    const w = heightCanvas.width, h = heightCanvas.height;
    const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    const outC = document.createElement('canvas'); outC.width = w; outC.height = h;
    const octx = outC.getContext('2d');
    const dst = octx.createImageData(w, h);
    const d = dst.data;
    const S = (x, y) => src[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl=S(x-1,y-1), t=S(x,y-1), tr=S(x+1,y-1), l=S(x-1,y), r=S(x+1,y), bl=S(x-1,y+1), b=S(x,y+1), br=S(x+1,y+1);
        const dx = (tr + 2*r + br - (tl + 2*l + bl)) * strength;
        const dy = (bl + 2*b + br - (tl + 2*t + tr)) * strength;
        let nx = -dx, ny = -dy, nz = 1.0;
        const inv = 1.0 / Math.hypot(nx, ny, nz);
        const i = (y * w + x) * 4;
        d[i]   = Math.round((nx * inv * 0.5 + 0.5) * 255);
        d[i+1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        d[i+2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        d[i+3] = src[i];
      }
    }
    octx.putImageData(dst, 0, 0);
    return outC;
  }
```

## 1024px 不规则花岗岩 ashlar（albedo + height → sobel 4.4）
```js
  function createStoneMasonryPBR(gl) {
    const S = 1024;
    const rng = mulberry32(4117);
    const albC = document.createElement('canvas'); albC.width = albC.height = S;
    const actx = albC.getContext('2d');
    const hgtC = document.createElement('canvas'); hgtC.width = hgtC.height = S;
    const hctx = hgtC.getContext('2d');

    // Deep damp weathered mortar bed
    actx.fillStyle = '#242624';
    actx.fillRect(0, 0, S, S);
    hctx.fillStyle = '#1a1a1a';
    hctx.fillRect(0, 0, S, S);

    // Variable course heights (monumental alpine granite ashlar — organic, NEVER tiny shiny checkerboard tiles!)
    const courseHs = [136, 118, 148, 112, 134, 122, 138, 116];
    let curY = 0;
    for (let r = 0; r < courseHs.length; r++) {
      const rowH = courseHs[r];
      // Irregular block widths summing cleanly to S for seamless horizontal tiling
      const numBlocks = 3 + ((r * 3 + 1) % 2);
      const weights = [];
      let wSum = 0;
      for (let c = 0; c < numBlocks; c++) { const w = 0.72 + rng() * 0.65; weights.push(w); wSum += w; }
      let curX = (r % 2 === 1) ? -Math.round(S * (0.18 + rng() * 0.14)) : 0;
      const drawBlock = (bx, by, bw, bh) => {
        const padX = 5 + rng() * 3.5;
        const padY = 4.5 + rng() * 3.0;
        const x0 = bx + padX, y0 = by + padY, w = Math.max(24, bw - padX * 2), h = Math.max(24, bh - padY * 2);
        // Natural alpine granite & warm grey-ochre stone variation
        const base = 78 + ((rng() * 44) | 0);
        const warm = (rng() - 0.42) * 20;
        const mossTint = rng() < 0.28 ? 10 : 0;
        const cr = Math.max(46, Math.min(168, Math.round(base + warm - mossTint * 0.4)));
        const cg = Math.max(48, Math.min(170, Math.round(base + warm * 0.55 + mossTint * 0.5)));
        const cb = Math.max(46, Math.min(166, Math.round(base - warm * 0.45 - mossTint * 0.2)));

        // Organic slightly chipped polygon outline for each stone block
        const pts = [];
        const stepsX = 6, stepsY = 4;
        for (let i = 0; i <= stepsX; i++) pts.push([x0 + (w * i) / stepsX, y0 + (rng() - 0.5) * 4.0]);
        for (let i = 1; i <= stepsY; i++) pts.push([x0 + w + (rng() - 0.5) * 4.0, y0 + (h * i) / stepsY]);
        for (let i = stepsX - 1; i >= 0; i--) pts.push([x0 + (w * i) / stepsX, y0 + h + (rng() - 0.5) * 4.0]);
        for (let i = stepsY - 1; i >= 1; i--) pts.push([x0 + (rng() - 0.5) * 4.0, y0 + (h * i) / stepsY]);

        const trace = (ctx) => {
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
          ctx.closePath();
        };

        const g = actx.createLinearGradient(x0, y0, x0 + w * 0.25, y0 + h);
        g.addColorStop(0, `rgb(${Math.min(188, cr + 14)},${Math.min(188, cg + 14)},${Math.min(186, cb + 12)})`);
        g.addColorStop(0.55, `rgb(${cr},${cg},${cb})`);
        g.addColorStop(1, `rgb(${Math.max(30, cr - 18)},${Math.max(32, cg - 18)},${Math.max(30, cb - 16)})`);
        trace(actx); actx.fillStyle = g; actx.fill();

        const hv = 152 + ((rng() * 68) | 0);
        trace(hctx); hctx.fillStyle = `rgb(${hv},${hv},${hv})`; hctx.fill();
        hctx.strokeStyle = `rgb(${hv - 62},${hv - 62},${hv - 62})`;
        hctx.lineWidth = 6;
        hctx.stroke();

        // Chiseled granite fracture veins, mineral speckles & lichen inside block
        actx.save(); trace(actx); actx.clip();
        hctx.save(); trace(hctx); hctx.clip();
        for (let k = 0; k < 44; k++) {
          const px = x0 + rng() * w, py = y0 + rng() * h, pr = 2.0 + rng() * 11.0;
          const dark = rng() < 0.45;
          actx.fillStyle = dark ? 'rgba(28,31,30,0.22)' : 'rgba(176,178,172,0.14)';
          actx.beginPath(); actx.ellipse(px, py, pr * 1.4, pr * 0.75, rng() * Math.PI, 0, Math.PI * 2); actx.fill();
          const ph = dark ? 105 : 222;
          hctx.fillStyle = `rgba(${ph},${ph},${ph},0.18)`;
          hctx.beginPath(); hctx.ellipse(px, py, pr * 1.3, pr * 0.75, rng() * Math.PI, 0, Math.PI * 2); hctx.fill();
        }
        // Subtle fine chiseled fracture line
        if (rng() < 0.55) {
          const fx = x0 + rng() * w * 0.7, fy = y0 + rng() * h;
          actx.strokeStyle = 'rgba(22,25,24,0.34)'; actx.lineWidth = 1.6;
          actx.beginPath(); actx.moveTo(fx, fy); actx.lineTo(fx + (rng() - 0.3) * 48, fy + (rng() - 0.5) * 26); actx.stroke();
        }
        actx.restore(); hctx.restore();
      };

      for (let c = 0; c < numBlocks; c++) {
        const bw = (weights[c] / wSum) * S;
        drawBlock(curX, curY, bw, rowH);
        if (curX < 0) drawBlock(curX + S, curY, bw, rowH);
        if (curX + bw > S) drawBlock(curX - S, curY, bw, rowH);
        curX += bw;
      }
      curY += rowH;
    }
    // Organic rain-wash weathering streaks & mortar-joint moss patches
    for (let i = 0; i < 65; i++) {
      const sx = rng() * S, sy = rng() * S, sh = 70 + rng() * 240;
      const isMoss = rng() < 0.34;
      const g = actx.createLinearGradient(sx, sy, sx, sy + sh);
      g.addColorStop(0, isMoss ? 'rgba(34,58,28,0.34)' : 'rgba(18,21,20,0.28)');
      g.addColorStop(1, 'rgba(18,21,20,0)');
      actx.fillStyle = g;
      actx.fillRect(sx, sy, 5 + rng() * 16, sh);
    }
    return {
      albedo: uploadTex(gl, albC, true, false),
      normal: uploadTex(gl, buildSobelNormalWithHeight(hgtC, 4.4), false, false),
    };
  }
```

## 宿主适配注记
- mulberry32 种子 4117 照抄（确定性贴图，gate 可复现）；宿主无 mulberry32 则
  先抄 common 里的 8 行实现。
- uploadTex(srgb) 标记：albedo=true / normal=false（线性）；法线错接 sRGB 全场发蓝。
- ashlar 同构可派生 aged brick（:777-860）与 timber（:1014-1060）：改 course 参数
  与笔触层即可，sobel strength 砖 3.6 / 木 3.0 量级。
- 宿主 FS 若有 atlas boost 链：albedo 数值先过算式再定 tint（坑 #22）。

## 验收门
- 贴图接缝 wrap 无亮线；法线特写见石块凿面起伏；albedo/normal 上传 0 error