(function () {
  'use strict';
  const PV = window.PV;
  const C = (PV.Combat = { peas: [] });

  C.update = function (dt) {
    for (const p of PV.Plants.list) {
      p.cd -= dt;
      if (p.cd > 0) continue;
      if (p.type !== 'pea' && p.type !== 'snow') continue;
      const cc = PV.cellCenter(p.c, p.r);
      let hasTarget = false;
      for (const z of PV.Zombies.list) {
        if (z.row === p.r && z.state !== 'dying' && z.x > cc[0] - 0.3) { hasTarget = true; break; }
      }
      if (hasTarget) {
        C.peas.push({ row: p.r, x: cc[0] + 0.35, y: 0.75, slow: p.type === 'snow' });
        p.cd = 1.4;
        p.fireT = 0;
        if (PV.Audio) PV.Audio.shoot();
      } else {
        p.cd = 0.1;
      }
    }
    for (const pea of C.peas) {
      pea.x += 6.0 * dt;
      for (const z of PV.Zombies.list) {
        if (z.row === pea.row && z.state !== 'dying' && Math.abs(z.x - pea.x) < 0.30) {
          z.hp -= 25;
          if (pea.slow) z.slowT = 3;
          pea.dead = true;
          if (PV.Audio) PV.Audio.hit();
          break;
        }
      }
      if (pea.x > 8.5) pea.dead = true;
    }
    C.peas = C.peas.filter((p) => !p.dead);
  };

  // cherry-bomb blast: damage all zombies within radius r (world xz)
  C.blast = function (x, z, r, dmg) {
    for (const zt of PV.Zombies.list) {
      if (zt.state === 'dying') continue;
      const dz = PV.Zombies.rowZ(zt.row) - z;
      if (Math.hypot(zt.x - x, dz) < r) zt.hp -= dmg;
    }
  };

  C.draw = function (R) {
    const SPH = PV.Mesh.getSphere();
    for (const pea of C.peas) {
      R.setModel(PV.m4.trs(pea.x, pea.y, PV.Zombies.rowZ(pea.row), 0.16, 0.16, 0.16));
      R.setColor(pea.slow ? 0.55 : 0.75, pea.slow ? 0.80 : 0.85, pea.slow ? 0.95 : 0.25);
      R.bind(SPH.vao);
      R.draw(SPH.count);
    }
  };
})();