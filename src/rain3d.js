// === rain3d.js: 3D falling streak quads (HPT fx_rain spirit, static merged VAO) ===
// camera-space thin quads; VS wraps y by mod so one buffer loops forever
(function () {
  'use strict';
  const PV = window.PV;
  const R3 = (PV.Rain3D = { vao: null, count: 0 });
  const N = 700, H = 12.0;

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  R3.init = function (gl) {
    const rnd = PV.makeRand(777);
    const pos = [], col = [], nor = [], sw = [], uv = [], off = [], ao = [];
    const C = [0.75, 0.82, 0.88];
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * 24;
      const x = Math.sin(a) * rad, z = Math.cos(a) * rad;
      const y0 = rnd() * H;
      const w = 0.010 + rnd() * 0.008;
      const len = 0.30 + rnd() * 0.30;
      // 6 verts, camera-space offsets (same convention as leaf cards)
      const corners = [[-w, -len], [w, -len], [w, len], [-w, -len], [w, len], [-w, len]];
      for (let k = 0; k < 6; k++) {
        pos.push(x, y0, z);
        col.push(C[0], C[1], C[2]);
        nor.push(0, 1, 0);
        sw.push(0);
        uv.push(0, 0);
        off.push(corners[k][0], corners[k][1]);
        ao.push(1);
      }
    }
    // === copied from HPT fx_rain splash spirit: ground impact burst quads,
    // aAO carries phase; VS uSplash branch pops/shrinks them ===
    const spos = [], scol = [], snor = [], ssw = [], suv = [], soff = [], sao = [];
    for (let i = 0; i < 140; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rnd()) * 20;
      const x = Math.sin(a) * rad, z = Math.cos(a) * rad;
      const ph = rnd();
      const w = 0.020;
      const corners = [[-w, 0], [w, 0], [w, w], [-w, 0], [w, w], [-w, w]];
      for (let k = 0; k < 6; k++) {
        spos.push(x, 0.01, z);
        scol.push(0.85, 0.90, 0.97);
        snor.push(0, 1, 0);
        ssw.push(0);
        suv.push(0, 0);
        soff.push(corners[k][0], corners[k][1]);
        sao.push(ph);
      }
    }
    R3.scount = spos.length / 3;
    R3.svao = gl.createVertexArray();
    gl.bindVertexArray(R3.svao);
    bindAttr(gl, 0, 3, spos);
    bindAttr(gl, 1, 3, scol);
    bindAttr(gl, 2, 3, snor);
    bindAttr(gl, 3, 1, ssw);
    bindAttr(gl, 4, 2, suv);
    bindAttr(gl, 5, 2, soff);
    bindAttr(gl, 6, 1, sao);
    gl.bindVertexArray(null);
    R3.count = pos.length / 3;
    R3.vao = gl.createVertexArray();
    gl.bindVertexArray(R3.vao);
    bindAttr(gl, 0, 3, pos);
    bindAttr(gl, 1, 3, col);
    bindAttr(gl, 2, 3, nor);
    bindAttr(gl, 3, 1, sw);
    bindAttr(gl, 4, 2, uv);
    bindAttr(gl, 5, 2, off);
    bindAttr(gl, 6, 1, ao);
    gl.bindVertexArray(null);
  };

  // slice 41: frac = weather rainDensity/2 subset draw (0.15..1); game mode
  // calls draw(R) => frac undefined => full count (unchanged behavior)
  R3.draw = function (R, frac) {
    const gl = R.gl;
    const f = Math.min(1, Math.max(0.15, frac === undefined ? 1 : frac));
    const n = Math.max(6, Math.round(R3.count * f / 6) * 6); // 6 verts per streak
    gl.uniform1f(R.u.cull, 1);
    gl.uniform1f(R.u.fall, 1);
    R.setUnlit(1);
    R.beginBlend();
    R.setAlpha(0.40);
    R.setModel(PV.m4.ident());
    R.setColor(1, 1, 1);
    R.bind(R3.vao);
    R.draw(n);
    R.endBlend();
    // === splash burst pass (HPT fx_rain raindrop ground impacts) ===
    gl.uniform1f(R.u.splash, 1);
    gl.uniform1f(R.u.cull, 1);
    R.beginBlend();
    R.setAlpha(0.5);
    R.setModel(PV.m4.ident());
    R.setColor(1, 1, 1);
    R.bind(R3.svao);
    R.draw(R3.scount);
    R.endBlend();
    gl.uniform1f(R.u.splash, 0);
    gl.uniform1f(R.u.cull, 0);
    R.setUnlit(0);
    R.setAlpha(1);
    gl.uniform1f(R.u.cull, 0);
    gl.uniform1f(R.u.fall, 0);
  };
})();