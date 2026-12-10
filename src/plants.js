(function () {
  'use strict';
  const PV = window.PV;
  const P = (PV.Plants = { list: [] });

  P.init = function () {};

  P.at = function (c, r) {
    for (const p of P.list) if (p.c === c && p.r === r) return p;
    return null;
  };
  P.add = function (c, r, type) {
    type = type || 'pea';
    P.list.push({
      c: c, r: r, type: type, bob: P.list.length * 1.7,
      hp: type === 'nut' ? 300 : 100,
      cd: 0.8, fireT: 9, sunT: 0,
    });
  };

  P.update = function (dt) {
    P.list = P.list.filter((p) => !p.gone);
    for (const p of P.list) {
      p.fireT += dt;
      if (p.type === 'cho') {
        p.t = (p.t || 0) + dt;
        if (p.t >= 1.2 && !p.boom) {
          p.boom = true;
          const cc = PV.cellCenter(p.c, p.r);
          PV.Combat.blast(cc[0], cc[2], 1.6, 900);
          if (PV.Audio) PV.Audio.hit();
        }
        if (p.t > 1.8) p.gone = true;
        continue;
      }
      if (p.type === 'sun') {
        p.sunT += dt;
        if (p.sunT >= 7) {
          p.sunT = 0;
          const cc = PV.cellCenter(p.c, p.r);
          PV.Econ.spawn(cc[0] + (Math.random() - 0.5) * 0.5, cc[2] + (Math.random() - 0.5) * 0.5);
        }
      }
    }
  };

  // peashooter: creased leaves + tapered stem + sphere head + cone snout (+x facing)
  P.drawOpaque = function (R) {
    const SPH = PV.Mesh.getSphere(), LF = PV.Mesh.getLeaf();
    const t = performance.now() * 0.001;
    for (const p of P.list) {
      const cc = PV.cellCenter(p.c, p.r);
      const x = cc[0], z = cc[2];
      const sway = 0.04 * Math.sin(t * 1.8 + p.bob);
      const kick = Math.exp(-6 * p.fireT) * 0.15;
      const S = function (sx, sy, sz) { return PV.m4.trs(0, 0, 0, sx, sy, sz); };
      const ice = p.type === 'snow';
      const COL = ice
        ? { lf1: [0.42, 0.66, 0.78], lf2: [0.48, 0.72, 0.82], st: [0.35, 0.55, 0.62], hd: [0.62, 0.85, 0.95], sn: [0.72, 0.92, 1.00] }
        : { lf1: [0.28, 0.58, 0.28], lf2: [0.32, 0.64, 0.30], st: [0.24, 0.52, 0.26], hd: [0.55, 0.85, 0.42], sn: [0.62, 0.90, 0.48] };
      if (p.type === 'nut') {
        // wall-nut: big brown sphere + two sprout leaves
        R.setModel(PV.m4.mul(PV.m4.trs(x, 0.45, z), S(0.85, 0.95, 0.85)));
        R.setColor(0.55, 0.42, 0.22); R.bind(SPH.vao); R.draw(SPH.count);
        R.setModel(PV.m4.mul(PV.m4.trs(x, 0.92, z - 0.06), PV.m4.mul(PV.m4.rotY(2.2), PV.m4.mul(PV.m4.rotZ(0.9), S(0.28, 1, 0.7)))));
        R.setColor(0.30, 0.60, 0.28); R.bind(LF.vao); R.draw(LF.count);
        R.setModel(PV.m4.mul(PV.m4.trs(x, 0.92, z + 0.06), PV.m4.mul(PV.m4.rotY(4.1), PV.m4.mul(PV.m4.rotZ(0.9), S(0.28, 1, 0.7)))));
        R.setColor(0.30, 0.60, 0.28); R.bind(LF.vao); R.draw(LF.count);
        continue;
      }
      if (p.type === 'cho') {
        // cherry bomb: stem + twin red cherries + expanding blast flash
        const st = PV.Mesh.getCyl(0.05, 0.07, 0.40, 6);
        R.setModel(PV.m4.trs(x, 0.20, z, 1, 1, 1));
        R.setColor(0.24, 0.52, 0.26); R.bind(st.vao); R.draw(st.count);
        R.setModel(PV.m4.mul(PV.m4.trs(x - 0.10, 0.48, z - 0.08), S(0.42, 0.42, 0.42)));
        R.setColor(0.78, 0.14, 0.12); R.bind(SPH.vao); R.draw(SPH.count);
        R.setModel(PV.m4.mul(PV.m4.trs(x + 0.10, 0.54, z + 0.08), S(0.46, 0.46, 0.46)));
        R.setColor(0.85, 0.18, 0.14); R.bind(SPH.vao); R.draw(SPH.count);
        if (p.boom) {
          const k = Math.min(1, (p.t - 1.2) / 0.5);
          PV.Renderer.beginBlend();
          PV.Renderer.setUnlit(1);
          PV.Renderer.setAlpha(1 - k);
          PV.Renderer.setColor(1.0, 0.45, 0.10);
          PV.Renderer.setModel(PV.m4.trs(x, 0.5, z, 0.6 + k * 2.6, 0.6 + k * 2.0, 0.6 + k * 2.6));
          PV.Renderer.bind(SPH.vao);
          PV.Renderer.draw(SPH.count);
          PV.Renderer.setAlpha(1);
          PV.Renderer.setUnlit(0);
          PV.Renderer.endBlend();
        }
        continue;
      }
      if (p.type === 'sun') {
        // sunflower: stem + petal ring + golden core
        const st = PV.Mesh.getCyl(0.06, 0.08, 0.55, 7);
        R.setModel(PV.m4.mul(PV.m4.trs(x, 0.28, z), PV.m4.rotZ(sway * 0.5)));
        R.setColor(0.24, 0.52, 0.26); R.bind(st.vao); R.draw(st.count);
        for (let i = 0; i < 6; i++) {
          R.setModel(PV.m4.mul(PV.m4.trs(x, 0.80, z), PV.m4.mul(PV.m4.rotY(i * 1.0472), PV.m4.mul(PV.m4.rotZ(0.25), S(0.34, 1, 0.8)))));
          R.setColor(0.95, 0.78, 0.20); R.bind(LF.vao); R.draw(LF.count);
        }
        R.setModel(PV.m4.mul(PV.m4.trs(x, 0.84, z), S(0.42, 0.42, 0.42)));
        R.setColor(0.60, 0.45, 0.12); R.bind(SPH.vao); R.draw(SPH.count);
        continue;
      }
      // two creased leaves sweeping back
      R.setModel(PV.m4.mul(PV.m4.trs(x - 0.08, 0.10, z - 0.14), PV.m4.mul(PV.m4.rotY(2.55), PV.m4.mul(PV.m4.rotZ(0.45), S(0.45, 1, 0.9)))));
      R.setColor(COL.lf1[0], COL.lf1[1], COL.lf1[2]); R.bind(LF.vao); R.draw(LF.count);
      R.setModel(PV.m4.mul(PV.m4.trs(x - 0.08, 0.10, z + 0.14), PV.m4.mul(PV.m4.rotY(3.73), PV.m4.mul(PV.m4.rotZ(0.45), S(0.45, 1, 0.9)))));
      R.setColor(COL.lf2[0], COL.lf2[1], COL.lf2[2]); R.bind(LF.vao); R.draw(LF.count);
      // tapered stem, two segments
      const st1 = PV.Mesh.getCyl(0.07, 0.10, 0.60, 7);
      R.setModel(PV.m4.mul(PV.m4.trs(x, 0.30, z), PV.m4.rotZ(sway * 0.5)));
      R.setColor(COL.st[0], COL.st[1], COL.st[2]); R.bind(st1.vao); R.draw(st1.count);
      const st2 = PV.Mesh.getCyl(0.06, 0.08, 0.50, 7);
      R.setModel(PV.m4.mul(PV.m4.trs(x, 0.60, z), PV.m4.rotZ(sway)));
      R.setColor(COL.st[0], COL.st[1], COL.st[2]); R.bind(st2.vao); R.draw(st2.count);
      // sphere head with recoil
      const hx = x - kick * 0.3;
      R.setModel(PV.m4.mul(PV.m4.trs(hx, 0.84, z), S(0.72, 0.64, 0.64)));
      R.setColor(COL.hd[0], COL.hd[1], COL.hd[2]); R.bind(SPH.vao); R.draw(SPH.count);
      // cone snout toward +x
      const sn = PV.Mesh.getCyl(0.09, 0.13, 0.30, 8);
      R.setModel(PV.m4.mul(PV.m4.trs(hx + 0.32 - kick * 0.2, 0.84, z), PV.m4.rotZ(-1.5708)));
      R.setColor(COL.sn[0], COL.sn[1], COL.sn[2]); R.bind(sn.vao); R.draw(sn.count);
    }
  };

  P.drawQuad = function (R) {
    const Q = PV.Mesh.getQuad();
    R.bind(Q.vao);
    R.draw(Q.count);
  };

  P.drawShadows = function (R) {
    const Q = PV.Mesh.getQuad();
    for (const p of P.list) {
      const cc = PV.cellCenter(p.c, p.r);
      R.setModel(PV.m4.trs(cc[0], 0.015, cc[2], 0.80, 1, 0.80));
      R.setColor(0.70, 0.70, 0.70);
      R.bind(Q.vao);
      R.draw(Q.count);
    }
  };
})();