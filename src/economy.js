(function () {
  'use strict';
  const PV = window.PV;
  const E = (PV.Econ = { list: [], sun: PV.ECON.start, t: 0, spawnT: 0 });

  E.reset = function () {
    E.list.length = 0;
    E.sun = PV.ECON.start;
    E.t = 0;
    E.spawnT = 0;
  };

  E.spawn = function (x, z) {
    E.list.push({ x: x, y: 3, z: z, life: PV.ECON.orbLife });
  };

  E.update = function (dt) {
    E.t += dt;
    E.spawnT += dt;
    if (E.spawnT >= PV.ECON.sunInterval) {
      E.spawnT = 0;
      E.spawn(Math.random() * 8 - 4, Math.random() * 4 - 2);
    }
    for (let i = E.list.length - 1; i >= 0; i--) {
      const o = E.list[i];
      if (o.y > 0.35) {
        o.y -= (3 - 0.35) / PV.ECON.orbFall * dt;
        if (o.y < 0.35) o.y = 0.35;
      } else {
        o.life -= dt;
        if (o.life <= 0) E.list.splice(i, 1);
      }
    }
  };

  E.collect = function (i) {
    E.list.splice(i, 1);
    E.sun += PV.ECON.sunValue;
    if (PV.Audio) PV.Audio.sun();
  };

  E.draw = function (R) {
    const SPH = PV.Mesh.getSphere();
    R.setUnlit(1);
    R.setColor(1, 0.85, 0.2);
    for (const o of E.list) {
      R.setModel(PV.m4.trs(o.x, o.y, o.z, 0.24, 0.24, 0.24));
      R.bind(SPH.vao);
      R.draw(SPH.count);
    }
    R.setUnlit(0);
  };
})();