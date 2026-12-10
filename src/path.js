// === slice 41: path.js — 森林小路场景料体 ===
// ① 样条土路（Catmull-Rom，公式同 HPT makeCurvedTube kit.tubeGeo :76-94）近穿远，
//    路面 gravel 贴图族（宿主 texgen gravelAlbedo 族），路缘碎石实例，
//    苔斑/水洼走宿主 FS 湿滑链（uWet × weather wetness，renderer FS :220-234）
// ② 植被环带：路两侧乔木（pine/broadleaf/birch，卡片冠层 + tubeGeo 枝干，
//    builder 复用 forest.js 导出 kit）+ 中层灌木 + 林下蕨 rosette / 野花花簇
//    实例化（wind=0 安全范式，坑 #21-free，grass.js 逐字几何导出 _geo）
// keep-out：拒绝采样循环头（scene-placement-audit 规范），路面 + follow 相机
// 走廊数学化判定式（distToRoad），审计 dump 供 gate 断言。
(function () {
  'use strict';
  const PV = window.PV;
  const P = (PV.Path = {
    roadY: 0.012,
    halfW: 0.85,
    len: 0,
    flowerPts: [],
    treePts: [],
    shrubPts: [],
  });

  // road control points (x, z): near (+z) -> far (-z), winding (spec ①)
  const CTRL = [
    [1.2, 14.5], [-1.8, 9.5], [1.6, 4.0], [-1.4, -1.5],
    [2.0, -7.0], [-1.0, -12.5], [1.2, -18.0], [-0.6, -24.0],
  ];

  // === Catmull-Rom evaluator: same formula as HPT makeCurvedTube
  // (kit.tubeGeo :86-93, 4-pt Catmull-Rom with clamped ends) ===
  function crEval(pts, t) {
    const nPts = pts.length;
    if (nPts === 2) {
      return [pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][2] + (pts[1][2] - pts[0][2]) * t];
    }
    const segF = t * (nPts - 1);
    const i0 = Math.min(nPts - 2, Math.floor(segF));
    const lt = segF - i0;
    const p0 = pts[Math.max(0, i0 - 1)], p1 = pts[i0];
    const p2 = pts[Math.min(nPts - 1, i0 + 1)], p3 = pts[Math.min(nPts - 1, i0 + 2)];
    const t2 = lt * lt, t3 = t2 * lt;
    const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * lt + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
  }

  // arc-length LUT for constant-speed walking (spec ③)
  const LUT_N = 600;
  const lutS = new Float64Array(LUT_N + 1);
  const lutP = [];
  function buildLut() {
    let acc = 0;
    let prev = crEval(CTRL, 0);
    lutP.push(prev); lutS[0] = 0;
    for (let k = 1; k <= LUT_N; k++) {
      const p = crEval(CTRL, k / LUT_N);
      acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      lutP.push(p); lutS[k] = acc;
      prev = p;
    }
    P.len = acc;
  }

  P.posAt = function (s) {
    if (s <= 0) return lutP[0].slice();
    if (s >= P.len) return lutP[LUT_N].slice();
    let lo = 0, hi = LUT_N;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (lutS[mid] < s) lo = mid + 1; else hi = mid; }
    const i = Math.max(1, lo);
    const t = (s - lutS[i - 1]) / ((lutS[i] - lutS[i - 1]) || 1);
    return [lutP[i - 1][0] + (lutP[i][0] - lutP[i - 1][0]) * t, lutP[i - 1][1] + (lutP[i][1] - lutP[i - 1][1]) * t];
  };

  P.tangentAt = function (s) {
    const e = 0.05;
    const a = P.posAt(Math.max(0, s - e)), b = P.posAt(Math.min(P.len, s + e));
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };

  // left normal (xz plane)
  P.normalAt = function (s) {
    const t = P.tangentAt(s);
    return [-t[1], t[0]];
  };

  // keep-out math (scene-placement-audit): distance from (x,z) to road polyline
  const AUD_N = 220;
  let audPts = [];
  P.distToRoad = function (x, z) {
    let best = 1e9;
    for (let i = 0; i < audPts.length; i++) {
      const d = Math.hypot(x - audPts[i][0], z - audPts[i][1]);
      if (d < best) best = d;
    }
    return best;
  };

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  // road half-width wobble (dirt-road irregularity, deterministic)
  function roadHalfW(s) {
    return P.halfW * (1 + 0.10 * Math.sin(s * 0.9) + 0.05 * Math.sin(s * 2.7 + 1.3));
  }

  P.init = function (gl) {
    buildLut();
    audPts = [];
    for (let i = 0; i <= AUD_N; i++) audPts.push(P.posAt((i / AUD_N) * P.len));
    const kit = PV.Forest._kit; // slice 41: tree/card builders exported from forest.js
    const rnd = PV.makeRand(4141);
    const TRUNK = [0.36, 0.26, 0.16];
    const BIRCH = [0.72, 0.72, 0.68];
    const LEAFP = [
      [0.20, 0.38, 0.18],
      [0.15, 0.31, 0.14],
      [0.27, 0.45, 0.20],
      [0.33, 0.44, 0.15],
      [0.52, 0.36, 0.13],
    ];
    const GA = kit.GA;

    // --- ① road ribbon: sampled strip, world-xz gravel uv (FS vUvT), brown
    // vertex color so the FS moss-patch gate (vC.g <= vC.r*0.9) fires on it ---
    const SEG = 150;
    const rp = [], rc = [], rn = [];
    let prevL = null, prevR = null;
    for (let k = 0; k <= SEG; k++) {
      const s = (k / SEG) * P.len;
      const c = P.posAt(s), n = P.normalAt(s);
      const hw = roadHalfW(s);
      const L = [c[0] + n[0] * hw, c[1] + n[1] * hw];
      const R = [c[0] - n[0] * hw, c[1] - n[1] * hw];
      if (prevL) {
        // two tris per segment (no cull globally, winding free — verified)
        const y = P.roadY;
        rp.push(prevL[0], y, prevL[1], R[0], y, R[1], prevR[0], y, prevR[1]);
        rp.push(prevL[0], y, prevL[1], L[0], y, L[1], R[0], y, R[1]);
        const j = 0.88 + 0.24 * rnd();
        const bc = [0.34 * j, 0.26 * j, 0.18 * j];
        for (let v = 0; v < 6; v++) { rc.push(bc[0], bc[1], bc[2]); rn.push(0, 1, 0); }
      }
      prevL = L; prevR = R;
    }
    P.roadCount = rp.length / 3;
    P.roadVao = gl.createVertexArray();
    gl.bindVertexArray(P.roadVao);
    bindAttr(gl, 0, 3, rp);
    bindAttr(gl, 1, 3, rc);
    bindAttr(gl, 2, 3, rn);
    gl.bindVertexArray(null);

    // --- buffers for trees/shrubs: trunks (bark VAO) + canopy cards (7-attr)
    // + contact AO quads (7-attr) — same layouts as forest.js :708-800 ---
    const T = { pos: [], nor: [], col: [] };
    const C = { pos: [], nor: [], col: [], uv: [], off: [], ao: [], sway: [] };
    const A = { pos: [], nor: [], col: [], uv: [], off: [], ao: [], sway: [] };
    function pushAO(x, z, size) {
      const q = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 6; k++) {
        A.pos.push(x + q[k][0] * size, 0.02, z + q[k][1] * size);
        A.nor.push(0, 1, 0);
        A.col.push(0, 0, 0);
        A.uv.push(uvs[k][0], uvs[k][1]);
        A.off.push(0, 0);
        A.ao.push(1);
        A.sway.push(0);
      }
    }

    // --- ② trees along the road, both sides, keep-out distToRoad > halfW+1.7
    // pine tier loop + broadleaf lobe loop: structure copied from forest.js
    // :258-317 (HPT buildPineVariant / pushClusterCards lineage) ---
    function plantPine(x, z, s, seed, leaf) {
      const trunkPts = [[0, -0.4, 0], [0.10, 1.3, 0.05], [-0.08, 2.6, -0.06], [0.04, 3.6, 0.03]];
      kit.pushMesh(T, PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, s, s, s)), TRUNK,
        kit.expandTpl(kit.tubeGeo(trunkPts, 0.24, 0.08, 7, TRUNK)), rnd);
      const tiers = 8;
      for (let tr = 0; tr < tiers; tr++) {
        const u = tr / (tiers - 1);
        const ty = (1.1 + u * 2.2) * s;
        const tj = 0.82 + kit.hsh(seed + tr * 17.3) * 0.36;
        const tierRad = (Math.pow(1 - u, 1.08) * 0.85 + 0.1) * s * tj;
        const nB = Math.max(4, Math.round(8 - u * 4));
        for (let b = 0; b < nB; b++) {
          const ang = (b / nB) * Math.PI * 2 + tr * GA + (kit.hsh(seed + tr * 41 + b * 7) - 0.5) * 0.42;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const bLen = tierRad * (0.78 + kit.hsh(seed + tr * 53 + b * 11) * 0.42);
          const droop = (1 - u * 0.72) * (0.35 + kit.hsh(seed + tr * 19 + b * 5) * 0.25);
          const steps = u > 0.75 ? 1 : 2;
          for (let st = 0; st < steps; st++) {
            const sf = steps === 1 ? 0.65 : (0.36 + (st / (steps - 1)) * 0.66);
            const px = x + ca * bLen * sf;
            const py = ty - droop * sf * sf + (kit.hsh(seed + tr * 71 + b * 13 + st) - 0.45) * 0.12;
            const pz = z + sa * bLen * sf;
            const cs = (0.30 + (1 - u) * 0.24) * s * (0.82 + kit.hsh(seed + tr * 31 + b * 17 + st) * 0.38);
            const rot = (kit.hsh(seed + tr * 89 + b * 23 + st) - 0.5) * 1.15;
            const q = Math.floor(kit.hsh(seed + tr * 61 + b * 29 + st * 5) * 4);
            const nx = ca * 0.72, ny = 0.42 + u * 0.38 - (1 - sf) * 0.25, nz = sa * 0.72;
            const ao = Math.max(0.28, Math.min(1, 0.34 + sf * 0.48 + u * 0.28));
            kit.pushCard(C, px, py, pz, cs, rot, q, nx, ny, nz, ao, leaf, rnd);
          }
        }
      }
    }
    function plantBroad(x, z, s, seed, leaf, barkCol) {
      const trunkPts = [[0, -0.4, 0], [0.15, 1.2, 0.10], [0.05, 2.4, -0.08], [0.12, 3.2, 0.04]];
      kit.pushMesh(T, PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, s, s, s)), barkCol,
        kit.expandTpl(kit.tubeGeo(trunkPts, 0.26, 0.10, 7, barkCol)), rnd);
      const lobes = 5 + ((rnd() * 3) | 0);
      const cl = [];
      for (let l = 0; l < lobes; l++) {
        const la = rnd() * Math.PI * 2;
        const lr = (0.25 + rnd() * 0.55) * s;
        cl.push([x + Math.sin(la) * lr, (1.35 + rnd() * 0.85) * s, z + Math.cos(la) * lr,
          (0.45 + rnd() * 0.3) * s, (0.4 + rnd() * 0.25) * s, (0.45 + rnd() * 0.3) * s,
          7 + ((rnd() * 3) | 0)]);
      }
      kit.clusterCards(C, cl, leaf, seed, 1.30 * s, rnd);
    }
    // rejection-sampling loop head per scene-placement-audit (tries cap + pool
    // guard + success path advances counter — pit: missing i++ silently places 0)
    let treeN = 0;
    const TREE_MAX = 16;
    for (let tries = 0; tries < 200 && treeN < TREE_MAX; tries++) {
      const s = 2.5 + rnd() * (P.len - 5);
      const side = (treeN % 2 === 0 ? 1 : -1) * (rnd() < 0.2 ? -1 : 1);
      const lat = 3.0 + rnd() * 2.6;
      const c = P.posAt(s), n = P.normalAt(s);
      const x = c[0] + n[0] * side * lat, z = c[1] + n[1] * side * lat;
      if (P.distToRoad(x, z) < P.halfW + 1.7) continue; // keep-out: road + follow cam corridor
      let ok = true;
      for (let i = 0; i < P.treePts.length; i++) {
        if (Math.hypot(x - P.treePts[i][0], z - P.treePts[i][1]) < 2.6) { ok = false; break; }
      }
      if (!ok) continue;
      const sc = 0.75 + rnd() * 0.40;
      const seed = treeN * 29.7 + 3.1;
      const r = rnd();
      if (r < 0.45) plantPine(x, z, sc, seed, LEAFP[(rnd() * 4) | 0]);
      else if (r < 0.63) plantBroad(x, z, sc, seed, [0.44, 0.52, 0.20], BIRCH); // birch: light yellow-green
      else plantBroad(x, z, sc, seed, rnd() < 0.18 ? LEAFP[4] : LEAFP[(rnd() * 4) | 0], TRUNK); // rare autumn accent
      P.treePts.push([x, z, sc]);
      pushAO(x, z, sc * 1.7);
      treeN++;
    }
    P.treeN = treeN;

    // --- mid-layer shrubs (HPT shrub prototype lineage, forest.js :469-491):
    // stem tubes + cluster-card lobes; keep-out halfW+1.0 ---
    let shrubN = 0;
    const SHRUB_MAX = 10;
    for (let tries = 0; tries < 120 && shrubN < SHRUB_MAX; tries++) {
      const s = 1.5 + rnd() * (P.len - 3);
      const side = (shrubN % 2 === 0 ? -1 : 1) * (rnd() < 0.25 ? -1 : 1);
      const lat = 1.9 + rnd() * 1.5;
      const c = P.posAt(s), n = P.normalAt(s);
      const x = c[0] + n[0] * side * lat, z = c[1] + n[1] * side * lat;
      if (P.distToRoad(x, z) < P.halfW + 1.0) continue;
      let ok = true;
      for (let i = 0; i < P.treePts.length; i++) {
        if (Math.hypot(x - P.treePts[i][0], z - P.treePts[i][1]) < 1.8) { ok = false; break; }
      }
      if (!ok) continue;
      const sc = 0.7 + rnd() * 0.5;
      const bark = [0.20, 0.14, 0.10];
      const M = PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, sc, sc, sc));
      const stems = [
        [[0, -0.25, 0], [0.18, 0.32, 0.10], [0.42, 0.72, 0.24]],
        [[0, -0.25, 0], [-0.22, 0.28, -0.14], [-0.48, 0.66, -0.28]],
        [[0, -0.25, 0], [0.06, 0.38, -0.22], [0.16, 0.78, -0.45]],
      ];
      for (const st of stems) {
        kit.pushMesh(T, M, bark, kit.expandTpl(kit.tubeGeo(st, 0.055, 0.02, 5, bark)), rnd);
      }
      const cl = [
        [0.00, 0.76, 0.00, 1.24, 0.76, 1.20, 26],
        [0.68, 0.54, 0.34, 0.92, 0.58, 0.88, 18],
        [-0.58, 0.50, -0.32, 0.88, 0.56, 0.86, 16],
      ].map((cc) => [x + cc[0] * sc, cc[1] * sc, z + cc[2] * sc, cc[3] * sc, cc[4] * sc, cc[5] * sc, cc[6]]);
      kit.clusterCards(C, cl, [0.22, 0.42, 0.18], 73.1 + shrubN, 0.86 * sc, rnd);
      P.shrubPts.push([x, z, sc]);
      pushAO(x, z, sc * 1.5);
      shrubN++;
    }
    P.shrubN = shrubN;

    // --- understory: fern rosettes + wildflower clusters, instanced wind=0
    // (geo verbatim from grass.js via PV.Grass._geo; pit #20 attr re-point) ---
    function instGround(geo, maxN) {
      const m = PV.createInstancedMesh(gl, geo, maxN);
      gl.bindVertexArray(m.vao);
      bindAttr(gl, 1, 3, geo.colors); // scene layout re-point (pit #20)
      bindAttr(gl, 2, 3, geo.normals);
      gl.bindVertexArray(null);
      return m;
    }
    const geoG = PV.Grass._geo;
    P.fernMesh = instGround(geoG.fernGeo(), 48);
    P.flwMesh = instGround(geoG.flowerClusterGeo(), 28);
    P.fernN = 0; P.flwN = 0;
    // rejection sampling: hugging the road verge, never ON the road
    for (let tries = 0; tries < 200 && P.fernN < 40; tries++) {
      const s = 0.8 + rnd() * (P.len - 1.6);
      const side = rnd() < 0.5 ? 1 : -1;
      const lat = P.halfW + 0.45 + rnd() * 1.8;
      const c = P.posAt(s), n = P.normalAt(s);
      const x = c[0] + n[0] * side * lat, z = c[1] + n[1] * side * lat;
      if (P.distToRoad(x, z) < P.halfW + 0.30) continue;
      const o = P.fernN * 4;
      P.fernMesh.dataA[o] = x; P.fernMesh.dataA[o + 1] = 0; P.fernMesh.dataA[o + 2] = z;
      P.fernMesh.dataA[o + 3] = 0.8 + rnd() * 0.7;
      P.fernMesh.dataB[o] = rnd() * Math.PI * 2; P.fernMesh.dataB[o + 1] = 1;
      P.fernMesh.dataB[o + 2] = 0; P.fernMesh.dataB[o + 3] = 0.85 + rnd() * 0.35;
      P.fernN++;
    }
    for (let tries = 0; tries < 160 && P.flwN < 24; tries++) {
      const s = 0.8 + rnd() * (P.len - 1.6);
      const side = rnd() < 0.5 ? 1 : -1;
      const lat = P.halfW + 0.40 + rnd() * 1.3;
      const c = P.posAt(s), n = P.normalAt(s);
      const x = c[0] + n[0] * side * lat, z = c[1] + n[1] * side * lat;
      if (P.distToRoad(x, z) < P.halfW + 0.30) continue;
      const o = P.flwN * 4;
      P.flwMesh.dataA[o] = x; P.flwMesh.dataA[o + 1] = 0; P.flwMesh.dataA[o + 2] = z;
      P.flwMesh.dataA[o + 3] = 0.9 + rnd() * 0.5;
      P.flwMesh.dataB[o] = rnd() * Math.PI * 2; P.flwMesh.dataB[o + 1] = 1;
      P.flwMesh.dataB[o + 2] = 0; P.flwMesh.dataB[o + 3] = 0.9 + rnd() * 0.2;
      P.flwN++;
      P.flowerPts.push([x, z]);
    }
    P.fernMesh.upload(P.fernN);
    P.flwMesh.upload(P.flwN);

    // --- road-edge scattered stones (spec ①: 路缘散碎石实例): ellipsoid pebble
    // proto (same dims as forest.js pebbleGeo :493-510), instanced wind=0 ---
    function pebbleGeo() {
      const segU = 8, segV = 6, rawPos = [], idx = [];
      for (let v = 0; v <= segV; v++) {
        const phi = (v / segV) * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
        for (let u = 0; u <= segU; u++) {
          const th = (u / segU) * Math.PI * 2;
          rawPos.push(sp * Math.cos(th) * 0.22, cp * 0.10, sp * Math.sin(th) * 0.17);
        }
      }
      const stride = segU + 1;
      for (let v = 0; v < segV; v++) for (let u = 0; u < segU; u++) { const a = v * stride + u, b = a + stride; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const nrm = [];
      for (let i = 0; i < rawPos.length; i += 3) {
        const l = Math.hypot(rawPos[i], rawPos[i + 1], rawPos[i + 2]) || 1;
        nrm.push(rawPos[i] / l, rawPos[i + 1] / l, rawPos[i + 2] / l);
      }
      return kit.expandTpl({ positions: rawPos, normals: nrm, indices: idx });
    }
    const PEB = pebbleGeo();
    const pebCol = new Array(PEB.count * 3).fill(0).map((_, i) => [0.34, 0.33, 0.30][i % 3]);
    P.pebMesh = PV.createInstancedMesh(gl, { positions: PEB.pos, normals: PEB.nor, uvs: null, colors: pebCol }, 96);
    gl.bindVertexArray(P.pebMesh.vao);
    bindAttr(gl, 1, 3, pebCol); // pit #20 re-point
    bindAttr(gl, 2, 3, PEB.nor);
    gl.bindVertexArray(null);
    let pebN = 0;
    for (let i = 0; i < 76; i++) {
      const s = rnd() * P.len;
      const side = i % 2 === 0 ? 1 : -1;
      const lat = P.halfW + 0.12 + rnd() * 0.45;
      const c = P.posAt(s), n = P.normalAt(s);
      const x = c[0] + n[0] * side * lat, z = c[1] + n[1] * side * lat;
      const o = pebN * 4;
      P.pebMesh.dataA[o] = x; P.pebMesh.dataA[o + 1] = 0.02; P.pebMesh.dataA[o + 2] = z;
      P.pebMesh.dataA[o + 3] = 0.5 + rnd() * 0.9;
      P.pebMesh.dataB[o] = rnd() * Math.PI * 2; P.pebMesh.dataB[o + 1] = 1.0;
      P.pebMesh.dataB[o + 2] = 0; P.pebMesh.dataB[o + 3] = 0.85 + rnd() * 0.3;
      pebN++;
    }
    P.pebMesh.upload(pebN);
    P.pebN = pebN;

    // --- far tree wall (horizon depth, forest.js :688-700 lineage): dark cones
    // on a 40-72m ring; keeps the path scene's horizon from going empty ---
    const FW = { pos: [], nor: [], col: [] };
    const FAR = [0.13, 0.20, 0.16];
    const ftrunk = PV.Mesh.getCyl(0.12, 0.20, 1.2, 7);
    const fcone1 = PV.Mesh.getCyl(0.02, 0.85, 0.95, 6);
    const fcone2 = PV.Mesh.getCyl(0.02, 0.65, 0.85, 6);
    for (let w = 0; w < 130; w++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 40 + rnd() * 32;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const s = 1.6 + rnd() * 2.6;
      kit.pushMesh(FW, PV.m4.trs(x, 0.5 * s, z, s, s, s), FAR, ftrunk, rnd);
      kit.pushMesh(FW, PV.m4.trs(x, 1.45 * s, z, s, s, s), FAR, fcone1, rnd);
      kit.pushMesh(FW, PV.m4.trs(x, 2.10 * s, z, s, s, s), FAR, fcone2, rnd);
    }
    P.farCount = FW.pos.length / 3;
    P.farVao = gl.createVertexArray();
    gl.bindVertexArray(P.farVao);
    bindAttr(gl, 0, 3, FW.pos);
    bindAttr(gl, 1, 3, FW.col);
    bindAttr(gl, 2, 3, FW.nor);
    gl.bindVertexArray(null);

    // --- VAO assembly: trunks / cards / AO ---
    P.trunkCount = T.pos.length / 3;
    P.trunkVao = gl.createVertexArray();
    gl.bindVertexArray(P.trunkVao);
    bindAttr(gl, 0, 3, T.pos);
    bindAttr(gl, 1, 3, T.col);
    bindAttr(gl, 2, 3, T.nor);
    gl.bindVertexArray(null);
    P.cardCount = C.pos.length / 3;
    P.cardVao = gl.createVertexArray();
    gl.bindVertexArray(P.cardVao);
    bindAttr(gl, 0, 3, C.pos);
    bindAttr(gl, 1, 3, C.col);
    bindAttr(gl, 2, 3, C.nor);
    bindAttr(gl, 3, 1, C.sway);
    bindAttr(gl, 4, 2, C.uv);
    bindAttr(gl, 5, 2, C.off);
    bindAttr(gl, 6, 1, C.ao);
    gl.bindVertexArray(null);
    P.aoCount = A.pos.length / 3;
    P.aoVao = gl.createVertexArray();
    gl.bindVertexArray(P.aoVao);
    bindAttr(gl, 0, 3, A.pos);
    bindAttr(gl, 1, 3, A.col);
    bindAttr(gl, 2, 3, A.nor);
    bindAttr(gl, 3, 1, A.sway);
    bindAttr(gl, 4, 2, A.uv);
    bindAttr(gl, 5, 2, A.off);
    bindAttr(gl, 6, 1, A.ao);
    gl.bindVertexArray(null);
  };

  P.draw = function (R) {
    // 1) road: gravel texture family + warm dirt tint; FS moss-patch gate fires
    // on the brown vertex color; puddle/fresnel/SSR chain rides uWet (weather)
    R.setModel(PV.m4.ident());
    R.setColor(0.62, 0.50, 0.38);
    R.useTex('gravel', 2.2, 1.1);
    R.bind(P.roadVao);
    R.draw(P.roadCount);
    R.useTex(0);
    // 2) road-edge stones (instanced, wind=0)
    if (P.pebN) R.drawInstanced(P.pebMesh, P.pebN, false);
    // 3) far tree wall
    R.setColor(1, 1, 1);
    R.bind(P.farVao);
    R.draw(P.farCount);
    // 4) trunks (bark family, world-height grain)
    if (P.trunkCount) {
      R.useTexBark('bark');
      R.bind(P.trunkVao);
      R.draw(P.trunkCount);
      R.useTex(0);
    }
    // 5) canopy + shrub cards (leaf atlas alpha-cut, camera-billboard)
    if (P.cardCount && !P.noCanopy) {
      R.useTexCards('leafatlas');
      R.setColor(1, 1, 1);
      R.bind(P.cardVao);
      R.draw(P.cardCount);
      R.useTex(0);
    }
    // 6) contact AO under trees/shrubs (kept off the road by keep-out margins)
    if (P.aoCount) {
      R.useTexAO('ao');
      R.beginBlend();
      R.setAlpha(0.8);
      R.setColor(0, 0, 0);
      R.setModel(PV.m4.ident());
      R.bind(P.aoVao);
      R.draw(P.aoCount);
      R.endBlend();
      R.setAlpha(1);
      R.useTex(0);
    }
    // 7) understory ferns + wildflowers (instanced wind=0, pit #21-free path)
    if (P.fernN) R.drawInstanced(P.fernMesh, P.fernN, false);
    if (P.flwN) R.drawInstanced(P.flwMesh, P.flwN, false);
  };

  // gate audit: keep-out violations must be 0; instance counts == placed counts
  P.audit = function () {
    const vio = [];
    let minTree = 1e9, minShrub = 1e9, minFern = 1e9, minFlw = 1e9;
    for (const t of P.treePts) { const d = P.distToRoad(t[0], t[1]); if (d < minTree) minTree = d; if (d < P.halfW + 1.7 - 1e-6) vio.push(['tree', t[0], t[1], d]); }
    for (const t of P.shrubPts) { const d = P.distToRoad(t[0], t[1]); if (d < minShrub) minShrub = d; if (d < P.halfW + 1.0 - 1e-6) vio.push(['shrub', t[0], t[1], d]); }
    for (let i = 0; i < P.fernN; i++) {
      const d = P.distToRoad(P.fernMesh.dataA[i * 4], P.fernMesh.dataA[i * 4 + 2]);
      if (d < minFern) minFern = d;
      if (d < P.halfW + 0.30 - 1e-6) vio.push(['fern', d]);
    }
    for (let i = 0; i < P.flwN; i++) {
      const d = P.distToRoad(P.flwMesh.dataA[i * 4], P.flwMesh.dataA[i * 4 + 2]);
      if (d < minFlw) minFlw = d;
      if (d < P.halfW + 0.30 - 1e-6) vio.push(['flw', d]);
    }
    return {
      violations: vio,
      counts: { trees: P.treeN, shrubs: P.shrubN, ferns: P.fernN, flowers: P.flwN, pebbles: P.pebN },
      minDist: { tree: +minTree.toFixed(3), shrub: +minShrub.toFixed(3), fern: +minFern.toFixed(3), flw: +minFlw.toFixed(3) },
      roadLen: +P.len.toFixed(2),
    };
  };

  P.info = function () {
    return {
      len: +P.len.toFixed(2),
      roadLen: +P.len.toFixed(2),
      halfW: P.halfW,
      roadY: P.roadY,
      counts: { trees: P.treeN, shrubs: P.shrubN, ferns: P.fernN, flowers: P.flwN, pebbles: P.pebN, cards: P.cardCount, trunks: P.trunkCount },
      audit: P.audit(),
    };
  };
})();