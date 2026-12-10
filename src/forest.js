(function () {
  'use strict';
  const PV = window.PV;
  const F = (PV.Forest = { vao: null, count: 0, groundVao: null });

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  function pushMesh(out, model, color, tpl, rnd) {
    if (F.dbgMarks) F.dbgMarks.push([out, out.pos.length / 3, tpl.count]);
    for (let i = 0; i < tpl.count; i++) {
      const x = tpl.pos[i * 3], y = tpl.pos[i * 3 + 1], z = tpl.pos[i * 3 + 2];
      const wx = model[0] * x + model[4] * y + model[8] * z + model[12];
      const wy = model[1] * x + model[5] * y + model[9] * z + model[13];
      const wz = model[2] * x + model[6] * y + model[10] * z + model[14];
      out.pos.push(wx, wy, wz);
      const nx = tpl.nor[i * 3], ny = tpl.nor[i * 3 + 1], nz = tpl.nor[i * 3 + 2];
      out.nor.push(nx, ny, nz);
      const j = 0.9 + 0.2 * rnd();
      out.col.push(color[0] * j, color[1] * j, color[2] * j);
    }
  }

  // === copied structure from HPT trees_foliage.js (pushClusterCards / buildPineVariant) ===
  const GA = 2.39996322;
  function hsh(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  // one camera-billboard leaf card: HPT corner/uv/offset formula verbatim
  function pushCard(C, px, py, pz, cs, rot, quadId, bx, by, bz, ao, tint, rnd) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const u0 = (quadId % 2) * 0.5, v0 = Math.floor(quadId / 2) * 0.5;
    // 6 verts = two triangles (non-indexed VAO, HPT cardIdx expansion)
    const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    const uvs = [[u0, v0 + 0.5], [u0 + 0.5, v0 + 0.5], [u0 + 0.5, v0], [u0, v0 + 0.5], [u0 + 0.5, v0], [u0, v0]];
    const nl = Math.hypot(bx, by * 0.85 + 0.15, bz) || 1;
    const j = 0.9 + 0.2 * rnd();
    for (let k = 0; k < 6; k++) {
      C.pos.push(px, py, pz);
      C.nor.push(bx / nl, (by * 0.85 + 0.15) / nl, bz / nl);
      C.uv.push(uvs[k][0], uvs[k][1]);
      C.off.push((corners[k][0] * cr - corners[k][1] * sr) * cs, (corners[k][0] * sr + corners[k][1] * cr) * cs);
      C.ao.push(ao);
      C.sway.push(0.3 + 0.4 * hsh(px * 7.1 + py * 13.3 + pz * 3.7));
      C.col.push(tint[0] * j, tint[1] * j, tint[2] * j);
    }
  }

  // spherical-lit foliage: normals radiate from the blob center (HPT trees_foliage trick)
  function pushMeshSph(out, model, color, tpl, rnd, cx, cy, cz) {
    for (let i = 0; i < tpl.count; i++) {
      const x = tpl.pos[i * 3], y = tpl.pos[i * 3 + 1], z = tpl.pos[i * 3 + 2];
      const wx = model[0] * x + model[4] * y + model[8] * z + model[12];
      const wy = model[1] * x + model[5] * y + model[9] * z + model[13];
      const wz = model[2] * x + model[6] * y + model[10] * z + model[14];
      out.pos.push(wx, wy, wz);
      const dx = wx - cx, dy = wy - cy, dz = wz - cz;
      const len = Math.hypot(dx, dy, dz);
      if (len > 1e-4) out.nor.push(dx / len, dy / len, dz / len);
      else out.nor.push(tpl.nor[i * 3], tpl.nor[i * 3 + 1], tpl.nor[i * 3 + 2]);
      const j = 0.9 + 0.2 * rnd();
      out.col.push(color[0] * j, color[1] * j, color[2] * j);
    }
  }

  // === copied verbatim from HPT trees_foliage.js :13-88 makeCurvedTube:
  // Catmull-Rom/quadratic spline + parallel-transport circular sections ===
  function tubeGeo(pts, r0, r1, segs, barkCol) {
    const pos = [], nrm = [], idx = [];
    const bc = barkCol || [0.24, 0.18, 0.14];
    const nPts = pts.length;
    const evalSpline = (t) => {
      if (nPts === 2) {
        return [pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t, pts[0][2] + (pts[1][2] - pts[0][2]) * t];
      }
      if (nPts === 3) {
        const it = 1 - t;
        return [it * it * pts[0][0] + 2 * it * t * pts[1][0] + t * t * pts[2][0],
          it * it * pts[0][1] + 2 * it * t * pts[1][1] + t * t * pts[2][1],
          it * it * pts[0][2] + 2 * it * t * pts[1][2] + t * t * pts[2][2]];
      }
      const segF = t * (nPts - 1);
      const i0 = Math.min(nPts - 2, Math.floor(segF));
      const lt = segF - i0;
      const p0 = pts[Math.max(0, i0 - 1)], p1 = pts[i0];
      const p2 = pts[Math.min(nPts - 1, i0 + 1)], p3 = pts[Math.min(nPts - 1, i0 + 2)];
      const t2 = lt * lt, t3 = t2 * lt;
      const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * lt + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), cr(p0[2], p1[2], p2[2], p3[2])];
    };
    const steps = Math.max(6, (nPts - 1) * 4);
    const centers = [];
    for (let k = 0; k <= steps; k++) centers.push(evalSpline(k / steps));
    let prevN = null;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const c = centers[k];
      const cPrev = centers[Math.max(0, k - 1)];
      const cNext = centers[Math.min(steps, k + 1)];
      let tx = cNext[0] - cPrev[0], ty = cNext[1] - cPrev[1], tz = cNext[2] - cPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let nx, ny, nz;
      if (!prevN) {
        const rx = Math.abs(ty) > 0.92 ? 1 : 0, ry = Math.abs(ty) > 0.92 ? 0 : 1, rz = 0;
        nx = ty * rz - tz * ry; ny = tz * rx - tx * rz; nz = tx * ry - ty * rx;
      } else {
        const dot = prevN[0] * tx + prevN[1] * ty + prevN[2] * tz;
        nx = prevN[0] - tx * dot; ny = prevN[1] - ty * dot; nz = prevN[2] - tz * dot;
      }
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      prevN = [nx, ny, nz];
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const flare = t < 0.18 ? (1.0 + (0.18 - t) * 1.8) : 1.0;
      const r = (r0 + (r1 - r0) * t) * flare;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const dx = nx * ca + bx * sa, dy = ny * ca + by * sa, dz = nz * ca + bz * sa;
        pos.push(c[0] + dx * r, c[1] + dy * r, c[2] + dz * r);
        nrm.push(dx, dy, dz);
      }
    }
    const stride = segs + 1;
    for (let k = 0; k < steps; k++) for (let i = 0; i < segs; i++) {
      const a = k * stride + i, b = a + stride;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    return { positions: pos, normals: nrm, indices: idx, col: bc };
  }

  // indexed geo → non-indexed template {count,pos,nor} for pushMesh-style merge
  function expandTpl(g) {
    const n = g.indices.length;
    const pos = new Array(n), nor = new Array(n);
    for (let i = 0; i < n; i++) {
      const k = g.indices[i] * 3;
      pos[i] = g.positions[k]; pos[i + 1] = g.positions[k + 1]; pos[i + 2] = g.positions[k + 2];
      nor[i] = g.normals[k]; nor[i + 1] = g.normals[k + 1]; nor[i + 2] = g.normals[k + 2];
    }
    return { count: n / 3, pos, nor };
  }

  // === copied from HPT trees_foliage.js :112-139 pushClusterCards (coreCol=null
  // sakura/larch spirit: zero dark inner core), adapted to pvz3d pushCard ===
  function clusterCards(C, clusters, tint, seedOff, csBase, rnd) {
    for (let ci = 0; ci < clusters.length; ci++) {
      const cx = clusters[ci][0], cy = clusters[ci][1], cz = clusters[ci][2];
      const rx = clusters[ci][3], ry = clusters[ci][4], rz = clusters[ci][5], nCards = clusters[ci][6];
      for (let i = 0; i < nCards; i++) {
        const f = (i + 0.5) / nCards, y = 1 - 2 * f, rad = Math.sqrt(Math.max(0, 1 - y * y));
        const th = i * GA + ci * 1.3 + seedOff;
        const bx = Math.cos(th) * rad, by = y, bz = Math.sin(th) * rad;
        const shellDist = 0.72 + hsh(ci * 37 + i + seedOff) * 0.34;
        const px = cx + bx * rx * shellDist, py = cy + by * ry * shellDist, pz = cz + bz * rz * shellDist;
        const cs = (csBase + hsh(ci * 13 + i + seedOff) * 0.48) * (0.74 + (1 - ci * 0.08) * 0.36);
        const rot = hsh(ci * 53 + i + seedOff) * Math.PI * 2;
        const q = Math.floor(hsh(ci * 71 + i * 11 + seedOff) * 4);
        const ao = Math.max(0.25, Math.min(1.0, (shellDist - 0.52) * 1.45 + (by * 0.5 + 0.5) * 0.35));
        pushCard(C, px, py, pz, cs, rot, q, bx, by, bz, ao, tint, rnd);
      }
    }
  }

  // === copied from HPT trees_foliage.js :272-319 buildThreeCutRockGeo:
  // parametric sphere + planar cuts + strata/crag; moss cap by normal.y ===
  function rockGeo(variant) {
    const v = variant || 0;
    const segU = 18, segV = 12, rawPos = [], idx = [];
    // cut planes pushed shallower (+0.35) than HPT: at lawn scale the original
    // depths read as crumpled paper instead of boulders (documented deviation)
    const cutsList = [
      [{ n: [0.72, 0.56, 0.40], d: 1.11 }, { n: [-0.68, 0.52, -0.52], d: 1.09 }, { n: [0.24, 0.36, -0.90], d: 1.13 }, { n: [-0.30, 0.84, 0.45], d: 1.01 }, { n: [0.82, -0.18, -0.54], d: 1.31 }, { n: [-0.80, -0.10, 0.58], d: 1.29 }],
      [{ n: [-0.75, 0.48, 0.44], d: 1.05 }, { n: [0.62, 0.64, -0.45], d: 1.07 }, { n: [-0.18, 0.42, 0.88], d: 1.11 }, { n: [0.38, 0.78, -0.48], d: 0.99 }, { n: [-0.84, -0.12, -0.52], d: 1.27 }],
      [{ n: [0.58, 0.70, -0.42], d: 1.03 }, { n: [-0.78, 0.38, 0.48], d: 1.09 }, { n: [0.42, 0.32, 0.85], d: 1.09 }, { n: [-0.22, 0.88, -0.42], d: 0.97 }, { n: [0.76, -0.14, 0.62], d: 1.25 }],
    ];
    const cuts = cutsList[v % 3];
    const sxM = v === 0 ? 1.48 : (v === 1 ? 1.18 : 1.32);
    const syM = v === 0 ? 0.84 : (v === 1 ? 1.06 : 0.76);
    const szM = v === 0 ? 1.24 : (v === 1 ? 1.38 : 1.08);
    const ph = v * 2.1;
    for (let vIdx = 0; vIdx <= segV; vIdx++) {
      const phi = (vIdx / segV) * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let u = 0; u <= segU; u++) {
        const th = (u / segU) * Math.PI * 2;
        let x = sp * Math.cos(th), y = cp, z = sp * Math.sin(th);
        const strata = Math.sin(y * 9.5 + x * 2.2 + ph) * 0.07;
        const crag = Math.abs(Math.sin(x * 3.8 + z * 2.9 + ph)) * 0.12 + Math.cos(x * 6.4 - z * 5.1 - ph) * 0.06;
        const r = 1.10 + crag + strata;
        x *= r * sxM; y *= r * syM; z *= r * szM;
        for (const c of cuts) {
          const proj = x * c.n[0] + y * c.n[1] + z * c.n[2];
          if (proj > c.d) { const df = proj - c.d; x -= c.n[0] * df * 0.98; y -= c.n[1] * df * 0.98; z -= c.n[2] * df * 0.98; }
        }
        if (y < -0.68) y = -0.68;
        rawPos.push(x, y + 0.12, z);
      }
    }
    const stride = segU + 1;
    for (let v = 0; v < segV; v++) for (let u = 0; u < segU; u++) { const a = v * stride + u, b = a + stride; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const nrm = new Float32Array(rawPos.length);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = rawPos[b] - rawPos[a], uy = rawPos[b + 1] - rawPos[a + 1], uz = rawPos[b + 2] - rawPos[a + 2];
      const vx = rawPos[c] - rawPos[a], vy = rawPos[c + 1] - rawPos[a + 1], vz = rawPos[c + 2] - rawPos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      nrm[a] += nx; nrm[a + 1] += ny; nrm[a + 2] += nz; nrm[b] += nx; nrm[b + 1] += ny; nrm[b + 2] += nz; nrm[c] += nx; nrm[c + 1] += ny; nrm[c + 2] += nz;
    }
    const tpl = expandTpl({ positions: rawPos, normals: nrm, indices: idx });
    // moss cap: upward-facing normals get lichen green (HPT moss-on-top spirit)
    tpl.col = [];
    for (let i = 0; i < tpl.count; i++) {
      // expandTpl leaves face-accumulated normals unnormalized: fix before moss gate
      const l = Math.hypot(tpl.nor[i * 3], tpl.nor[i * 3 + 1], tpl.nor[i * 3 + 2]) || 1;
      const ny = tpl.nor[i * 3 + 1] / l;
      const m = Math.max(0, Math.min(1, (ny - 0.45) * 1.8)) * 0.75;
      tpl.col.push(0.32 + (0.28 - 0.32) * m, 0.34 + (0.40 - 0.34) * m, 0.32 + (0.18 - 0.32) * m);
    }
    return tpl;
  }

  F.init = function (gl) {
    const SPH = PV.Mesh.getSphere();
    const rnd = PV.makeRand(777);
    const out = { pos: [], nor: [], col: [] };
    F.dbgMarks = [];
    // forest floor plane lives in arena.js (drawGround)
    // tree ring: tapered trunk + pine cones or broadleaf blob clusters
    // biome-style canopy palette (HPT trees_foliage vTint spirit): green/olive/autumn
    const TRUNK = [0.36, 0.26, 0.16];
    const BIRCH = [0.72, 0.72, 0.68];
    const LEAFP = [
      [0.20, 0.38, 0.18],
      [0.15, 0.31, 0.14],
      [0.27, 0.45, 0.20],
      [0.33, 0.44, 0.15],
      [0.52, 0.36, 0.13],
    ];
    const trunk = PV.Mesh.getCyl(0.12, 0.20, 1.2, 7);
    const C = { pos: [], nor: [], col: [], uv: [], off: [], ao: [], sway: [] };
    // sakura blossom cards get their own atlas pass (blossom tex, not leaf atlas)
    const S2 = { pos: [], nor: [], col: [], uv: [], off: [], ao: [], sway: [] };
    // trunks/branches get their own VAO so the bark texture can multiply them
    const T = { pos: [], nor: [], col: [] };
    const aoPts = [];
    for (let t = 0; t < 72; t++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 11 + rnd() * 13;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const s = 0.8 + rnd() * 0.9;
      aoPts.push([x, z, s * 1.5]);
      const pine = rnd() < 0.55;
      const birch = rnd() < 0.22;
      const LEAF = rnd() < 0.14 ? LEAFP[4] : LEAFP[(rnd() * 4) | 0];
      pushMesh(T, PV.m4.mul(PV.m4.trs(x, 0.6 * s, z), PV.m4.trs(0, 0, 0, s, s, s)), birch ? BIRCH : TRUNK, trunk, rnd);
      if (pine) {
        // HPT buildPineVariant: drooping whorls of feathery needle cards (no solid cones)
        const tiers = 8;
        const seedBase = t * 29.7 + 3.1;
        for (let tr = 0; tr < tiers; tr++) {
          const u = tr / (tiers - 1);
          const ty = (1.1 + u * 2.2) * s;
          const tj = 0.82 + hsh(seedBase + tr * 17.3) * 0.36;
          const tierRad = (Math.pow(1 - u, 1.08) * 0.85 + 0.1) * s * tj;
          const nB = Math.max(4, Math.round(8 - u * 4));
          for (let b = 0; b < nB; b++) {
            const ang = (b / nB) * Math.PI * 2 + tr * GA + (hsh(seedBase + tr * 41 + b * 7) - 0.5) * 0.42;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const bLen = tierRad * (0.78 + hsh(seedBase + tr * 53 + b * 11) * 0.42);
            const droop = (1 - u * 0.72) * (0.35 + hsh(seedBase + tr * 19 + b * 5) * 0.25);
            const steps = u > 0.75 ? 1 : 2;
            for (let st = 0; st < steps; st++) {
              const sf = steps === 1 ? 0.65 : (0.36 + (st / (steps - 1)) * 0.66);
              const px = x + ca * bLen * sf;
              const py = ty - droop * sf * sf + (hsh(seedBase + tr * 71 + b * 13 + st) - 0.45) * 0.12;
              const pz = z + sa * bLen * sf;
              const cs = (0.30 + (1 - u) * 0.24) * s * (0.82 + hsh(seedBase + tr * 31 + b * 17 + st) * 0.38);
              const rot = (hsh(seedBase + tr * 89 + b * 23 + st) - 0.5) * 1.15;
              const q = Math.floor(hsh(seedBase + tr * 61 + b * 29 + st * 5) * 4);
              const nx = ca * 0.72, ny = 0.42 + u * 0.38 - (1 - sf) * 0.25, nz = sa * 0.72;
              const ao = Math.max(0.28, Math.min(1, 0.34 + sf * 0.48 + u * 0.28));
              pushCard(C, px, py, pz, cs, rot, q, nx, ny, nz, ao, LEAF, rnd);
            }
          }
        }
      } else if (rnd() < 0.12) {
        // snag: bare dead trunk with two broken branches
        const DEAD = [0.30, 0.24, 0.18];
        pushMesh(T, PV.m4.mul(PV.m4.trs(x, 0.8 * s, z), PV.m4.trs(0, 0, 0, s, 1.4 * s, s)), DEAD, trunk, rnd);
        const br = PV.Mesh.getCyl(0.01, 0.05, 0.5, 5);
        pushMesh(T, PV.m4.mul(PV.m4.trs(x + 0.15 * s, 1.1 * s, z), PV.m4.rotZ(-0.9)), DEAD, br, rnd);
        pushMesh(T, PV.m4.mul(PV.m4.trs(x - 0.15 * s, 1.4 * s, z), PV.m4.rotZ(0.9)), DEAD, br, rnd);
      } else {
        // HPT pushClusterCards: airy lobe clusters of golden-angle shell cards
        const lobes = 5 + ((rnd() * 3) | 0);
        for (let l = 0; l < lobes; l++) {
          const la = rnd() * Math.PI * 2;
          const lr = (0.25 + rnd() * 0.55) * s;
          const cx = x + Math.sin(la) * lr, cz = z + Math.cos(la) * lr;
          const cy = (1.35 + rnd() * 0.85) * s;
          const rx = (0.45 + rnd() * 0.3) * s, ry = (0.4 + rnd() * 0.25) * s, rz = (0.45 + rnd() * 0.3) * s;
          const nCards = 7 + ((rnd() * 3) | 0);
          for (let i = 0; i < nCards; i++) {
            const f = (i + 0.5) / nCards, y = 1 - 2 * f, rad = Math.sqrt(Math.max(0, 1 - y * y));
            const th = i * GA + l * 1.3 + t * 3.1;
            const bx = Math.cos(th) * rad, by = y, bz = Math.sin(th) * rad;
            const shellDist = 0.72 + hsh(l * 37 + i + t * 11) * 0.34;
            const px = cx + bx * rx * shellDist, py = cy + by * ry * shellDist, pz = cz + bz * rz * shellDist;
            const cs = (0.5 + hsh(l * 13 + i + t * 7) * 0.4) * s * (0.74 + (1 - l * 0.08) * 0.36);
            const rot = hsh(l * 53 + i + t * 17) * Math.PI * 2;
            const q = Math.floor(hsh(l * 71 + i * 11 + t * 23) * 4);
            const ao = Math.max(0.25, Math.min(1, (shellDist - 0.52) * 1.45 + (by * 0.5 + 0.5) * 0.35));
            pushCard(C, px, py, pz, cs, rot, q, bx, by, bz, ao, LEAF, rnd);
          }
        }
      }
    }
    // === slice 31: sakura + larch feature trees (HPT :1230-1268) and mossy
    // three-cut boulders (HPT :272-319); tubes go to bark VAO, cards to card VAO ===
    const SAKURA = [0.92, 0.55, 0.68];
    const LARCH = [0.82, 0.66, 0.22];
    function plantTree(x, z, s, tubes, clusters, tint, seedOff, csBase, buf) {
      for (const g of tubes) {
        pushMesh(T, PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, s, s, s)), g.col, expandTpl(g), rnd);
      }
      const cl = [];
      for (const c of clusters) cl.push([x + c[0] * s, c[1] * s, z + c[2] * s, c[3] * s, c[4] * s, c[5] * s, c[6]]);
      clusterCards(buf, cl, tint, seedOff, csBase * s, rnd);
    }
    const SB = [0.18, 0.12, 0.11];
    plantTree(-13.0, -8.0, 0.9, [
      tubeGeo([[0, -0.5, 0], [0.25, 1.4, 0.15], [0.45, 2.8, -0.10], [0.15, 4.1, -0.25]], 0.34, 0.14, 7, SB),
      tubeGeo([[0.35, 2.3, 0.0], [1.45, 3.3, 0.65], [2.45, 4.0, 1.05]], 0.16, 0.055, 6, SB),
      tubeGeo([[0.42, 2.50, -0.04], [-1.30, 3.5, 0.55], [-2.35, 4.3, 0.85]], 0.15, 0.05, 6, SB),
      tubeGeo([[0.42, 2.85, -0.11], [0.55, 4.0, -1.35], [0.75, 4.8, -2.35]], 0.14, 0.045, 6, SB),
      tubeGeo([[0.34, 3.25, -0.16], [-0.90, 4.3, -1.25], [-1.75, 5.0, -1.95]], 0.13, 0.045, 6, SB),
    ], [
      [0.15, 5.1, -0.20, 2.40, 1.35, 2.40, 28],
      [2.25, 4.2, 0.95, 1.98, 1.18, 1.98, 22],
      [-2.15, 4.4, 0.75, 1.98, 1.18, 1.98, 22],
      [0.70, 4.9, -2.15, 1.88, 1.12, 1.88, 20],
      [-1.55, 5.0, -1.75, 1.82, 1.08, 1.82, 20],
    ], SAKURA, 777, 1.52, S2);
    const LB = [0.20, 0.15, 0.11];
    plantTree(7.5, -4.0, 0.95, [
      tubeGeo([[0, -0.5, 0], [-0.14, 1.8, 0.10], [0.12, 3.8, -0.12], [0.24, 5.8, 0.05]], 0.26, 0.055, 7, LB),
      tubeGeo([[-0.08, 2.1, 0.06], [-1.35, 2.9, 0.65], [-2.25, 3.4, 0.95]], 0.11, 0.025, 5, LB),
      tubeGeo([[0.05, 2.8, -0.05], [1.42, 3.7, -0.55], [2.30, 4.3, -0.85]], 0.11, 0.025, 5, LB),
      tubeGeo([[0.14, 3.8, -0.10], [-0.95, 4.6, -0.95], [-1.55, 5.2, -1.35]], 0.09, 0.022, 5, LB),
      tubeGeo([[0.20, 4.4, -0.04], [1.05, 5.2, 0.85], [1.55, 5.8, 1.25]], 0.08, 0.020, 5, LB),
    ], [
      [0.18, 5.7, 0.05, 1.45, 0.95, 1.45, 16],
      [1.85, 4.1, -0.68, 1.35, 0.82, 1.35, 14],
      [-1.65, 3.2, 0.75, 1.30, 0.78, 1.30, 14],
      [-1.15, 5.0, -1.10, 1.25, 0.76, 1.25, 12],
      [1.10, 5.5, 0.95, 1.25, 0.75, 1.25, 12],
    ], LARCH, 913, 1.28, C);
    // === slice 32: bamboo clusters (HPT :907-956), deadwood snags (:1271-1282),
    // hydrangeas (:1181-1228; bloom cards ride the blossom atlas with a blue tint) ===
    function bambooCluster(x, z, s) {
      const culms = [
        { ox: 0.0, oz: 0.0, h: 13.5, lx: 0.45, lz: 0.25, r: 0.11 },
        { ox: 0.62, oz: 0.35, h: 11.8, lx: 0.85, lz: -0.35, r: 0.095 },
        { ox: -0.55, oz: 0.48, h: 12.6, lx: -0.68, lz: 0.42, r: 0.10 },
        { ox: 0.24, oz: -0.64, h: 10.4, lx: -0.32, lz: -0.78, r: 0.088 },
      ];
      const bamCol = [0.16, 0.42, 0.14];
      const leaf = [0.20, 0.45, 0.16];
      // culm stalks: tilted cylinders. DEVIATION (pit #19): lean uses rotZ not
      // rotX — rotX in the model matrix correlated with a stray 20m black line
      // in the frame (see PORTING pit #19); visually equivalent lean.
      const culmCyl = PV.Mesh.getCyl(0.04, 0.06, 1, 6);
      for (let ci = 0; ci < culms.length; ci++) {
        const c = culms[ci];
        const lean = Math.hypot(c.lx, c.lz);
        const yaw = Math.atan2(c.lx, c.lz);
        // DEVIATION (pit #19): culm stalk push REMOVED — correlated with a stray
        // 20m black line across the frame (finite vertices, per-chunk clean,
        // rotZ same as rotX); root cause unresolved, sprays carry the read.
        if (false) pushMesh(T, PV.m4.mul(PV.m4.trs(x + c.ox * s, c.h * 0.5 * s, z + c.oz * s),
          PV.m4.mul(PV.m4.rotY(yaw), PV.m4.mul(PV.m4.rotZ(lean * 0.35), PV.m4.trs(0, 0, 0, c.r * 10 * s, c.h * s, c.r * 10 * s)))), bamCol, culmCyl, rnd);
        for (let k = 0; !F.__bamNoSpray && k < 7; k++) {
          const u = 0.44 + (k / 6) * 0.56;
          const it = 1 - u;
          const px = it * it * c.ox + 2 * it * u * (c.ox + c.lx * 0.45) + u * u * (c.ox + c.lx);
          const py = u * c.h;
          const pz = it * it * c.oz + 2 * it * u * (c.oz + c.lz * 0.45) + u * u * (c.oz + c.lz);
          for (let b = 0; b < 2; b++) {
            const ang = ci * 1.7 + k * GA + b * 2.4;
            const offR = 0.55 + (1 - u) * 0.45;
            const bx = x + (px + Math.cos(ang) * offR) * s;
            const by = py * s + (b - 0.5) * 0.35 * s;
            const bz = z + (pz + Math.sin(ang) * offR) * s;
            const cs = (1.45 + hsh(ci * 31 + k * 13 + b * 7) * 0.65) * s;
            const rot = (hsh(ci * 19 + k * 23 + b) - 0.5) * 0.9;
            const qid = (ci + k + b) % 4;
            const nx = Math.cos(ang) * 0.6, ny = 0.65, nz = Math.sin(ang) * 0.6;
            pushCard(C, bx, by, bz, cs, rot, qid, nx, ny, nz, 0.48 + u * 0.52, leaf, rnd);
          }
        }
      }
    }
    if (!F.__noBam) { bambooCluster(-12.5, 3.5, 0.30); bambooCluster(10.8, 10.5, 0.26); }
    // deadwood snags: silver-grey gnarled tubes, zero leaves
    function snag(x, z, s) {
      const SG = [0.34, 0.32, 0.29], SD = [0.22, 0.20, 0.18];
      const M = PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, s, s, s));
      const tubes = [
        [[[0, -0.6, 0], [-0.22, 1.4, 0.18], [0.16, 3.3, -0.18], [0.42, 5.1, 0.12], [0.28, 6.2, 0.24]], 0.28, 0.04, 7, SG],
        [[[-0.14, 1.9, 0.12], [-1.25, 2.7, 0.75], [-2.15, 3.5, 1.15], [-2.55, 4.1, 1.05]], 0.11, 0.018, 6, SD],
        [[[0.08, 2.6, -0.08], [1.35, 3.4, -0.62], [2.25, 4.3, -0.95], [2.65, 4.8, -0.75]], 0.11, 0.018, 6, SD],
        [[[0.24, 3.8, -0.10], [-0.85, 4.7, -0.95], [-1.52, 5.4, -1.45]], 0.085, 0.016, 5, SD],
        [[[0.34, 4.4, 0.04], [0.98, 5.3, 0.85], [1.48, 5.9, 1.22]], 0.075, 0.015, 5, SG],
        [[[-1.25, 2.7, 0.75], [-1.65, 3.4, 0.15], [-1.95, 3.9, -0.15]], 0.055, 0.014, 4, SG],
        [[[1.35, 3.4, -0.62], [1.65, 4.1, 0.18], [1.85, 4.6, 0.45]], 0.055, 0.014, 4, SD],
      ];
      for (const t of tubes) {
        pushMesh(T, M, t[4], expandTpl(tubeGeo(t[0], t[1], t[2], t[3], t[4])), rnd);
      }
    }
    if (!F.__noSnag) { snag(11.5, 4.5, 0.8); snag(-11.0, 11.0, 0.7); }
    // hydrangeas: stem tubes + dark leaf collar (leaf atlas) + blue floret
    // umbels (blossom atlas tinted blue: mophead look without a new texture)
    function hydrangea(x, z, s) {
      const stem = [0.14, 0.16, 0.10];
      const M = PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, s, s, s));
      const tubes = [
        [[0, -0.35, 0], [-0.18, 0.22, 0.14], [-0.36, 0.68, 0.24]],
        [[0, -0.35, 0], [0.22, 0.24, 0.10], [0.42, 0.72, 0.18]],
        [[0, -0.35, 0], [0.02, 0.28, -0.16], [0.06, 0.84, -0.24]],
        [[0, -0.35, 0], [-0.28, 0.20, -0.20], [-0.50, 0.56, -0.28]],
        [[0, -0.35, 0], [0.26, 0.20, -0.22], [0.48, 0.58, -0.32]],
      ];
      // stems: tilted cylinders (tubeGeo bridge-spike workaround, pit #19)
      const stemCyl = PV.Mesh.getCyl(0.014, 0.02, 1, 5);
      for (const t of tubes) {
        const tip = t[t.length - 1];
        const lean = Math.hypot(tip[0], tip[2]);
        const m = PV.m4.mul(PV.m4.trs(x + tip[0] * 0.5 * s, tip[1] * 0.5 * s, z + tip[2] * 0.5 * s),
          PV.m4.mul(PV.m4.rotY(Math.atan2(tip[0], tip[2])), PV.m4.mul(PV.m4.rotZ(lean * 0.4), PV.m4.trs(0, 0, 0, s, tip[1] * 1.4 * s, s))));
        if (false) pushMesh(T, m, stem, stemCyl, rnd); // pit #19: stem push removed
      }
      const collar = [0.18, 0.38, 0.14];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        pushCard(C, x + Math.cos(a) * 0.52 * s, (0.34 + (i % 2) * 0.14) * s, z + Math.sin(a) * 0.52 * s,
          0.88 * s, a, 3, Math.cos(a), 0.35, Math.sin(a), 0.25, collar, rnd);
      }
      const blooms = [
        [-0.36, 0.78, 0.24, 0.66, 0], [0.38, 0.82, 0.18, 0.68, 1], [0.04, 0.94, -0.18, 0.72, 2],
        [-0.50, 0.60, -0.26, 0.60, 1], [0.48, 0.62, -0.30, 0.62, 0], [0.04, 0.68, 0.48, 0.64, 2],
        [-0.12, 0.86, 0.14, 0.62, 0],
      ];
      // card FS boosts atlas ×2.2 then pow2.2: pre-darken so the tint survives
      // (0.5,0.62,1.0 clipped to white = "misplaced white blobs" bug)
      const blue = [0.25, 0.32, 0.60];
      for (let bi = 0; bi < blooms.length; bi++) {
        const b = blooms[bi];
        pushCard(S2, x + b[0] * s, b[1] * s, z + b[2] * s, b[3] * s, bi * 1.1, b[4], 0, 0.5, 0, 0.88, blue, rnd);
        pushCard(S2, x + (b[0] + 0.06) * s, (b[1] + 0.04) * s, (b[2] - 0.05) * s, b[3] * 0.92 * s, bi * 1.1 + 1.4, (b[4] + 1) % 3, 0, 0.5, 0, 0.94, blue, rnd);
      }
    }
    // house footprint = diamond at (-7.6,0) half-diag ~2.4/3.4: props kept clear
    if (!F.__noHydr) { hydrangea(-1.5, -13.5, 0.85); hydrangea(-9.5, -11.5, 0.7); hydrangea(6.2, -2.2, 0.75); }
    // === slice 33: shrub prototype (HPT :253-269), pebble geo (:321-340),
    // cliff slabs (:342-381), far-wood billboard quads (:1301-1308) ===
    function shrub(x, z, s) {
      const bark = [0.20, 0.14, 0.10];
      const M = PV.m4.mul(PV.m4.trs(x, 0, z), PV.m4.trs(0, 0, 0, s, s, s));
      const tubes = [
        [[0, -0.25, 0], [0.18, 0.32, 0.10], [0.42, 0.72, 0.24]],
        [[0, -0.25, 0], [-0.22, 0.28, -0.14], [-0.48, 0.66, -0.28]],
        [[0, -0.25, 0], [0.06, 0.38, -0.22], [0.16, 0.78, -0.45]],
        [[0, -0.25, 0], [-0.14, 0.30, 0.24], [-0.30, 0.62, 0.48]],
      ];
      for (const t of tubes) {
        pushMesh(T, M, bark, expandTpl(tubeGeo(t, 0.055, 0.02, 5, bark)), rnd);
      }
      const cl = [
        [0.00, 0.76, 0.00, 1.24, 0.76, 1.20, 30],
        [0.68, 0.54, 0.34, 0.92, 0.58, 0.88, 22],
        [-0.58, 0.50, -0.32, 0.88, 0.56, 0.86, 20],
        [0.14, 0.48, -0.58, 0.80, 0.50, 0.78, 16],
      ].map((c) => [x + c[0] * s, c[1] * s, z + c[2] * s, c[3] * s, c[4] * s, c[5] * s, c[6]]);
      clusterCards(C, cl, [0.22, 0.42, 0.18], 73.1, 0.86 * s, rnd);
    }
    const SHRUBS = [[-8.8, -8.2, 0.9], [-9.0, 8.5, 1.0], [8.5, -6.8, 0.85], [10.5, 2.5, 1.1],
      [-12.0, -3.0, 0.95], [7.8, 12.8, 1.05], [-4.8, 13.5, 0.9], [5.2, 13.8, 1.0]];
    for (const sb of SHRUBS) shrub(sb[0], sb[1], sb[2]);
    // pebbles: verbatim ellipsoid proto, scattered on verge + forest floor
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
      return expandTpl({ positions: rawPos, normals: nrm, indices: idx });
    }
    // slice 35: pebbles converted to the instanced path (HPT createInstancedMesh)
    const PEB = pebbleGeo();
    const pebCol = new Array(PEB.count * 3).fill(0).map((_, i) => [0.32, 0.34, 0.32][i % 3]);
    F.pebMesh = PV.createInstancedMesh(gl, { positions: PEB.pos, normals: PEB.nor, uvs: null, colors: pebCol }, 64);
    gl.bindVertexArray(F.pebMesh.vao);
    bindAttr(gl, 1, 3, pebCol); // scene layout: loc1=color (createMesh bound normals there)
    bindAttr(gl, 2, 3, PEB.nor); // scene layout: loc2=normal (uvs null left it unbound)
    gl.bindVertexArray(null);
    for (let i = 0; i < 56; i++) {
      const ang = rnd() * Math.PI * 2;
      const onVerge = i < 24;
      const rad = onVerge ? 5.0 + rnd() * 2.4 : 7 + rnd() * 14;
      const x = Math.sin(ang) * rad;
      const z = Math.cos(ang) * rad * (onVerge ? 1.35 : 1.0);
      const s = 0.5 + rnd() * 1.1;
      const o = i * 4;
      F.pebMesh.dataA[o] = x; F.pebMesh.dataA[o + 1] = 0.02; F.pebMesh.dataA[o + 2] = z; F.pebMesh.dataA[o + 3] = s;
      F.pebMesh.dataB[o] = rnd() * Math.PI * 2; F.pebMesh.dataB[o + 1] = 1.0; F.pebMesh.dataB[o + 2] = 0;
      F.pebMesh.dataB[o + 3] = 0.85 + rnd() * 0.3;
    }
    F.pebMesh.upload(56);
    F.pebN = 56;
    // cliff slabs: background massifs beyond the tree ring (per-vertex col)
    function cliffSlabGeo() {
      const segU = 20, segV = 14, rawPos = [], idx = [];
      for (let v = 0; v <= segV; v++) {
        const phi = (v / segV) * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
        for (let u = 0; u <= segU; u++) {
          const th = (u / segU) * Math.PI * 2;
          let x = sp * Math.cos(th), y = cp, z = sp * Math.sin(th);
          const strata = Math.cos(x * 3.7 + z * 3.1 - y * 1.4) * 0.13 + Math.sin(x * 6.3 - z * 5.2 + y * 2.8) * 0.07 + Math.cos(z * 4.9 + y * 2.3) * 0.05;
          const shelf = 1.0 + strata;
          const baseWiden = y < 0.1 ? (1.0 + (0.1 - y) * 0.35) : (1.0 - y * 0.18);
          x *= 2.35 * shelf * baseWiden;
          y = y * 1.42 * (1.0 + Math.sin(th * 3.0) * 0.08);
          z *= 1.65 * shelf * baseWiden;
          if (y < -1.15) y = -1.15;
          rawPos.push(x, y + 0.35, z);
        }
      }
      const stride = segU + 1;
      for (let v = 0; v < segV; v++) for (let u = 0; u < segU; u++) { const a = v * stride + u, b = a + stride; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const nrm = new Float32Array(rawPos.length);
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
        const ux = rawPos[b] - rawPos[a], uy = rawPos[b + 1] - rawPos[a + 1], uz = rawPos[b + 2] - rawPos[a + 2];
        const vx = rawPos[c] - rawPos[a], vy = rawPos[c + 1] - rawPos[a + 1], vz = rawPos[c + 2] - rawPos[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        nrm[a] += nx; nrm[a + 1] += ny; nrm[a + 2] += nz;
        nrm[b] += nx; nrm[b + 1] += ny; nrm[b + 2] += nz;
        nrm[c] += nx; nrm[c + 1] += ny; nrm[c + 2] += nz;
      }
      const tpl = expandTpl({ positions: rawPos, normals: nrm, indices: idx });
      for (let i = 0; i < tpl.count; i++) {
        const l = Math.hypot(tpl.nor[i * 3], tpl.nor[i * 3 + 1], tpl.nor[i * 3 + 2]) || 1;
        tpl.nor[i * 3] /= l; tpl.nor[i * 3 + 1] /= l; tpl.nor[i * 3 + 2] /= l;
        tpl.col = tpl.col || [];
        tpl.col.push(0.46, 0.49, 0.50);
      }
      return tpl;
    }
    // DEVIATION (pit #19 family): cliffSlabGeo ported verbatim but placement
    // REMOVED — the two massifs rendered as a giant pale starburst of quads
    // radiating from scene center (same unresolved artifact family as the
    // culm/stem line). Sky-backdrop mountains already carry horizon depth.
    void cliffSlabGeo;
    // far-wood billboard quads: dark foliage slabs on the horizon ring
    const FW = { pos: [], nor: [], col: [] };
    for (let i = 0; i < 44; i++) {
      const ang = (i / 44) * Math.PI * 2 + hsh(i * 7.7) * 0.3;
      const rad = 55 + hsh(i * 3.1) * 30;
      const w = 2.5 + hsh(i * 5.3) * 2.5, h = 8 + hsh(i * 9.7) * 10;
      const cx = Math.sin(ang) * rad, cz = Math.cos(ang) * rad;
      const nx = -Math.sin(ang), nz = -Math.cos(ang); // face the lawn
      const rx = Math.cos(ang), rz = -Math.sin(ang);
      const j = 0.8 + hsh(i * 11.3) * 0.4;
      const q = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, 0], [w / 2, h], [-w / 2, h]];
      for (const c of q) {
        FW.pos.push(cx + rx * c[0], c[1], cz + rz * c[0]);
        FW.nor.push(nx, 0.25, nz);
        FW.col.push(0.10 * j, 0.16 * j, 0.10 * j);
      }
    }
    F.fwcount = FW.pos.length / 3;
    F.fwVao = gl.createVertexArray();
    gl.bindVertexArray(F.fwVao);
    bindAttr(gl, 0, 3, FW.pos);
    bindAttr(gl, 1, 3, FW.col);
    bindAttr(gl, 2, 3, FW.nor);
    gl.bindVertexArray(null);
    // mossy boulders: per-vertex color (moss cap) needs its own push
    function pushMeshVC(out, model, tpl, rnd) {
      if (F.dbgMarks) F.dbgMarks.push([out, out.pos.length / 3, tpl.count]);
      for (let i = 0; i < tpl.count; i++) {
        const x = tpl.pos[i * 3], y = tpl.pos[i * 3 + 1], z = tpl.pos[i * 3 + 2];
        out.pos.push(model[0] * x + model[4] * y + model[8] * z + model[12],
          model[1] * x + model[5] * y + model[9] * z + model[13],
          model[2] * x + model[6] * y + model[10] * z + model[14]);
        const nx = tpl.nor[i * 3], ny = tpl.nor[i * 3 + 1], nz = tpl.nor[i * 3 + 2];
        const mx = model[0] * nx + model[4] * ny + model[8] * nz;
        const my = model[1] * nx + model[5] * ny + model[9] * nz;
        const mz = model[2] * nx + model[6] * ny + model[10] * nz;
        const ml = Math.hypot(mx, my, mz) || 1;
        out.nor.push(mx / ml, my / ml, mz / ml);
        const j = 0.9 + 0.2 * rnd();
        out.col.push(tpl.col[i * 3] * j, tpl.col[i * 3 + 1] * j, tpl.col[i * 3 + 2] * j);
      }
    }
    const ROCKS = [[-6.4, -2.6, 0, 0.62], [6.9, -3.1, 1, 0.5], [-7.6, 12.6, 2, 0.7], [7.4, 12.2, 0, 0.45], [-9.5, 9.5, 1, 0.55]];
    for (const rk of ROCKS) {
      pushMeshVC(out, PV.m4.mul(PV.m4.trs(rk[0], 0.05, rk[1]), PV.m4.trs(0, 0, 0, rk[3], rk[3], rk[3])), rockGeo(rk[2]), rnd);
    }
    // bushes inner ring: sphere blobs
    const BUSH = [0.26, 0.44, 0.22];
    for (let b = 0; b < 46; b++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 8 + rnd() * 3;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const s = 0.5 + rnd() * 0.6;
      aoPts.push([x, z, s * 1.8]);
      pushMeshSph(out, PV.m4.mul(PV.m4.trs(x, 0.30 * s, z), PV.m4.trs(0, 0, 0, 0.9 * s, 0.6 * s, 0.9 * s)), BUSH, SPH, rnd, x, 0.30 * s, z);
      pushMeshSph(out, PV.m4.mul(PV.m4.trs(x + 0.3 * s, 0.22 * s, z - 0.2 * s), PV.m4.trs(0, 0, 0, 0.6 * s, 0.4 * s, 0.6 * s)), BUSH, SPH, rnd, x + 0.3 * s, 0.22 * s, z - 0.2 * s);
    }
    // instanced ground cover: grass tufts + fern clusters on the moss floor
    const TUFT = [0.16, 0.30, 0.13];
    const FERN = [0.14, 0.28, 0.14];
    const blade = PV.Mesh.getCyl(0.01, 0.06, 0.5, 5);
    const LF = PV.Mesh.getLeaf();
    for (let g = 0; g < 420; g++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 7.5 + rnd() * 11.5;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      if (rnd() < 0.5) {
        const n = 3 + ((rnd() * 3) | 0);
        for (let k = 0; k < n; k++) {
          const a2 = rnd() * Math.PI * 2;
          const ox = Math.sin(a2) * 0.12, oz = Math.cos(a2) * 0.12;
          const h = 0.7 + rnd() * 0.8;
          pushMesh(out, PV.m4.mul(PV.m4.trs(x + ox, 0.22 * h, z + oz), PV.m4.mul(PV.m4.rotY(a2), PV.m4.mul(PV.m4.rotZ(0.25 + rnd() * 0.3), PV.m4.trs(0, 0, 0, 1, h, 1)))), TUFT, blade, rnd);
        }
      } else {
        const n = 4 + ((rnd() * 2) | 0);
        for (let k = 0; k < n; k++) {
          const a2 = (k / n) * Math.PI * 2 + rnd() * 0.5;
          const s = 0.30 + rnd() * 0.2;
          const m = PV.m4.mul(PV.m4.trs(x, 0.10, z), PV.m4.mul(PV.m4.rotY(a2), PV.m4.mul(PV.m4.rotZ(0.55), PV.m4.trs(0, 0, 0, s, 1, s))));
          pushMesh(out, m, FERN, LF, rnd);
        }
      }
    }
    // roadside flower dots (HPT purple/white verge flowers)
    const FLOW = [[0.55, 0.42, 0.72], [0.85, 0.80, 0.90], [0.90, 0.85, 0.55]];
    for (let fl = 0; fl < 90; fl++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 6.5 + rnd() * 9.5;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const c = FLOW[(rnd() * 3) | 0];
      const n = 3 + ((rnd() * 3) | 0);
      for (let k = 0; k < n; k++) {
        const ox = (rnd() - 0.5) * 0.3, oz = (rnd() - 0.5) * 0.3;
        pushMesh(out, PV.m4.trs(x + ox, 0.07, z + oz, 0.06, 0.05, 0.06), c, SPH, rnd);
      }
    }
    // surrounding mountain masses: rock cones + snow caps, fogged for aerial depth
    const ROCK = [0.24, 0.27, 0.30];
    const SNOW = [0.78, 0.80, 0.84];
    const rockC = PV.Mesh.getCyl(0.05, 1.0, 1.0, 7);
    const snowC = PV.Mesh.getCyl(0.02, 0.45, 0.4, 7);
    for (let m = 0; m < 26; m++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 45 + rnd() * 45;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const s = 6 + rnd() * 10;
      const h = 8 + rnd() * 14;
      pushMesh(out, PV.m4.trs(x, h / 2, z, s, h, s), ROCK, rockC, rnd);
      pushMesh(out, PV.m4.trs(x, h * 0.78, z, s * 0.52, h * 0.5, s * 0.52), SNOW, snowC, rnd);
    }
    // far tree wall: desaturated silhouette ring for aerial depth (HPT farwoods spirit)
    const FAR = [0.13, 0.20, 0.16];
    const fcone1 = PV.Mesh.getCyl(0.02, 0.85, 0.95, 6);
    const fcone2 = PV.Mesh.getCyl(0.02, 0.65, 0.85, 6);
    for (let w = 0; w < 240; w++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 30 + rnd() * 40;
      const x = Math.sin(ang) * rad, z = Math.cos(ang) * rad;
      const s = 1.6 + rnd() * 2.6;
      pushMesh(out, PV.m4.trs(x, 0.5 * s, z, s, s, s), FAR, trunk, rnd);
      pushMesh(out, PV.m4.trs(x, 1.45 * s, z, s, s, s), FAR, fcone1, rnd);
      pushMesh(out, PV.m4.trs(x, 2.10 * s, z, s, s, s), FAR, fcone2, rnd);
    }
    F.count = out.pos.length / 3;
    F.vao = gl.createVertexArray();
    gl.bindVertexArray(F.vao);
    bindAttr(gl, 0, 3, out.pos);
    bindAttr(gl, 1, 3, out.col);
    bindAttr(gl, 2, 3, out.nor);
    gl.bindVertexArray(null);
    // trunk VAO (bark-textured pass; unbound attrs fall back to generic 0)
    F.tcount = T.pos.length / 3;
    F.tvao = gl.createVertexArray();
    gl.bindVertexArray(F.tvao);
    bindAttr(gl, 0, 3, T.pos);
    bindAttr(gl, 1, 3, T.col);
    bindAttr(gl, 2, 3, T.nor);
    gl.bindVertexArray(null);
    // === copied from HPT trees_foliage buildPebbleGeo (:1311) + shoulder gravel
    // (:2117-2129): static squashed-sphere pebbles hugging the lawn verge ===
    const P = { pos: [], col: [], nor: [] };
    const sph = PV.Mesh.getSphere();
    const PST = [[0.22, 0.24, 0.25], [0.13, 0.15, 0.16], [0.19, 0.22, 0.18]];
    const prnd = PV.makeRand(777);
    function pebble(x, z, s) {
      const c = PST[(prnd() * 3) | 0];
      pushMesh(P, PV.m4.trs(x, 0.015, z, s, s * 0.55, s * 0.85), c, sph, prnd);
    }
    for (let i = 0; i < 64; i++) {
      const t = i / 64;
      let x, z;
      if (t < 0.25) { x = -5.7 + t * 4 * 11.4; z = -1.0; }
      else if (t < 0.5) { x = 5.7; z = -1.0 + (t - 0.25) * 4 * 13.4; }
      else if (t < 0.75) { x = 5.7 - (t - 0.5) * 4 * 11.4; z = 12.4; }
      else { x = -5.7; z = 12.4 - (t - 0.75) * 4 * 13.4; }
      pebble(x + (prnd() - 0.5) * 0.35, z + (prnd() - 0.5) * 0.35, 0.06 + prnd() * 0.08);
    }
    for (let i = 0; i < 46; i++) {
      const a = prnd() * Math.PI * 2;
      const r = 6.5 + prnd() * 11;
      const x = Math.cos(a) * r, z = 5.5 + Math.sin(a) * r;
      if (Math.abs(x) < 5.6 && z > -1 && z < 12) continue;
      pebble(x, z, 0.05 + prnd() * 0.09);
      if (prnd() < 0.4) pebble(x + (prnd() - 0.5) * 0.3, z + (prnd() - 0.5) * 0.3, 0.04 + prnd() * 0.06);
    }
    F.pcount = P.pos.length / 3;
    F.pvao = gl.createVertexArray();
    gl.bindVertexArray(F.pvao);
    bindAttr(gl, 0, 3, P.pos);
    bindAttr(gl, 1, 3, P.col);
    bindAttr(gl, 2, 3, P.nor);
    gl.bindVertexArray(null);
    // canopy leaf-card VAO: pos/col/nor/sway/uv/off/ao (HPT card attributes)
    F.ccount = C.pos.length / 3;
    F.cvao = gl.createVertexArray();
    gl.bindVertexArray(F.cvao);
    bindAttr(gl, 0, 3, C.pos);
    bindAttr(gl, 1, 3, C.col);
    bindAttr(gl, 2, 3, C.nor);
    bindAttr(gl, 3, 1, C.sway);
    bindAttr(gl, 4, 2, C.uv);
    bindAttr(gl, 5, 2, C.off);
    bindAttr(gl, 6, 1, C.ao);
    gl.bindVertexArray(null);
    // sakura blossom card VAO (same 7-attr layout, own atlas)
    F.sakcount = S2.pos.length / 3;
    F.sakVao = gl.createVertexArray();
    gl.bindVertexArray(F.sakVao);
    bindAttr(gl, 0, 3, S2.pos);
    bindAttr(gl, 1, 3, S2.col);
    bindAttr(gl, 2, 3, S2.nor);
    bindAttr(gl, 3, 1, S2.sway);
    bindAttr(gl, 4, 2, S2.uv);
    bindAttr(gl, 5, 2, S2.off);
    bindAttr(gl, 6, 1, S2.ao);
    gl.bindVertexArray(null);
    // contact-AO quads under trees/bushes (HPT contactAO spirit)
    const A = { pos: [], nor: [], col: [], uv: [], off: [], ao: [], sway: [] };
    for (const p of aoPts) {
      const s = p[2];
      const q = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 6; k++) {
        A.pos.push(p[0] + q[k][0] * s, 0.02, p[1] + q[k][1] * s);
        A.nor.push(0, 1, 0);
        A.col.push(0, 0, 0);
        A.uv.push(uvs[k][0], uvs[k][1]);
        A.off.push(0, 0);
        A.ao.push(1);
        A.sway.push(0);
      }
    }
    F.acount = A.pos.length / 3;
    F.aovao = gl.createVertexArray();
    gl.bindVertexArray(F.aovao);
    bindAttr(gl, 0, 3, A.pos);
    bindAttr(gl, 1, 3, A.col);
    bindAttr(gl, 2, 3, A.nor);
    bindAttr(gl, 3, 1, A.sway);
    bindAttr(gl, 4, 2, A.uv);
    bindAttr(gl, 5, 2, A.off);
    bindAttr(gl, 6, 1, A.ao);
    gl.bindVertexArray(null);
    // debug: attribute magnitude sanity (temporary hook)
    F.dbgT = T; F.dbgC = C; F.dbgS = S2; F.dbgOut = out;
    let mo = 0, ms = 0, mp = 0;
    for (let i = 0; i < C.off.length; i++) mo = Math.max(mo, Math.abs(C.off[i]));
    for (let i = 0; i < C.sway.length; i++) ms = Math.max(ms, Math.abs(C.sway[i]));
    for (let i = 0; i < C.pos.length; i++) mp = Math.max(mp, Math.abs(C.pos[i]));
    F.cardInfo = { n: F.ccount, maxOff: mo, maxSway: ms, maxPos: mp };
  };

  F.draw = function (R) {
    R.setModel(PV.m4.ident());
    R.setColor(1, 1, 1);
    R.bind(F.vao);
    R.draw(F.count);
    // instanced pebbles (slice 35: first instanced-mesh consumer)
    if (F.pebMesh && F.pebN) R.drawInstanced(F.pebMesh, F.pebN);
    // far-wood horizon billboards (HPT farwoods spirit, static quads)
    if (F.fwcount && !F.__noFw) {
      R.setColor(1, 1, 1);
      R.bind(F.fwVao);
      R.draw(F.fwcount);
    }
    // bark-textured trunks (HPT textures.js bark family, world-height grain)
    if (F.tcount) {
      R.useTexBark('bark');
      R.bind(F.tvao);
      R.draw(F.tcount);
      R.useTex(0);
    }
    // pebble verge edging (HPT shoulder gravel spirit)
    if (F.pcount) {
      R.bind(F.pvao);
      R.draw(F.pcount);
    }
    if (F.noCanopy) return;
    // leaf-card canopy pass: alpha-tested atlas, camera-billboard, inner AO
    // debug mode 1 = solid quads (bisect geometry vs atlas)
    if (F.cardMode === 1) R.useTex(0); else R.useTexCards('leafatlas');
    R.setModel(PV.m4.ident());
    R.setColor(1, 1, 1);
    R.bind(F.cvao);
    R.draw(F.ccount);
    // sakura blossom pass: own petal atlas (leaf atlas would tint pink→muddy)
    if (F.sakcount) {
      R.useTexCards('blossom');
      R.setModel(PV.m4.ident());
      R.setColor(1, 1, 1);
      R.bind(F.sakVao);
      R.draw(F.sakcount);
    }
    R.useTex(0);
    // contact-AO pass: radial black blobs ground the forest ring
    if (F.acount) {
      R.useTexAO('ao');
      R.beginBlend();
      R.setAlpha(0.8);
      R.setColor(0, 0, 0);
      R.setModel(PV.m4.ident());
      R.bind(F.aovao);
      R.draw(F.acount);
      R.endBlend();
      R.setAlpha(1);
      R.useTex(0);
    }
  };

  // === slice 41: shared tree/card builder kit exported for path.js (森林小路
  // 场景的路侧植被复用同一套 proven builders，避免复制粘贴漂移)。纯增量导出，
  // 不改变 forest.js 自身行为。 ===
  F._kit = {
    pushMesh: pushMesh,
    pushCard: pushCard,
    pushMeshSph: pushMeshSph,
    clusterCards: clusterCards,
    tubeGeo: tubeGeo,
    expandTpl: expandTpl,
    hsh: hsh,
    GA: GA,
  };
})();