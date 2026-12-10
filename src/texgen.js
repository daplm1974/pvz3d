(function () {
  'use strict';
  const PV = window.PV;
  const T = (PV.TexGen = { ok: false });

  function canvas2d(S) {
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    return c;
  }

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // painterly multi-tone brushstroke grass (low-freq clods, no high-freq shimmer)
  function grassAlbedo(S, r) {
    const c = canvas2d(S), g = c.getContext('2d');
    g.fillStyle = '#3f7a34';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) {
      const x = r() * S, y = r() * S, rad = 18 + r() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const dark = r() < 0.5;
      gr.addColorStop(0, dark ? 'rgba(30,60,24,0.20)' : 'rgba(120,180,90,0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    const tones = ['#4c8a3a', '#57993f', '#3a6e2e', '#63a848', '#2f5c26', '#6fb452'];
    g.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      const x = r() * S, y = r() * S;
      const ang = -1.5708 + (r() - 0.5) * 1.2;
      const len = 5 + r() * 9;
      g.strokeStyle = tones[(r() * tones.length) | 0];
      g.globalAlpha = 0.35 + r() * 0.3;
      g.lineWidth = 1.5 + r() * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y - Math.sin(ang) * len);
      g.stroke();
    }
    g.globalAlpha = 1;
    return c;
  }

  // === copied verbatim from HPT textures.js :31-55 buildSobelNormalWithHeight:
  // height canvas → tangent-space normal map (wrap-aware sobel, alpha passthrough)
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
        const tl = S(x - 1, y - 1), t = S(x, y - 1), tr = S(x + 1, y - 1), l = S(x - 1, y), r = S(x + 1, y), bl = S(x - 1, y + 1), b = S(x, y + 1), br = S(x + 1, y + 1);
        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        let nx = -dx, ny = -dy, nz = 1.0;
        const inv = 1.0 / Math.hypot(nx, ny, nz);
        const i = (y * w + x) * 4;
        d[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        d[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        d[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        d[i + 3] = src[i];
      }
    }
    octx.putImageData(dst, 0, 0);
    return outC;
  }
  T.sobelNormal = buildSobelNormalWithHeight;

  // sakura blossom card atlas: 2x2 rosettes of white-pink petals on transparent
  // bg (HPT trees_foliage sakura zero-dark-core spirit, card-channel friendly)
  function blossomAlbedo(S, r) {
    const c = canvas2d(S), g = c.getContext('2d');
    for (let q = 0; q < 4; q++) {
      const ox = (q % 2) * S / 2, oy = Math.floor(q / 2) * S / 2;
      const cx = ox + S / 4, cy = oy + S / 4;
      const petals = 26 + ((r() * 8) | 0);
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2 + r() * 0.3;
        const rr = S * 0.055 + r() * S * 0.075;
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.9;
        const gr = g.createRadialGradient(px, py, 0, px, py, S * 0.045);
        gr.addColorStop(0, 'rgba(255,244,248,0.95)');
        gr.addColorStop(0.7, 'rgba(244,182,208,0.85)');
        gr.addColorStop(1, 'rgba(230,150,190,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(px, py, S * 0.042, S * 0.030, a, 0, 6.2832);
        g.fill();
      }
      g.fillStyle = 'rgba(250,214,120,0.9)';
      g.beginPath();
      g.arc(cx, cy, S * 0.016, 0, 6.2832);
      g.fill();
    }
    return c;
  }

  // === copied from HPT textures.js grit/crust spirit (:466): mineral gravel
  // scree albedo (gray-tan pebbles, dark gaps, bright grit) for verge band ===
  function gravelAlbedo(S, r) {
    const c = canvas2d(S), g = c.getContext('2d');
    g.fillStyle = '#5b574f';
    g.fillRect(0, 0, S, S);
    const tones = ['#6e6a62', '#514d46', '#7d786e', '#4a463f', '#8a8478', '#66594a'];
    for (let i = 0; i < 600; i++) {
      const x = r() * S, y = r() * S;
      const w = 2.5 + r() * 6, h = 2 + r() * 4.5;
      g.fillStyle = tones[(r() * tones.length) | 0];
      g.globalAlpha = 0.45 + r() * 0.4;
      g.beginPath();
      g.ellipse(x, y, w, h, r() * 3.14, 0, 6.2832);
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 260; i++) {
      const x = r() * S, y = r() * S;
      g.fillStyle = 'rgba(28,26,22,0.5)';
      g.beginPath();
      g.ellipse(x, y, 1 + r() * 2.5, 1 + r() * 2, r() * 3.14, 0, 6.2832);
      g.fill();
    }
    for (let i = 0; i < 220; i++) {
      const x = r() * S, y = r() * S;
      g.fillStyle = 'rgba(196,190,178,0.4)';
      g.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    return c;
  }

  // warm earth with soft clods + pebbles (rally-mud family, no tread ruts needed)
  function soilAlbedo(S, r) {
    const c = canvas2d(S), g = c.getContext('2d');
    g.fillStyle = '#4a3626';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 320; i++) {
      const x = r() * S, y = r() * S;
      const w = 4 + r() * 14, h = 3 + r() * 9;
      g.fillStyle = r() < 0.5 ? 'rgba(90,68,48,0.30)' : 'rgba(46,32,20,0.30)';
      g.beginPath();
      g.ellipse(x, y, w, h, r() * 3.14, 0, 6.2832);
      g.fill();
    }
    for (let i = 0; i < 130; i++) {
      const x = r() * S, y = r() * S, s = 1 + r() * 2.5;
      g.fillStyle = r() < 0.5 ? 'rgba(122,114,104,0.55)' : 'rgba(96,88,80,0.55)';
      g.beginPath();
      g.arc(x, y, s, 0, 6.2832);
      g.fill();
    }
    return c;
  }

  // deep forest moss: speckle + leaf litter
  function mossAlbedo(S, r) {
    const c = canvas2d(S), g = c.getContext('2d');
    g.fillStyle = '#2c4420';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2200; i++) {
      const x = r() * S, y = r() * S;
      g.fillStyle = ['#35522a', '#243a1a', '#3d5c2e', '#1d3014'][(r() * 4) | 0];
      g.globalAlpha = 0.20 + r() * 0.25;
      g.fillRect(x, y, 1 + r() * 2, 1 + r() * 2);
    }
    g.globalAlpha = 0.30;
    for (let i = 0; i < 90; i++) {
      const x = r() * S, y = r() * S;
      g.fillStyle = r() < 0.5 ? '#6a5a2a' : '#7a4a2a';
      g.save();
      g.translate(x, y);
      g.rotate(r() * 3.14);
      g.fillRect(-3, -1, 6, 2);
      g.restore();
    }
    g.globalAlpha = 1;
    return c;
  }

  // height = albedo luminance -> Sobel -> tangent-space normal map
  function sobelNormal(src, strength) {
    const S = src.width;
    const d = src.getContext('2d').getImageData(0, 0, S, S).data;
    const out = canvas2d(S);
    const octx = out.getContext('2d');
    const dst = octx.createImageData(S, S);
    const p = dst.data;
    const L = (x, y) => d[((((y % S) + S) % S) * S + (((x % S) + S) % S)) * 4] / 255;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const tl = L(x - 1, y - 1), t = L(x, y - 1), tr = L(x + 1, y - 1);
        const l = L(x - 1, y), rr = L(x + 1, y);
        const bl = L(x - 1, y + 1), b = L(x, y + 1), br = L(x + 1, y + 1);
        const dx = (tr + 2 * rr + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        let nx = -dx, ny = -dy, nz = 1;
        const inv = 1 / Math.hypot(nx, ny, nz);
        const i = (y * S + x) * 4;
        p[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        p[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        p[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        p[i + 3] = 255;
      }
    }
    octx.putImageData(dst, 0, 0);
    return out;
  }

  // leaf-gap dapple: mid-gray base with dark/light clumps, r channel = shade factor
  function dappleAlbedo(S, r) {
    const c = canvas2d(S), g = c.getContext('2d');
    g.fillStyle = '#8c8c8c';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) {
      const x = r() * S, y = r() * S;
      g.fillStyle = 'rgba(40,40,40,0.50)';
      g.beginPath();
      g.ellipse(x, y, 5 + r() * 13, 4 + r() * 9, r() * 3.14, 0, 6.2832);
      g.fill();
    }
    for (let i = 0; i < 90; i++) {
      const x = r() * S, y = r() * S;
      g.fillStyle = 'rgba(215,215,215,0.35)';
      g.beginPath();
      g.ellipse(x, y, 4 + r() * 10, 3 + r() * 7, r() * 3.14, 0, 6.2832);
      g.fill();
    }
    return c;
  }

  // 2x2 airy leaf-cluster atlas (HPT twig+needle card atlas, procedural):
  // alpha-tested cards sample one cell; gaps between strokes keep canopies airy
  function leafAtlas() {
    const A = 512, C = 256;
    const c = canvas2d(A), g = c.getContext('2d');
    const PALS = [
      ['#4c8a3a', '#57993f', '#63a848', '#2f5c26'],
      ['#2f5c26', '#3a6e2e', '#24491d', '#4c8a3a'],
      ['#7a9a3a', '#8aa848', '#6a8a30', '#a8b850'],
      ['#c87828', '#d89038', '#b86020', '#e0a848'],
    ];
    const r = rng(4242);
    for (let cell = 0; cell < 4; cell++) {
      const ox = (cell % 2) * C, oy = ((cell / 2) | 0) * C;
      const pal = PALS[cell];
      for (let i = 0; i < 460; i++) {
        const x = ox + 8 + r() * (C - 16), y = oy + 8 + r() * (C - 16);
        g.save();
        g.translate(x, y);
        g.rotate(r() * 3.14);
        g.globalAlpha = 0.8 + r() * 0.2;
        g.fillStyle = pal[(r() * pal.length) | 0];
        g.beginPath();
        g.ellipse(0, 0, 5 + r() * 9, 2.5 + r() * 5, 0, 0, 6.2832);
        g.fill();
        g.restore();
      }
      // darker inner-core strokes per cell (canopy AO baked in atlas too)
      g.globalAlpha = 0.5;
      g.fillStyle = '#1d3014';
      for (let i = 0; i < 90; i++) {
        g.beginPath();
        g.ellipse(ox + 40 + r() * (C - 80), oy + 40 + r() * (C - 80), 4 + r() * 7, 3 + r() * 5, r() * 3.14, 0, 6.2832);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    return c;
  }

  // birch/bark family (HPT textures.js): pale base, vertical dark cracks, lenticels
  function barkTex(S) {
    const c = canvas2d(S), g = c.getContext('2d');
    g.fillStyle = '#b8b4ac';
    g.fillRect(0, 0, S, S);
    const rnd = PV.makeRand(913);
    // vertical grain streaks
    for (let i = 0; i < 90; i++) {
      const x = rnd() * S;
      const w = 1 + rnd() * 3;
      const a = 0.05 + rnd() * 0.10;
      g.strokeStyle = 'rgba(70,64,58,' + a.toFixed(3) + ')';
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, -4);
      let y = -4;
      while (y < S + 4) {
        y += 12 + rnd() * 24;
        g.lineTo(x + (rnd() - 0.5) * 6, y);
      }
      g.stroke();
    }
    // dark crack patches (birch peeling marks)
    for (let i = 0; i < 26; i++) {
      const x = rnd() * S, y = rnd() * S;
      const w = 6 + rnd() * 22, h = 2 + rnd() * 5;
      g.fillStyle = 'rgba(38,34,30,' + (0.35 + rnd() * 0.4).toFixed(3) + ')';
      g.beginPath();
      g.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
      g.fill();
    }
    // pale highlight speckles
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(230,228,220,' + (0.10 + rnd() * 0.15).toFixed(3) + ')';
      g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 5, 1 + rnd() * 2);
    }
    return c;
  }

  // radial contact-shadow blob (HPT contactAO spirit): black core -> transparent rim
  function aoRadial(S) {
    const c = canvas2d(S), g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S * 0.5);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.30)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    return c;
  }

  function upload(gl, cnv, srgb, mips) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cnv);
    if (mips !== false) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips === false ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return tex;
  }

  T.init = function (gl) {
    const S = 256;
    const fam = [
      ['ao', aoRadial, 0, false],
      ['bark', barkTex, 1, true],
      ['lawn', grassAlbedo, 1.6, false],
      ['soil', soilAlbedo, 3.0, false],
      ['gravel', gravelAlbedo, 2.4, 1.2],
      ['blossom', blossomAlbedo, 0, false],
      ['moss', mossAlbedo, 2.2, false],
      ['dapple', dappleAlbedo, 0, false],
      ['leafatlas', leafAtlas, 0, true],
    ];
    PV.Tex = {};
    for (const f of fam) {
      const r = rng(f[0].length * 7919 + S);
      const alb = f[1](S, r);
      PV.Tex[f[0]] = {
        a: upload(gl, alb, true, !f[3]),
        n: f[2] ? upload(gl, sobelNormal(alb, f[2]), false) : null,
      };
    }
    T.ok = true;
  };

  T.info = function () {
    if (!PV.Tex) return null;
    return Object.keys(PV.Tex).map((k) => k + ':' + (PV.Tex[k].a ? 'ok' : 'no'));
  };
})();