(function () {
  'use strict';
  const PV = window.PV;
  const M = (PV.Mesh = {});
  let box = null, limb = null, quad = null;

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  // unit box; topPivot=true => y spans -1..0 (limb hanging from a pivot)
  function makeBox(gl, topPivot) {
    const y0 = topPivot ? -1 : -0.5, y1 = topPivot ? 0 : 0.5;
    const f = 0.5;
    const faces = [
      [[[f, y0, -f], [f, y0, f], [f, y1, f], [f, y1, -f]], [1, 0, 0]],
      [[[-f, y0, f], [-f, y0, -f], [-f, y1, -f], [-f, y1, f]], [-1, 0, 0]],
      [[[-f, y1, -f], [f, y1, -f], [f, y1, f], [-f, y1, f]], [0, 1, 0]],
      [[[-f, y0, f], [f, y0, f], [f, y0, -f], [-f, y0, -f]], [0, -1, 0]],
      [[[-f, y0, f], [-f, y1, f], [f, y1, f], [f, y0, f]], [0, 0, 1]],
      [[[f, y0, -f], [f, y1, -f], [-f, y1, -f], [-f, y0, -f]], [0, 0, -1]],
    ];
    const pos = [], nor = [], col = [];
    for (const fc of faces) {
      const v = fc[0], n = fc[1];
      const idx = [0, 1, 2, 0, 2, 3];
      for (const i of idx) {
        pos.push(v[i][0], v[i][1], v[i][2]);
        nor.push(n[0], n[1], n[2]);
        col.push(1, 1, 1);
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bindAttr(gl, 0, 3, pos);
    bindAttr(gl, 1, 3, col);
    bindAttr(gl, 2, 3, nor);
    gl.bindVertexArray(null);
    return { vao: vao, count: pos.length / 3 };
  }

  function makeQuad(gl) {
    const qp = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5];
    const qn = [], qc = [];
    for (let i = 0; i < 6; i++) { qn.push(0, 1, 0); qc.push(1, 1, 1); }
    const quv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bindAttr(gl, 0, 3, qp);
    bindAttr(gl, 1, 3, qc);
    bindAttr(gl, 2, 3, qn);
    bindAttr(gl, 4, 2, quv);
    gl.bindVertexArray(null);
    return { vao: vao, count: 6 };
  }

  // low-poly lat/long sphere, radius 0.5
  function makeSphere(gl, lat, lon) {
    lat = lat || 6; lon = lon || 8;
    const pos = [], nor = [];
    for (let i = 0; i < lat; i++) {
      const p0 = (i / lat) * Math.PI, p1 = ((i + 1) / lat) * Math.PI;
      for (let j = 0; j < lon; j++) {
        const t0 = (j / lon) * Math.PI * 2, t1 = ((j + 1) / lon) * Math.PI * 2;
        const v = [
          [Math.sin(p0) * Math.sin(t0), Math.cos(p0), Math.sin(p0) * Math.cos(t0)],
          [Math.sin(p1) * Math.sin(t0), Math.cos(p1), Math.sin(p1) * Math.cos(t0)],
          [Math.sin(p1) * Math.sin(t1), Math.cos(p1), Math.sin(p1) * Math.cos(t1)],
          [Math.sin(p0) * Math.sin(t1), Math.cos(p0), Math.sin(p0) * Math.cos(t1)],
        ];
        const idx = [0, 1, 2, 0, 2, 3];
        for (const k of idx) { pos.push(v[k][0] * 0.5, v[k][1] * 0.5, v[k][2] * 0.5); nor.push(v[k][0], v[k][1], v[k][2]); }
      }
    }
    return finish(gl, pos, nor);
  }

  // tapered cylinder / cone; topPivot => y spans -h..0; caps optional
  function makeCyl(gl, rTop, rBot, h, seg, topPivot, capTop, capBot) {
    seg = seg || 8;
    const y0 = topPivot ? -h : -h / 2, y1 = topPivot ? 0 : h / 2;
    const pos = [], nor = [];
    const slope = (rBot - rTop) / h;
    const nl = Math.hypot(1, slope);
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const b0 = [Math.sin(a0) * rBot, y0, Math.cos(a0) * rBot];
      const b1 = [Math.sin(a1) * rBot, y0, Math.cos(a1) * rBot];
      const t0 = [Math.sin(a0) * rTop, y1, Math.cos(a0) * rTop];
      const t1 = [Math.sin(a1) * rTop, y1, Math.cos(a1) * rTop];
      const n0 = [Math.sin(am) / nl, slope / nl, Math.cos(am) / nl];
      pos.push(b0[0], b0[1], b0[2], t0[0], t0[1], t0[2], t1[0], t1[1], t1[2]);
      nor.push(n0[0], n0[1], n0[2], n0[0], n0[1], n0[2], n0[0], n0[1], n0[2]);
      pos.push(b0[0], b0[1], b0[2], t1[0], t1[1], t1[2], b1[0], b1[1], b1[2]);
      nor.push(n0[0], n0[1], n0[2], n0[0], n0[1], n0[2], n0[0], n0[1], n0[2]);
    }
    if (capTop !== false && rTop > 0) {
      for (let j = 0; j < seg; j++) {
        const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
        pos.push(0, y1, 0, Math.sin(a1) * rTop, y1, Math.cos(a1) * rTop, Math.sin(a0) * rTop, y1, Math.cos(a0) * rTop);
        nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }
    if (capBot !== false && rBot > 0) {
      for (let j = 0; j < seg; j++) {
        const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
        pos.push(0, y0, 0, Math.sin(a0) * rBot, y0, Math.cos(a0) * rBot, Math.sin(a1) * rBot, y0, Math.cos(a1) * rBot);
        nor.push(0, -1, 0, 0, -1, 0, 0, -1, 0);
      }
    }
    return finish(gl, pos, nor);
  }

  // creased leaf plate along +x, unit length, curved up in the middle
  function makeLeaf(gl) {
    const A = [0, 0, -0.16], B = [0, 0, 0.16], C = [0.5, 0.10, -0.22], D = [0.5, 0.10, 0.22], E = [1, 0, -0.16], F = [1, 0, 0.16];
    const pos = [], nor = [];
    const tris = [[A, C, D], [A, D, B], [C, E, F], [C, F, D]];
    for (const t of tris) {
      for (const v of t) { pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); }
    }
    return finish(gl, pos, nor);
  }

  function finish(gl, pos, nor) {
    const col = new Array(pos.length).fill(1);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    bindAttr(gl, 0, 3, pos);
    bindAttr(gl, 1, 3, col);
    bindAttr(gl, 2, 3, nor);
    gl.bindVertexArray(null);
    return { vao: vao, count: pos.length / 3, pos: pos, nor: nor };
  }

  const cylCache = {};
  function cyl(gl, rTop, rBot, h, seg, tp, ct, cb) {
    const key = [rTop, rBot, h, seg, tp, ct, cb].join(',');
    if (!cylCache[key]) cylCache[key] = makeCyl(gl, rTop, rBot, h, seg, tp, ct, cb);
    return cylCache[key];
  }

  M.init = function (gl) {
    box = makeBox(gl, false);
    limb = makeBox(gl, true);
    quad = makeQuad(gl);
    M.sphere = makeSphere(gl);
    M.leaf = makeLeaf(gl);
  };
  M.getBox = function () { return box; };
  M.getLimb = function () { return limb; };
  M.getQuad = function () { return quad; };
  M.getSphere = function () { return M.sphere; };
  M.getLeaf = function () { return M.leaf; };
  M.getCyl = function (rTop, rBot, h, seg, tp) { return cyl(PV.Renderer.gl, rTop, rBot, h, seg || 8, !!tp, true, true); };
})();