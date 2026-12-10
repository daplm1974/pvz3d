# 05 后处理滤镜链：ACES + 6 grade + 暗角 + 暂停 bokeh（逐字）

源：Hillpasstrail-main/src/frame_post.js:643-689
pvz3d 已实证移植 = slice 12-14（6 滤镜 + ACES + 暗角；pause bokeh 未抄）。

```glsl
          // ACES Filmic Tone Mapping + Moody Overcast Cel×Realistic Color Grade
          float effExp = uExposure * max(0.42, uEyeExposure);
          col = acesFilm(col * effExp + vec3(0.002));

          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          int fid = int(uFilterId + 0.5);
          if (fid == 1) {
            // VERDANT: Lush sunlit emerald-jade greens, warm ivory highlights, airy painterly clarity
            col = mix(col, col * col * (3.0 - 2.0 * col), 0.16);
            col *= mix(vec3(0.95, 1.02, 1.05), vec3(1.09, 1.06, 0.96), smoothstep(0.15, 0.78, lum));
            col = mix(vec3(lum), col, 1.24);
            col += vec3(0.015, 0.018, 0.008) * (1.0 - lum);
          } else if (fid == 2) {
            // GOLDEN: Classic print-film warm honey-amber midtones, nostalgic copper-gold autumn cinema
            col = mix(col, col * col * (3.0 - 2.0 * col), 0.26);
            col *= mix(vec3(0.94, 0.90, 0.86), vec3(1.16, 1.03, 0.82), smoothstep(0.10, 0.76, lum));
            col = mix(vec3(lum), col, 1.14);
          } else if (fid == 3) {
            // CYBER: Neon-cinema inspired moody teal-cyan shadows + vibrant magenta/amber neon glow
            col = mix(col, col * col * (3.0 - 2.0 * col), 0.34);
            col *= mix(vec3(0.76, 0.98, 1.14), vec3(1.14, 0.94, 1.08), smoothstep(0.16, 0.74, lum));
            col = mix(vec3(lum), col, 1.22);
          } else if (fid == 4) {
            // FILM: Classic analog film alpine vibrancy, crisp cobalt shadows, vivid wildflowers & teal livery
            col = mix(col, col * col * (3.0 - 2.0 * col), 0.24);
            col *= mix(vec3(0.88, 0.96, 1.08), vec3(1.06, 1.04, 0.98), smoothstep(0.12, 0.74, lum));
            col = mix(vec3(lum), col, 1.28);
          } else if (fid == 5) {
            // NOIR: Dramatic high-contrast silver-slate rainy cinema with selective crimson/amber accent pop
            float warmAccent = smoothstep(0.08, 0.28, col.r - max(col.g, col.b) * 0.78);
            col = mix(col, col * col * (3.0 - 2.0 * col), 0.42);
            col = mix(vec3(lum) * vec3(0.92, 0.96, 1.02), col * vec3(1.18, 0.96, 0.88), clamp(0.28 + warmAccent * 0.85, 0.0, 1.0));
          } else {
            // CINEMA (Default): Warm golden-ivory highlights balanced with deep emerald-teal shadows (never cold-gray!)
            col = mix(col, col * col * (3.0 - 2.0 * col), 0.26);
            col *= mix(vec3(0.91, 0.98, 1.04), vec3(1.10, 1.05, 0.95), smoothstep(0.14, 0.74, lum));
            col = mix(vec3(lum), col, 1.18);
          }
          float vig = 1.0 - smoothstep(0.50, 1.02, rad) * 0.24;
          col *= vig;

          // Cinematic Pause Bokeh Depth-of-Field Blur + Velvet Dimming (zero cost when driving!)
          if (uPauseBlur > 0.001) {
            float pb = smoothstep(0.0, 1.0, clamp(uPauseBlur, 0.0, 1.0));
            float aspectP = max(0.5, uTexel.y / max(uTexel.x, 1e-6));
            vec2 bRad = vec2(0.0085 / aspectP, 0.0085) * pb;
            vec3 bAcc = col * 0.20;
```

（bokeh 余段 :690-700 为 9-tap 环采样 +  velvet dim，按宿主 tap 数裁。）

## 宿主适配注记
- uEyeExposure：宿主自动曝光（眼自适应）项；无则 effExp = uExposure 单档。
- acesFilm 函数体在源 frame_post 前段（:~120-140），随包抄或宿主自带等价。
- rad = uv 中心距离；宿主无暗角则删 vig 行并登记。
- 滤镜 id 与宿主 UI 按键映射（pvz3d：F 键循环 6 档，实证）。

## 验收门
- 6 档逐档截图色相正确（VERDANT 翠 / GOLDEN 蜜 / CYBER 青品 / FILM 钴 / NOIR 银+暖accent / CINEMA 暖ivory）
- 暗角四角渐暗；暂停 bokeh 开车零开销（uPauseBlur=0 短路）