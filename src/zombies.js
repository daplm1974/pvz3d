(function () {
  'use strict';
  const PV = window.PV;
  const Z = (PV.Zombies = { list: [] });

  Z.init = function () {};

  Z.rowZ = function (row) {
    const g = PV.GRID;
    return (row - (g.rows - 1) / 2) * g.cell;
  };

  Z.spawn = function (row, x, type) {
    type = type || 'basic';
    const t = PV.ZTYPES[type] || PV.ZTYPES.basic;
    Z.list.push({ row: row, x: x === undefined ? 7.5 : x, type: type, hp: t.hp, sp: t.sp, slowT: 0, state: 'walk', t: 0, deathT: 0, phase: 0 });
  };

  Z.update = function (dt) {
    const g = PV.GRID;
    for (const z of Z.list) {
      z.t += dt;
      if (z.state === 'dying') {
        z.deathT += dt;
        if (z.deathT > 0.8) z.dead = true;
        continue;
      }
      z.phase += dt * (z.state === 'walk' ? 4.2 : 0.6);
      const c = Math.round(z.x / g.cell + (g.cols - 1) / 2);
      const plant = (c >= 0 && c < g.cols) ? PV.Plants.at(c, z.row) : null;
      if (plant && Math.abs(z.x - PV.cellCenter(c, z.row)[0]) < 0.55) {
        z.state = 'eat';
        plant.hp -= 12 * dt;
      } else {
        z.state = 'walk';
        if (z.slowT > 0) z.slowT -= dt;
        z.x -= z.sp * (z.slowT > 0 ? 0.5 : 1) * dt;
      }
      if (z.hp <= 0) { z.state = 'dying'; z.deathT = 0; }
      // crossing the mower line fires the row mower; with no mower left, game over
      if (z.x < -5.2 && !z.breached) {
        z.breached = true;
        if (!PV.House.fire(z.row)) {
          z.dead = true;
          PV.Waves.lose();
        }
      }
    }
    Z.list = Z.list.filter((z) => !z.dead);
    PV.Plants.list = PV.Plants.list.filter((p) => p.hp > 0);
  };

  // puppet rig: cylinder limbs swing (rotZ), tapered torso leans, sphere head lunges
  Z.draw = function (R) {
    const SPH = PV.Mesh.getSphere();
    const D = function (sx, sy, sz) { return PV.m4.trs(0, 0, 0, sx, sy, sz); };
    // contact-AO pass (HPT contactAO): radial black blob under each zombie
    R.useTexAO('ao');
    R.beginBlend();
    R.setAlpha(0.7);
    R.setColor(0, 0, 0);
    const Q = PV.Mesh.getQuad();
    for (const z of Z.list) {
      R.setModel(PV.m4.trs(z.x, 0.02, Z.rowZ(z.row), 0.75, 1, 0.75));
      R.bind(Q.vao);
      R.draw(6);
    }
    R.endBlend();
    R.useTex(0);
    for (const z of Z.list) {
      const zc = Z.rowZ(z.row);
      const sink = z.state === 'dying' ? Math.min(0.9, z.deathT * 1.1) : 0;
      const run = z.type === 'run';
      const amp = (z.state === 'walk' ? 0.45 : 0.10) * (run ? 1.7 : 1);
      const sw = Math.sin(z.phase) * amp;
      const lunge = z.state === 'eat' ? 0.08 * Math.sin(z.t * 10) : 0;
      const lean = 0.12 + (run ? 0.18 : 0);
      const y = -sink;
      // frozen tint: body blends toward frost blue while slowed
      const fr = z.slowT > 0 ? 0.55 : 0;
      const TC = function (r, g, b) {
        if (!fr) return [r, g, b];
        return [r + (0.35 - r) * fr, g + (0.55 - g) * fr, b + (0.85 - b) * fr];
      };
      // legs (hip pivot, tapered cylinders)
      const leg = PV.Mesh.getCyl(0.07, 0.09, 0.44, 6, true);
      let cc4 = TC(0.36, 0.38, 0.33);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x, 0.44 + y, zc - 0.10), PV.m4.rotZ(sw)));
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(leg.vao); R.draw(leg.count);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x, 0.44 + y, zc + 0.10), PV.m4.rotZ(-sw)));
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(leg.vao); R.draw(leg.count);
      // torso: tapered cylinder, slight forward lean
      const torso = PV.Mesh.getCyl(0.24, 0.18, 0.52, 8);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x - lunge * 0.3, 0.68 + y, zc), PV.m4.rotZ(lean)));
      cc4 = TC(run ? 0.32 : 0.42, run ? 0.34 : 0.45, run ? 0.30 : 0.38);
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(torso.vao); R.draw(torso.count);
      // arms held forward (-x) with sphere hands
      const arm = -1.25 + 0.15 * Math.sin(z.phase + 1.0);
      const ua = PV.Mesh.getCyl(0.05, 0.06, 0.40, 6, true);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x - lunge * 0.4, 0.90 + y, zc - 0.22), PV.m4.rotZ(arm)));
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(ua.vao); R.draw(ua.count);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x - lunge * 0.4, 0.90 + y, zc + 0.22), PV.m4.rotZ(arm)));
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(ua.vao); R.draw(ua.count);
      const s = Math.sin(arm), c = Math.cos(arm);
      cc4 = TC(0.55, 0.60, 0.50);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x - lunge * 0.4 + 0.40 * s, 0.90 + y - 0.145, zc - 0.22), D(0.11, 0.11, 0.11)));
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(SPH.vao); R.draw(SPH.count);
      R.setModel(PV.m4.mul(PV.m4.trs(z.x - lunge * 0.4 + 0.40 * s, 0.90 + y - 0.145, zc + 0.22), D(0.11, 0.11, 0.11)));
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(SPH.vao); R.draw(SPH.count);
      // sphere head (+ cone hat for cone type)
      R.setModel(PV.m4.mul(PV.m4.trs(z.x - 0.05 - lunge, 1.04 + y, zc), D(0.52, 0.56, 0.50)));
      cc4 = TC(0.62, 0.66, 0.55);
      R.setColor(cc4[0], cc4[1], cc4[2]); R.bind(SPH.vao); R.draw(SPH.count);
      if (z.type === 'cone') {
        const hat = PV.Mesh.getCyl(0.02, 0.18, 0.30, 6);
        R.setModel(PV.m4.trs(z.x - 0.05 - lunge, 1.32 + y, zc, 1, 1, 1));
        R.setColor(0.75, 0.55, 0.25); R.bind(hat.vao); R.draw(hat.count);
      }
      if (z.type === 'bucket') {
        const hat = PV.Mesh.getCyl(0.17, 0.15, 0.24, 8);
        R.setModel(PV.m4.trs(z.x - 0.05 - lunge, 1.28 + y, zc, 1, 1, 1));
        R.setColor(0.55, 0.57, 0.60); R.bind(hat.vao); R.draw(hat.count);
      }
    }
  };

  Z.drawShadows = function (R, Q) {
    for (const z of Z.list) {
      if (z.state === 'dying') continue;
      R.setModel(PV.m4.trs(z.x, 0.015, Z.rowZ(z.row), 0.70, 1, 0.50));
      R.setColor(0.70, 0.70, 0.70);
      R.bind(Q.vao);
      R.draw(Q.count);
    }
  };
})();