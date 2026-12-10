(function () {
  'use strict';
  const PV = window.PV;
  const H = (PV.House = { mowers: [] });

  function resetMowers() {
    H.mowers = [];
    for (let r = 0; r < PV.GRID.rows; r++) H.mowers.push({ state: 'park', x: PV.MOWER.x0 });
  }

  H.init = function () { resetMowers(); };
  H.reset = function () { resetMowers(); };

  // fire the row mower if it is still parked; returns true when started
  H.fire = function (row) {
    const m = H.mowers[row];
    if (m && m.state === 'park') {
      m.state = 'run';
      if (PV.Audio) PV.Audio.horn();
      return true;
    }
    return false;
  };

  H.update = function (dt) {
    for (const m of H.mowers) {
      if (m.state !== 'run') continue;
      m.x += PV.MOWER.speed * dt;
      for (const z of PV.Zombies.list) {
        if (z.state !== 'dying' && Math.abs(z.x - m.x) < 0.7) {
          z.hp = 0;
          z.state = 'dying';
          z.deathT = 0;
          if (PV.Audio) PV.Audio.hit();
        }
      }
      if (m.x > 9) m.state = 'gone';
    }
  };

  H.state = function () { return H.mowers.map((m) => m.state); };
  H.parkCount = function () { return H.mowers.filter((m) => m.state === 'park').length; };

  // === slice 39: house redrawn with HPT bridge construction kit
  // (track_ground.js:2517-2666): battered masonry abutment plinth + coping cap,
  // timber corner posts, truss X-brace gables, bridge guardrail stack, lantern
  // bollard, expansion-joint strips. HPT material palette verbatim (:2518-2524).
  H.draw = function (R) {
    const M = PV.m4;
    const stoneAbut = [0.22, 0.23, 0.24], stoneCap = [0.27, 0.28, 0.29];
    const brickAbut = [0.56, 0.28, 0.19], timberCurb = [0.20, 0.14, 0.09];
    const steelMain = [0.18, 0.21, 0.23], steelFlange = [0.10, 0.12, 0.14];
    const steelGusset = [0.22, 0.25, 0.27], amberLamp = [3.2, 2.05, 0.65];
    const put = (geo, m, c) => { R.setModel(m); R.setColor(c[0], c[1], c[2]); R.bind(geo.vao); R.draw(geo.count); };
    // shaft + pyramid roof + door (unchanged core)
    const walls = PV.Mesh.getCyl(1, 1, 1, 4);
    put(walls, M.mul(M.trs(-7.6, 1.1, 0), M.mul(M.rotY(0.7854), M.trs(0, 0, 0, 2.4, 2.2, 3.4))), [0.52, 0.36, 0.26]);
    const roof = PV.Mesh.getCyl(0.02, 1, 1, 4);
    put(roof, M.mul(M.trs(-7.6, 2.9, 0), M.mul(M.rotY(0.7854), M.trs(0, 0, 0, 2.9, 1.5, 3.9))), [0.42, 0.20, 0.16]);
    const Q = PV.Mesh.getQuad();
    put(Q, M.mul(M.trs(-5.15, 0.8, 0), M.mul(M.rotZ(1.5708), M.trs(0, 0, 0, 1.0, 1.6, 1))), [0.30, 0.18, 0.10]);
    // battered stone abutment plinth (wider at base, HPT :2539-2540 taper spirit)
    const plinth = PV.Mesh.getCyl(1.0, 1.18, 1, 4);
    put(plinth, M.mul(M.trs(-7.6, 0.28, 0), M.mul(M.rotY(0.7854), M.trs(0, 0, 0, 2.55, 0.56, 3.55))), stoneAbut);
    // coping capstone ring crowning plinth (:2547-2549)
    const cap = PV.Mesh.getCyl(1, 1, 1, 4);
    put(cap, M.mul(M.trs(-7.6, 0.62, 0), M.mul(M.rotY(0.7854), M.trs(0, 0, 0, 2.66, 0.14, 3.66))), stoneCap);
    // brick spandrel inlay panels, 4 faces (:2543)
    const HV = [[-5.9, -1.7], [-5.2, 2.4], [-9.3, 1.7], [-10.0, -2.4]]; // diamond verts world
    for (let f = 0; f < 4; f++) {
      const a = HV[f], b = HV[(f + 1) % 4];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const yaw = Math.atan2(ux, uz);
      const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
      const nx = uz, nz = -ux; // outward-ish normal
      put(Q, M.mul(M.trs(cx + nx * 0.03, 1.15, cz + nz * 0.03),
        M.mul(M.rotY(yaw), M.mul(M.rotZ(1.5708), M.trs(0, 0, 0, 0.8, 1, len * 0.45)))), [0.42, 0.22, 0.16]);
    }
    // timber corner posts at diamond verts (:2587 curb beam spirit)
    const post = PV.Mesh.getCyl(0.10, 0.10, 1, 4);
    for (const v of HV) put(post, M.mul(M.trs(v[0], 1.15, v[1]), M.trs(0, 0, 0, 1, 2.3, 1)), timberCurb);
    // eaves coping ring at wall top
    put(cap, M.mul(M.trs(-7.6, 2.24, 0), M.mul(M.rotY(0.7854), M.trs(0, 0, 0, 2.5, 0.13, 3.5))), stoneCap);
    // truss X-brace + portal strut on north/south faces (:2618-2643 lacing spirit)
    const rod = PV.Mesh.getCyl(0.06, 0.06, 1, 4);
    for (const f of [1, 3]) {
      const a = HV[f], b = HV[(f + 1) % 4];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const yaw = Math.atan2(ux, uz);
      const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
      const yawB = Math.atan2(-uz, ux); // rotY maps local +x onto face dir (ux,uz)
      const diag = Math.hypot(len * 0.8, 1.5);
      const th = Math.atan2(len * 0.8, 1.5);
      put(rod, M.mul(M.trs(cx, 1.35, cz), M.mul(M.rotY(yawB), M.mul(M.rotZ(th), M.trs(0, 0, 0, 1, diag, 1)))), steelMain);
      put(rod, M.mul(M.trs(cx, 1.35, cz), M.mul(M.rotY(yawB), M.mul(M.rotZ(-th), M.trs(0, 0, 0, 1, diag, 1)))), steelMain);
      put(rod, M.mul(M.trs(cx, 2.0, cz), M.mul(M.rotY(yawB), M.mul(M.rotZ(1.5708), M.trs(0, 0, 0, 1, len * 0.9, 1)))), steelGusset);
    }
    // porch deck + bridge guardrail stack + expansion joints at door (:2572-2592)
    put(Q, M.mul(M.trs(-4.55, 0.10, 0), M.trs(0, 0, 0, 1.5, 1, 2.2)), timberCurb);
    const rail = PV.Mesh.getCyl(0.07, 0.07, 1, 4);
    for (const sz of [-1, 1]) {
      put(rail, M.mul(M.trs(-3.85, 0.55, sz * 1.0), M.mul(M.rotX(1.5708), M.trs(0, 0, 0, 1, 2.2, 1))), timberCurb);
      put(rail, M.mul(M.trs(-3.85, 1.15, sz * 1.0), M.mul(M.rotX(1.5708), M.trs(0, 0, 0, 1, 2.2, 1))), steelGusset);
      put(rail, M.mul(M.trs(-3.85, 0.85, sz * 1.0), M.mul(M.rotX(1.5708), M.trs(0, 0, 0, 1, 2.2, 1))), steelFlange);
      put(post, M.mul(M.trs(-3.85, 0.6, sz * 1.0), M.trs(0, 0, 0, 0.8, 1.3, 0.8)), timberCurb);
    }
    // expansion joint strips every half bay on deck (:2589-2591)
    for (let j = -1; j <= 1; j++) {
      put(Q, M.mul(M.trs(-4.55 + j * 0.5, 0.115, 0), M.trs(0, 0, 0, 0.06, 1, 2.2)), steelGusset);
    }
    // lantern bollard beside door, grounded (:2550-2554): stone + hex iron + amber
    put(PV.Mesh.getCyl(0.16, 0.16, 1, 8), M.trs(-4.9, 0.23, 1.15, 1, 0.46, 1), stoneCap);
    put(PV.Mesh.getCyl(0.08, 0.08, 1, 6), M.trs(-4.9, 0.59, 1.15, 1, 0.26, 1), steelFlange);
    put(PV.Mesh.getCyl(0.10, 0.10, 1, 6), M.trs(-4.9, 0.88, 1.15, 1, 0.32, 1), amberLamp);
    put(PV.Mesh.getCyl(0.14, 0.14, 1, 6), M.trs(-4.9, 1.17, 1.15, 1, 0.26, 1), steelFlange);
  };

  // one mower per row: body + handle rod + two wheels
  H.drawMowers = function (R) {
    const body = PV.Mesh.getCyl(0.16, 0.22, 0.28, 6);
    const rod = PV.Mesh.getCyl(0.02, 0.02, 0.5, 5);
    const SPH = PV.Mesh.getSphere();
    for (let r = 0; r < H.mowers.length; r++) {
      const m = H.mowers[r];
      if (m.state === 'gone') continue;
      const z = PV.Zombies.rowZ(r);
      R.setModel(PV.m4.trs(m.x, 0.20, z, 1, 1, 1));
      R.setColor(0.65, 0.20, 0.16); R.bind(body.vao); R.draw(body.count);
      R.setModel(PV.m4.mul(PV.m4.trs(m.x - 0.18, 0.42, z), PV.m4.rotZ(0.7)));
      R.setColor(0.30, 0.30, 0.32); R.bind(rod.vao); R.draw(rod.count);
      R.setModel(PV.m4.mul(PV.m4.trs(m.x + 0.12, 0.08, z - 0.14), PV.m4.trs(0, 0, 0, 0.10, 0.10, 0.10)));
      R.setColor(0.20, 0.20, 0.22); R.bind(SPH.vao); R.draw(SPH.count);
      R.setModel(PV.m4.mul(PV.m4.trs(m.x + 0.12, 0.08, z + 0.14), PV.m4.trs(0, 0, 0, 0.10, 0.10, 0.10)));
      R.setColor(0.20, 0.20, 0.22); R.bind(SPH.vao); R.draw(SPH.count);
    }
  };
})();