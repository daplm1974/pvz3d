(function () {
  'use strict';
  const PV = window.PV;
  const S = (PV.Sky = { vao: null, count: 0 });
  const EXT = 150;

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  S.init = function (gl) {
    const top = [0.40, 0.60, 0.86];
    const hor = [0.62, 0.72, 0.72];
    const low = [0.16, 0.22, 0.12];
    // sky gradient now lives in the renderer's skydome pass (HPT sky_backdrop);
    // this module keeps only backdrop geometry: ridge, clouds, sun halo
    const pos = [], col = [];
    // sun disc + cloud blobs baked from the sphere template
    const tpl = PV.Mesh.getSphere();
    const rnd = PV.makeRand(31);
    function blob(cx, cy, cz, sx, sy, sz, c) {
      for (let i = 0; i < tpl.count; i++) {
        pos.push(cx + tpl.pos[i * 3] * sx, cy + tpl.pos[i * 3 + 1] * sy, cz + tpl.pos[i * 3 + 2] * sz);
        col.push(c[0], c[1], c[2]);
      }
    }
    // mountain ridge silhouette ring (HPT backdrop depth layer)
    // hazy blue ridgeline (sits between horizon warm and zenith blue)
    const RIDGE = [0.30, 0.38, 0.46];
    function tri(a, b, c, ca, cb, cc) {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    }
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2 + rnd() * 0.1;
      const rad = 120;
      const h = 4 + rnd() * 8;
      const hw = 8 + rnd() * 10;
      const px = Math.sin(a), pz = Math.cos(a);
      const qx = Math.cos(a), qz = -Math.sin(a);
      tri([px * rad - qx * hw, 0, pz * rad - qz * hw], [px * rad + qx * hw, 0, pz * rad + qz * hw],
        [px * rad, h, pz * rad], RIDGE, RIDGE, RIDGE);
    }
    // sun halo then disc
    blob(-63, 112, 56, 46, 46, 46, [1.0, 0.88, 0.62]);
    blob(-63, 112, 56, 28, 28, 28, [1.0, 0.93, 0.72]);
    // two-tone painterly cloud lobes (HPT sky_backdrop lit-top/shaded-base)
    const CB = [[0.82, 0.86, 0.88], [0.62, 0.68, 0.72], [0.48, 0.54, 0.58]];
    for (let k = 0; k < 7; k++) {
      const a = rnd() * Math.PI * 2;
      const rad = 55 + rnd() * 45;
      const cx = Math.sin(a) * rad, cz = Math.cos(a) * rad;
      const cy = 30 + rnd() * 25;
      for (let b = 0; b < 3; b++) {
        blob(cx + (rnd() - 0.5) * 16, cy + (rnd() - 0.5) * 4, cz + (rnd() - 0.5) * 10,
          12 + rnd() * 8, 3 + rnd() * 2, 8 + rnd() * 5, CB[b]);
      }
    }
    S.count = pos.length / 3;
    S.vao = gl.createVertexArray();
    gl.bindVertexArray(S.vao);
    bindAttr(gl, 0, 3, pos);
    bindAttr(gl, 1, 3, col);
    gl.bindVertexArray(null);
  };

  S.draw = function (R) {
    const gl = R.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    R.setUnlit(1);
    R.setModel(PV.m4.ident());
    R.setColor(1, 1, 1);
    R.bind(S.vao);
    R.draw(S.count);
    R.setUnlit(0);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  };
})();