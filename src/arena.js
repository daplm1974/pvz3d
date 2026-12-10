(function () {
  'use strict';
  const PV = window.PV;
  const A = (PV.Arena = { vao: null, count: 0, soilVao: null, soilCount: 6 });

  function lawnNormals(vertexCount) {
    const n = new Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) { n[i * 3] = 0; n[i * 3 + 1] = 1; n[i * 3 + 2] = 0; }
    return n;
  }

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  A.init = function (gl) {
    const g = PV.GRID;
    const pos = [], col = [];
    const rnd = PV.makeRand(12345);
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cc = PV.cellCenter(c, r);
        const x = cc[0], z = cc[2];
        const h = g.cell / 2;
        const base = (c + r) % 2 === 0 ? PV.COLORS.grassA : PV.COLORS.grassB;
        const shade = 0.88 + 0.24 * rnd();
        const k = [base[0] * shade, base[1] * shade, base[2] * shade];
        const v = [[x - h, 0, z - h], [x + h, 0, z - h], [x + h, 0, z + h], [x - h, 0, z + h]];
        const idx = [0, 1, 2, 0, 2, 3];
        for (const i of idx) {
          pos.push(v[i][0], v[i][1], v[i][2]);
          col.push(k[0], k[1], k[2]);
        }
      }
    }
    A.count = pos.length / 3;
    A.vao = gl.createVertexArray();
    gl.bindVertexArray(A.vao);
    bindAttr(gl, 0, 3, pos);
    bindAttr(gl, 1, 3, col);
    bindAttr(gl, 2, 3, lawnNormals(pos.length / 3));
    gl.bindVertexArray(null);

    const m = 6.0;
    const X = (g.cols * g.cell) / 2 + m, Z = (g.rows * g.cell) / 2 + m;
    const sp = [-X, -0.02, -Z, X, -0.02, -Z, X, -0.02, Z, -X, -0.02, -Z, X, -0.02, Z, -X, -0.02, Z];
    A.soilVao = gl.createVertexArray();
    gl.bindVertexArray(A.soilVao);
    bindAttr(gl, 0, 3, sp);
    bindAttr(gl, 1, 3, new Array(18).fill(1));
    bindAttr(gl, 2, 3, lawnNormals(6));
    gl.bindVertexArray(null);

    // === copied from HPT track_ground shoulder-gravel verge spirit:
    // gravel band ring hugging the lawn edge (8 tris, y -0.01) ===
    const hx = (g.cols * g.cell) / 2, hz = (g.rows * g.cell) / 2;
    const b = 1.1;
    const ox = hx + b, oz = hz + b;
    const vp = [];
    const quad = (x0, z0, x1, z1, x2, z2, x3, z3) => {
      vp.push(x0, -0.01, z0, x1, -0.01, z1, x2, -0.01, z2, x0, -0.01, z0, x2, -0.01, z2, x3, -0.01, z3);
    };
    // winding matched to the empirically-visible side quads (backface cull is on)
    quad(ox, -oz, -ox, -oz, -hx, -hz, hx, -hz);          // front
    quad(ox, -oz, ox, oz, hx, hz, hx, -oz);              // right
    quad(ox, oz, -ox, oz, -hx, hz, hx, hz);              // back
    quad(-ox, -oz, -ox, oz, -hx, hz, -hx, -oz);          // left
    A.vergeCount = vp.length / 3;
    A.vergeVao = gl.createVertexArray();
    gl.bindVertexArray(A.vergeVao);
    bindAttr(gl, 0, 3, vp);
    bindAttr(gl, 1, 3, new Array(A.vergeCount * 3).fill(1));
    bindAttr(gl, 2, 3, lawnNormals(A.vergeCount));
    gl.bindVertexArray(null);

    // wide forest floor plane (own VAO, same pattern as soil)
    const FG = 70;
    const gp = [-FG, -0.06, -FG, FG, -0.06, -FG, FG, -0.06, FG, -FG, -0.06, -FG, FG, -0.06, FG, -FG, -0.06, FG];
    A.groundVao = gl.createVertexArray();
    gl.bindVertexArray(A.groundVao);
    bindAttr(gl, 0, 3, gp);
    bindAttr(gl, 1, 3, new Array(18).fill(1));
    bindAttr(gl, 2, 3, lawnNormals(6));
    gl.bindVertexArray(null);
  };

  A.drawGround = function (gl) {
    gl.bindVertexArray(A.groundVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  A.drawLawn = function (gl) {
    gl.bindVertexArray(A.vao);
    gl.drawArrays(gl.TRIANGLES, 0, A.count);
  };
  A.drawSoil = function (gl) {
    gl.bindVertexArray(A.soilVao);
    gl.drawArrays(gl.TRIANGLES, 0, A.soilCount);
  };
  A.drawVerge = function (gl) {
    gl.bindVertexArray(A.vergeVao);
    gl.drawArrays(gl.TRIANGLES, 0, A.vergeCount);
  };
})();