(function () {
  'use strict';
  const PV = (window.PV = window.PV || {});
  PV.GAME = 'forest-lawn-pvz3d';
  PV.VERSION = 'slice-1';

  PV.GRID = { cols: 10, rows: 6, cell: 1.0 };
  // color grade preset id (HPT frame_post uFilterId: 0 CINEMA..5 NOIR)
  PV.FILTER = 0;
  // weather mood (HPT glsl_common :178 MIST): 0 clear / 1 mist
  PV.MOOD = 0;
  // === slice 41: scene mode — 'game' (森林草坪塔防, default) / 'path'
  // (森林小路: 样条土路 + 笑笑行走 + 9 档天气驱动). Renderer reads this to
  // route the wet chain (setRain/setWet) without a load-order dependency. ===
  PV.SCENE = 'game';
  // post-chain gates per preset (HPT glsl_common :274-277 pattern): kuh/ssr off on low
  PV.QUALITY = { low: { dpr: 1.0, kuh: 0, ssr: 0 }, med: { dpr: 1.25, kuh: 1, ssr: 1 }, high: { dpr: 1.5, kuh: 1, ssr: 1 } };
  PV.QUALITY_KEY = 'med';
  PV.CAM_PRESETS = {
    tactical: { yaw: 0.0, pitch: 1.30, dist: 11.0 },
    iso: { yaw: 0.62, pitch: 0.85, dist: 12.0 },
    low: { yaw: 0.18, pitch: 0.28, dist: 9.0 },
    close: { yaw: 0.95, pitch: 0.52, dist: 5.0 },
  };
  PV.FOG = { color: [0.55, 0.66, 0.70], near: 30, far: 110 };
  PV.ECON = { start: 150, cost: 100, sunValue: 25, sunInterval: 6, orbFall: 4, orbLife: 8 };
  PV.WAVES = { count: 5, first: 20, gap: 14, base: 3, per: 2, interval: 1.6 };
  PV.SEEDS = {
    pea: { cost: 100, cd: 3, name: '豌豆' },
    sun: { cost: 50, cd: 6, name: '向日' },
    nut: { cost: 50, cd: 12, name: '坚果' },
    snow: { cost: 175, cd: 6, name: '寒冰' },
    cho: { cost: 150, cd: 20, name: '樱桃' },
  };
  PV.SEED_KEYS = ['pea', 'sun', 'nut', 'snow', 'cho'];
  PV.ZTYPES = {
    basic: { hp: 100, sp: 0.6 },
    cone: { hp: 175, sp: 0.6 },
    run: { hp: 80, sp: 1.0 },
    bucket: { hp: 300, sp: 0.55 },
  };
  PV.MOWER = { x0: -5.6, speed: 9 };
  PV.LEVELS = {
    easy: { count: 3, first: 15, gap: 12, interval: 1.8 },
    normal: { count: 5, first: 20, gap: 14, interval: 1.6 },
    hard: { count: 7, first: 15, gap: 10, interval: 1.2 },
  };
  PV.COLORS = {
    soil: [0.30, 0.22, 0.15],
    grassA: [0.30, 0.50, 0.22],
    grassB: [0.25, 0.44, 0.19],
    hover: [0.85, 0.95, 0.55],
    body: [0.22, 0.55, 0.28],
    head: [0.55, 0.85, 0.42],
    shadow: [0.02, 0.03, 0.02],
  };

  PV.makeRand = function (seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // column-major mat4 (GL convention)
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm3(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

  function m4ident() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  function m4mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function m4persp(fovY, aspect, n, f) {
    const t = 1 / Math.tan(fovY / 2);
    const o = m4ident();
    o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = (2 * f * n) / (n - f); o[15] = 0;
    return o;
  }
  function m4lookAt(e, t, u) {
    const z = norm3(sub3(e, t));
    const x = norm3(cross3(u, z));
    const y = cross3(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot3(x, e), -dot3(y, e), -dot3(z, e), 1];
  }
  function m4trs(x, y, z, sx, sy, sz) {
    const o = m4ident();
    // scale defaults to 1 so trs(x,y,z) stays a pure translation (NaN-safe)
    o[0] = sx === undefined ? 1 : sx;
    o[5] = sy === undefined ? 1 : sy;
    o[10] = sz === undefined ? 1 : sz;
    o[12] = x; o[13] = y; o[14] = z;
    return o;
  }

  function m4rotZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    const o = m4ident();
    o[0] = c; o[1] = s; o[4] = -s; o[5] = c;
    return o;
  }

  function m4rotY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    const o = m4ident();
    o[0] = c; o[2] = -s; o[8] = s; o[10] = c;
    return o;
  }

  PV.v3 = { sub: sub3, dot: dot3, cross: cross3, norm: norm3 };
  function m4rotX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  }
  PV.m4 = { ident: m4ident, mul: m4mul, persp: m4persp, lookAt: m4lookAt, trs: m4trs, rotZ: m4rotZ, rotY: m4rotY, rotX: m4rotX };

  PV.cellCenter = function (c, r) {
    const g = PV.GRID;
    return [(c - (g.cols - 1) / 2) * g.cell, 0, (r - (g.rows - 1) / 2) * g.cell];
  };
  PV.worldToCell = function (x, z) {
    const g = PV.GRID;
    const c = Math.round(x / g.cell + (g.cols - 1) / 2);
    const r = Math.round(z / g.cell + (g.rows - 1) / 2);
    if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return null;
    return [c, r];
  };

  // === copied verbatim from HPT glsl_common.js :640-685: mesh + instanced-mesh
  // infrastructure library (portable unit: any future project can reuse) ===
  PV.createMesh = function (gl, data) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const bufs = [];
    function bindAttr(loc, arr, size) {
      if (!arr) return;
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr instanceof Float32Array ? arr : new Float32Array(arr), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      bufs.push(b);
    }
    bindAttr(0, data.positions, 3); bindAttr(1, data.normals, 3); bindAttr(2, data.uvs, 2); bindAttr(3, data.colors, 3);
    let count = 0, indexType = gl.UNSIGNED_SHORT;
    if (data.indices) {
      const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      const use32 = (data.positions.length / 3) > 65535 || data.indices instanceof Uint32Array;
      const idxArr = use32 ? (data.indices instanceof Uint32Array ? data.indices : new Uint32Array(data.indices))
        : (data.indices instanceof Uint16Array ? data.indices : new Uint16Array(data.indices));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);
      count = idxArr.length; indexType = use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      bufs.push(ibo);
    } else count = data.positions.length / 3;
    gl.bindVertexArray(null);
    return { vao, count, indexed: !!data.indices, indexType, bufs };
  };

  PV.createInstancedMesh = function (gl, data, maxInstances) {
    const mesh = PV.createMesh(gl, data);
    gl.bindVertexArray(mesh.vao);
    const makeBuf = (loc) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, maxInstances * 4 * 4, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(loc, 1);
      return b;
    };
    mesh.instBufA = makeBuf(4); mesh.instBufB = makeBuf(5);
    mesh.dataA = new Float32Array(maxInstances * 4); mesh.dataB = new Float32Array(maxInstances * 4);
    gl.bindVertexArray(null);
    mesh.maxInstances = maxInstances; mesh.instanceCount = 0;
    mesh.upload = function (count) {
      mesh.instanceCount = Math.min(count, maxInstances);
      if (mesh.instanceCount <= 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instBufA); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.dataA.subarray(0, mesh.instanceCount * 4));
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instBufB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.dataB.subarray(0, mesh.instanceCount * 4));
    };
    return mesh;
  };
})();