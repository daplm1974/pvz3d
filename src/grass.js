(function () {
  'use strict';
  const PV = window.PV;
  const G = (PV.Grass = { vao: null, count: 0 });

  function bindAttr(gl, loc, size, arr) {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  // arched wide blade (HPT blades_flowers: 6 arched blades, fuller silhouette):
  // base quad + mid quad bent toward the tip, sway weight grows with height
  function blade(out, x, z, h, w, tx, tz, color) {
    const mx = x + tx * 0.35, mz = z + tz * 0.35, my = h * 0.55;
    const mw = w * 0.75;
    const tipx = x + tx, tipz = z + tz;
    // base tri pair
    out.pos.push(x - w, 0, z, x + w, 0, z, mx - mw, my, mz);
    out.pos.push(x + w, 0, z, mx + mw, my, mz, mx - mw, my, mz);
    // mid tri pair to tip
    out.pos.push(mx - mw, my, mz, mx + mw, my, mz, tipx, h, tipz);
    out.sw.push(0, 0, 0.45, 0, 0, 0.45, 0.45, 0.45, 1);
    for (let i = 0; i < 9; i++) { out.nor.push(0, 1, 0); out.col.push(color[0], color[1], color[2]); }
  }

  // leaf rosette around a flower (HPT addLeafBlade spirit)
  function rosette(out, x, z, a0, color) {
    for (let li = 0; li < 5; li++) {
      const a = a0 + (li / 5) * Math.PI * 2;
      const len = 0.16 + (li % 2) * 0.06;
      const h = 0.07 + (li % 3) * 0.02;
      blade(out, x + Math.cos(a) * 0.05, z + Math.sin(a) * 0.05, h, 0.022,
        Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.5, color);
    }
  }

  // === copied from HPT blades_flowers species diversity (:3, :53-89, :184-207):
  // 4 bloom forms — daisy star / bell cup / spike lupine / spider lily ===
  function flowerSpecies(out, x, z, sp, a0, tpl, pushTpl, rnd) {
    if (sp === 0) {
      // daisy: 8-petal star + yellow disc
      for (let i = 0; i < 8; i++) {
        const a = a0 + (i / 8) * Math.PI * 2;
        blade(out, x + Math.cos(a) * 0.03, z + Math.sin(a) * 0.03, 0.045, 0.014,
          Math.cos(a) * 0.07, Math.sin(a) * 0.07, [0.93, 0.93, 0.88]);
      }
      pushTpl(tpl, x, 0.115, z, 0.55, [0.95, 0.78, 0.2]);
    } else if (sp === 1) {
      // bell cup: 3 petals arching inward over the center (crimson tulip)
      for (let i = 0; i < 3; i++) {
        const a = a0 + (i / 3) * Math.PI * 2;
        blade(out, x + Math.cos(a) * 0.05, z + Math.sin(a) * 0.05, 0.10, 0.026,
          -Math.cos(a) * 0.05, -Math.sin(a) * 0.05, [0.75, 0.12, 0.18]);
      }
    } else if (sp === 2) {
      // spike lupine: stacked shrinking rings + tip petal (blue-purple)
      for (let k = 0; k < 3; k++) {
        const rr = 0.05 - k * 0.014;
        for (let i = 0; i < 4; i++) {
          const a = a0 + (i / 4) * Math.PI * 2 + k * 0.4;
          blade(out, x + Math.cos(a) * rr, z + Math.sin(a) * rr, 0.05, 0.016,
            Math.cos(a) * 0.03, Math.sin(a) * 0.03, [0.45, 0.35, 0.75]);
        }
      }
      blade(out, x, z, 0.16, 0.014, 0.01, 0.01, [0.55, 0.45, 0.85]);
    } else {
      // spider lily (HPT :184): 6 radiating curved scarlet petals + fine stamens
      for (let i = 0; i < 6; i++) {
        const a = a0 + (i / 6) * Math.PI * 2;
        blade(out, x + Math.cos(a) * 0.03, z + Math.sin(a) * 0.03, 0.10, 0.012,
          Math.cos(a) * 0.12, Math.sin(a) * 0.12, [0.85, 0.2, 0.15]);
      }
      for (let i = 0; i < 4; i++) {
        const a = a0 + (i / 4) * Math.PI * 2 + 0.3;
        blade(out, x, z, 0.19, 0.004, Math.cos(a) * 0.06, Math.sin(a) * 0.06, [0.95, 0.9, 0.8]);
      }
    }
  }

  G.init = function (gl) {
    const g = PV.GRID;
    const rnd = PV.makeRand(4242);
    const out = { pos: [], nor: [], col: [], sw: [] };
    const flw = PV.Mesh.getCyl(0.0, 0.05, 0.10, 5);
    const FPAL = [[0.95, 0.75, 0.25], [0.90, 0.40, 0.50], [0.95, 0.95, 0.90]];
    function pushTpl(tpl, x, y, z, s, c) {
      for (let i = 0; i < tpl.count; i++) {
        out.pos.push(x + tpl.pos[i * 3] * s, y + tpl.pos[i * 3 + 1] * s, z + tpl.pos[i * 3 + 2] * s);
        out.nor.push(tpl.nor[i * 3], tpl.nor[i * 3 + 1], tpl.nor[i * 3 + 2]);
        out.col.push(c[0], c[1], c[2]);
        out.sw.push(0);
      }
    }
    // === copied from HPT blades_flowers buildLeafScatterGeo (:159-182):
    // fallen-leaf litter clusters (4-vert diamond quads, autumn browns) ===
    const LPAL = [[0.34, 0.19, 0.07], [0.42, 0.24, 0.08], [0.26, 0.16, 0.06], [0.38, 0.26, 0.09], [0.55, 0.30, 0.08]];
    function leafQuad(out, x, z, a, s, c) {
      const ca = Math.cos(a), sa = Math.sin(a);
      const pts = [[-s, 0.03, 0], [0, 0.04, -s * 0.6], [s, 0.03, 0], [0, 0.04, s * 0.6]];
      const order = [0, 1, 2, 0, 2, 3];
      for (const oi of order) {
        const p = pts[oi];
        out.pos.push(x + p[0] * ca - p[2] * sa, p[1], z + p[0] * sa + p[2] * ca);
        out.nor.push(0, 1, 0);
        out.col.push(c[0], c[1], c[2]);
        out.sw.push(0);
      }
    }
    for (let k = 0; k < 46; k++) {
      const la = rnd() * Math.PI * 2;
      const lr = 6.5 + rnd() * 13;
      const lx = Math.cos(la) * lr, lz = 5.5 + Math.sin(la) * lr;
      if (Math.abs(lx) < 5.2 && lz > -0.5 && lz < 11.5) continue; // keep lawn clean-ish
      const n = 3 + ((rnd() * 4) | 0);
      for (let li = 0; li < n; li++) {
        leafQuad(out, lx + (rnd() - 0.5) * 0.5, lz + (rnd() - 0.5) * 0.5,
          rnd() * 6.28, 0.09 + rnd() * 0.04, LPAL[(rnd() * LPAL.length) | 0]);
      }
    }
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cc = PV.cellCenter(c, r);
        if (rnd() < 0.30) {
          const fx = cc[0] + (rnd() - 0.5) * 0.8, fz = cc[2] + (rnd() - 0.5) * 0.8;
          pushTpl(flw, fx, 0.06, fz, 1, FPAL[(rnd() * 3) | 0]);
          rosette(out, fx, fz, rnd() * 3.14, [0.20, 0.40, 0.16]);
          flowerSpecies(out, fx, fz, (rnd() * 4) | 0, rnd() * 3.14, flw, pushTpl, rnd);
        }
        // 3 tufts x 6 arched blades per cell (HPT tuft density).
        // DEVIATION (pit #21): instanced tuft path invisible per-frame (manual
        // between-frames draw IS visible; root cause unresolved); reverted to
        // merged static blades. VS_INST wind/thin/pop branch kept for future use.
        for (let t = 0; t < 3; t++) {
          const tx0 = cc[0] + (rnd() - 0.5) * 0.85;
          const tz0 = cc[2] + (rnd() - 0.5) * 0.85;
          for (let b = 0; b < 6; b++) {
            const a = (b / 6) * Math.PI * 2 + rnd() * 0.6;
            const x = tx0 + Math.cos(a) * 0.05;
            const z = tz0 + Math.sin(a) * 0.05;
            const h = 0.12 + rnd() * 0.16;
            const w = 0.030 + rnd() * 0.020;
            const bend = 0.09 + rnd() * 0.08;
            const shade = 0.85 + rnd() * 0.35;
            const autumn = rnd() < 0.10;
            // === copied from HPT blades_flowers :346 multi-species turf palette:
            // pine-moss / emerald clover / olive wild-grass / warm sedge ===
            const TPAL = [[0.16, 0.34, 0.14], [0.24, 0.46, 0.18], [0.30, 0.42, 0.14], [0.42, 0.44, 0.18]];
            const tb = autumn ? [0.45, 0.42, 0.16] : TPAL[(rnd() * 4) | 0];
            const col = [tb[0] * shade, tb[1] * shade, tb[2] * shade];
            blade(out, x, z, h, w, Math.cos(a) * bend, Math.sin(a) * bend, col);
          }
        }
      }
    }
    // === slice 37: HPT fern rosette (:103-156) + flower cluster (:54-100),
    // verbatim indexed geos through createInstancedMesh (wind=0 path, pit #21-free)
    function fernGeo() {
      const pos = [], nrm = [], col = [], idx = [];
      let base = 0;
      const fronds = 11;
      for (let f = 0; f < fronds; f++) {
        const ang = (f / fronds) * Math.PI * 2 + (f % 3) * 0.16;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const fx = ca, fz = sa, sx = -sa, sz = ca;
        const len = 0.68 + (f % 3) * 0.16;
        const maxH = 0.38 + (f % 2) * 0.12;
        const pairs = 6;
        for (let p = 0; p < pairs; p++) {
          const t0 = 0.12 + (p / pairs) * 0.78;
          const t1 = Math.min(0.98, t0 + 0.14);
          const env = Math.sin(t0 * Math.PI) * 0.85 + 0.15;
          const leafW = (0.19 + (f % 2) * 0.04) * env;
          const y0 = Math.sin(t0 * Math.PI * 0.78) * maxH;
          const y1 = Math.sin(t1 * Math.PI * 0.78) * maxH;
          const yTip = Math.max(0.02, (y0 + y1) * 0.5 - leafW * 0.18);
          const d0 = t0 * len, d1 = t1 * len, dMid = (t0 + 0.09) * len;
          const cStem = [0.035 + t0 * 0.06, 0.125 + t0 * 0.14, 0.035 + t0 * 0.04];
          const cTip = [0.075 + t0 * 0.11, 0.215 + t0 * 0.17, 0.050 + t0 * 0.05];
          for (const sgn of [-1, 1]) {
            const b = base;
            pos.push(
              fx * d0, y0, fz * d0,
              fx * d1, y1, fz * d1,
              fx * dMid + sx * sgn * leafW, yTip, fz * dMid + sz * sgn * leafW
            );
            const nx = fx * 0.22 + sx * sgn * 0.25, ny = 0.92, nz = fz * 0.22 + sz * sgn * 0.25;
            nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
            col.push(cStem[0], cStem[1], cStem[2], cStem[0], cStem[1], cStem[2], cTip[0], cTip[1], cTip[2]);
            idx.push(b, b + 1, b + 2);
            base += 3;
          }
        }
        const bTip = base;
        const dA = len * 0.86, yA = Math.sin(0.86 * Math.PI * 0.78) * maxH;
        const yE = Math.sin(1.00 * Math.PI * 0.78) * maxH * 0.85;
        pos.push(
          fx * dA - sx * 0.045, yA, fz * dA - sz * 0.045,
          fx * dA + sx * 0.045, yA, fz * dA + sz * 0.045,
          fx * len, yE, fz * len
        );
        nrm.push(fx * 0.35, 0.90, fz * 0.35, fx * 0.35, 0.90, fz * 0.35, fx * 0.45, 0.85, fz * 0.45);
        col.push(0.11, 0.26, 0.07, 0.11, 0.26, 0.07, 0.16, 0.34, 0.10);
        idx.push(bTip, bTip + 1, bTip + 2);
        base += 3;
      }
      return { positions: pos, normals: nrm, colors: col, indices: idx };
    }
    function flowerClusterGeo() {
      const pos = [], nrm = [], col = [], idx = [];
      let base = 0;
      const addLeafBlade = (ox, oz, ang, len, h) => {
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const sx = -sa * 0.045, sz = ca * 0.045;
        const sb = base;
        pos.push(ox - sx, 0.0, oz - sz, ox + sx, 0.0, oz + sz, ox + ca * len, h, oz + sa * len);
        nrm.push(ca * 0.3, 0.92, sa * 0.3, ca * 0.3, 0.92, sa * 0.3, ca * 0.4, 0.88, sa * 0.4);
        col.push(0.04, 0.13, 0.04, 0.04, 0.13, 0.04, 0.08, 0.22, 0.07);
        idx.push(sb, sb + 1, sb + 2);
        base += 3;
      };
      const addNaturalBloom = (ox, oy, oz, r, tiltX, tiltZ, c) => {
        const segs = 5;
        const cIdx = base++;
        pos.push(ox, oy, oz);
        nrm.push(tiltX * 0.5, 0.88, tiltZ * 0.5);
        col.push(c[0] * 0.78, c[1] * 0.78, c[2] * 0.78);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2 + ox * 4.0;
          const pr = r * (0.85 + 0.25 * Math.sin(i * 2.3));
          const px = Math.cos(a) * pr, pz = Math.sin(a) * pr;
          const py = r * 0.32 + px * tiltX + pz * tiltZ;
          pos.push(ox + px, oy + py, oz + pz);
          nrm.push(Math.cos(a) * 0.35 + tiltX * 0.4, 0.85, Math.sin(a) * 0.35 + tiltZ * 0.4);
          col.push(c[0], c[1], c[2]);
          base++;
        }
        for (let i = 0; i < segs; i++) idx.push(cIdx, cIdx + 1 + i, cIdx + 2 + i);
      };
      for (let li = 0; li < 9; li++) {
        const a = (li / 9) * Math.PI * 2 + 0.3;
        addLeafBlade(Math.cos(a) * 0.06, Math.sin(a) * 0.06, a, 0.32 + (li % 2) * 0.10, 0.18 + (li % 3) * 0.06);
      }
      addNaturalBloom(0.00, 0.28, 0.00, 0.092, 0.35, 0.20, [0.58, 0.32, 0.86]);
      addNaturalBloom(0.18, 0.22, 0.14, 0.082, -0.40, 0.30, [0.84, 0.38, 0.68]);
      addNaturalBloom(-0.20, 0.24, 0.12, 0.084, 0.30, -0.35, [0.88, 0.90, 0.86]);
      addNaturalBloom(0.14, 0.19, -0.18, 0.085, -0.25, -0.40, [0.48, 0.30, 0.88]);
      addNaturalBloom(-0.16, 0.20, -0.16, 0.074, 0.42, 0.15, [0.88, 0.72, 0.24]);
      addNaturalBloom(0.26, 0.18, -0.04, 0.076, -0.35, 0.25, [0.70, 0.36, 0.86]);
      addNaturalBloom(-0.25, 0.19, 0.03, 0.078, 0.22, -0.38, [0.86, 0.44, 0.72]);
      addNaturalBloom(0.05, 0.23, 0.22, 0.072, -0.18, 0.42, [0.64, 0.42, 0.88]);
      addNaturalBloom(-0.08, 0.26, -0.08, 0.074, 0.28, 0.28, [0.52, 0.34, 0.84]);
      return { positions: pos, normals: nrm, colors: col, indices: idx };
    }
    function instGround(geo, maxN) {
      const m = PV.createInstancedMesh(gl, geo, maxN);
      gl.bindVertexArray(m.vao);
      bindAttr(gl, 1, 3, geo.colors); // scene layout re-point (pit #20)
      bindAttr(gl, 2, 3, geo.normals);
      gl.bindVertexArray(null);
      return m;
    }
    G.fernMesh = instGround(fernGeo(), 48);
    G.flwMesh = instGround(flowerClusterGeo(), 24);
    // === slice 41: geometry builders exported for path.js (路侧蕨/花实例复用
    // 同一份逐字几何)。纯增量导出，不改变 grass.js 自身行为。 ===
    G._geo = { fernGeo: fernGeo, flowerClusterGeo: flowerClusterGeo };
    G.fernN = 0; G.flwN = 0;
    for (let i = 0; i < 26; i++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 7.5 + rnd() * 13;
      const x = Math.cos(ang) * rad, z = 5.5 + Math.sin(ang) * rad;
      if (Math.abs(x) < 6.0 && z > -1.5 && z < 12.5) { i--; continue; } // keep lawn clear
      const rl = (x + 7.6) * 0.7071 - z * 0.7071, lz = (x + 7.6) * 0.7071 + z * 0.7071;
      if (Math.abs(rl) < 3.9 && Math.abs(lz) < 4.9) { i--; continue; } // house keep-out
      if (G.fernN >= 48) break;
      const o = G.fernN * 4;
      G.fernMesh.dataA[o] = x; G.fernMesh.dataA[o + 1] = 0; G.fernMesh.dataA[o + 2] = z;
      G.fernMesh.dataA[o + 3] = 0.8 + rnd() * 0.7;
      G.fernMesh.dataB[o] = rnd() * Math.PI * 2; G.fernMesh.dataB[o + 1] = 1;
      G.fernMesh.dataB[o + 2] = 0; G.fernMesh.dataB[o + 3] = 0.85 + rnd() * 0.35;
      G.fernN++;
    }
    for (let tries = 0; tries < 80 && G.flwN < 14; tries++) {
      const ang = rnd() * Math.PI * 2;
      const rad = 5.6 + rnd() * 3.2;
      const x = Math.cos(ang) * rad, z = 5.5 + Math.sin(ang) * rad * 1.3;
      // house keep-out: footprint diamond (-7.6,0) + door-front box
      const rl = (x + 7.6) * 0.7071 - z * 0.7071, lz = (x + 7.6) * 0.7071 + z * 0.7071;
      if ((Math.abs(rl) < 3.9 && Math.abs(lz) < 4.9) || (x > -6.5 && x < -3.5 && z > -2.5 && z < 2.5)) continue;
      const o = G.flwN * 4;
      G.flwMesh.dataA[o] = x; G.flwMesh.dataA[o + 1] = 0; G.flwMesh.dataA[o + 2] = z;
      G.flwMesh.dataA[o + 3] = 0.9 + rnd() * 0.5;
      G.flwMesh.dataB[o] = rnd() * Math.PI * 2; G.flwMesh.dataB[o + 1] = 1;
      G.flwMesh.dataB[o + 2] = 0; G.flwMesh.dataB[o + 3] = 0.9 + rnd() * 0.2;
      G.flwN++;
    }
    G.fernMesh.upload(G.fernN);
    G.flwMesh.upload(G.flwN);
    G.count = out.pos.length / 3;
    G.vao = gl.createVertexArray();
    gl.bindVertexArray(G.vao);
    bindAttr(gl, 0, 3, out.pos);
    bindAttr(gl, 1, 3, out.col);
    bindAttr(gl, 2, 3, out.nor);
    bindAttr(gl, 3, 1, out.sw);
    gl.bindVertexArray(null);
  };

  G.draw = function (R) {
    R.setModel(PV.m4.ident());
    R.setColor(1, 1, 1);
    R.bind(G.vao);
    R.draw(G.count);
    // instanced ferns + wildflower clusters (wind=0 path)
    if (G.fernN) R.drawInstanced(G.fernMesh, G.fernN, false);
    if (G.flwN) R.drawInstanced(G.flwMesh, G.flwN, false);
  };
})();