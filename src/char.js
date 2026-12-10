// === slice 41: char.js — 笑笑（程序化 low-poly 小孩，spec ③）===
// 分段绑定：头/躯干/双臂/双腿各自独立 model matrix（joint = pivot），
// 几何全部用宿主 mesh.js 模板（box 居中 / limb 顶 pivot），零外部资产。
// 行走循环 = 足置式（foot planting）： stance 期脚底世界坐标钉在路面上
// （锚点 = 路样条采样点 + 侧向偏移），swing 期锚点间 smoothstep 插值 + 抬脚，
// body bob = |sin(2π·phase)|；摆臂与同侧腿反相。
// 这保证验收门"脚不打滑"：stance 脚底世界坐标逐帧恒定（探针断言），
// 锚点推进量 = 步幅 × dir，与路切线同步（tangentAt 同源）。
// idle：随机停步，头/躯干转向最近野花（lookAt），呼吸 bob，到时续走。
(function () {
  'use strict';
  const PV = window.PV;
  const K = (PV.Char = {
    s: 3.0,
    dir: 1,
    speed: 1.05,   // m/s along the road spline
    stride: 0.52,  // m per full cycle (2 steps)
    idleT: 0,
    walkT: 0,
    nextIdle: 8,
    amp: 0,        // walk amplitude 0(idle)..1(walk), smoothed
    headYaw: 0,
    lookAt: null,
    pos: [0, 0, 0],
    tan: [0, 1],
    yaw: 0,
    parts: {},
    legs: [],
  });
  K.rnd = PV.makeRand(4104);

  const HIP_H = 0.42;
  const COL = {
    skin: [0.87, 0.66, 0.50],
    hair: [0.16, 0.11, 0.09],
    shirt: [0.85, 0.36, 0.28],
    pants: [0.24, 0.30, 0.52],
    shoes: [0.30, 0.20, 0.14],
  };

  function applyM4(m, p) {
    return [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
    ];
  }

  // stance anchor: road point ahead of the body by sOff (arc length), laterally
  // offset to the leg side — the fixed world point the foot is nailed to.
  // Lateral uses the character RIGHT vector (fz, -fx) so the foot lands on the
  // same side as its hip (hip = pos + right*side*0.075); the road normal flips
  // with walk direction and would put feet on the wrong side (gap = 2*0.075).
  function plantAt(sOff, side) {
    const P = PV.Path;
    const s = Math.max(0.5, Math.min(P.len - 0.5, K.s + sOff));
    const c = P.posAt(s);
    const t = P.tangentAt(s);
    const fx = t[0] * K.dir, fz = t[1] * K.dir;
    return [c[0] + fz * side * 0.075, c[1] - fx * side * 0.075];
  }

  K.init = function (gl) {
    K.BOX = PV.Mesh.getBox();
    K.LIMB = PV.Mesh.getLimb();
    K.QUAD = PV.Mesh.getQuad();
    const P = PV.Path;
    const cp0 = P.posAt(K.s);
    K.pos = [cp0[0], P.roadY, cp0[1]]; // 3D pose point: road surface under 笑笑
    K.legs = [
      { side: -1, stance: true, anchor: plantAt(0.13, -1), swFrom: [0, 0], swTo: [0, 0], foot: [0, P.roadY, 0] },
      { side: 1, stance: true, anchor: plantAt(-0.13, 1), swFrom: [0, 0], swTo: [0, 0], foot: [0, P.roadY, 0] },
    ];
    for (const leg of K.legs) { leg.foot[0] = leg.anchor[0]; leg.foot[2] = leg.anchor[1]; }
    K.update(0.016);
  };

  // --- leg phase + foot planting (the no-slip core) ---
  function updateLegs(p) {
    for (let i = 0; i < 2; i++) {
      const leg = K.legs[i];
      const lp = (p + (i === 0 ? 0 : 0.5)) % 1;
      const stance = lp < 0.5;
      if (stance !== leg.stance && K.idleT <= 0) {
        leg.stance = stance;
        if (stance) {
          leg.anchor = plantAt(K.stride * 0.25, leg.side);
        } else {
          leg.swFrom = leg.anchor;
          leg.swTo = plantAt(K.stride * 0.75, leg.side);
        }
      }
      if (leg.stance) {
        leg.foot[0] = leg.anchor[0];
        leg.foot[1] = PV.Path.roadY;
        leg.foot[2] = leg.anchor[1];
      } else {
        const u = (lp - 0.5) / 0.5;
        const e = u * u * (3 - 2 * u);
        leg.foot[0] = leg.swFrom[0] + (leg.swTo[0] - leg.swFrom[0]) * e;
        leg.foot[2] = leg.swFrom[1] + (leg.swTo[1] - leg.swFrom[1]) * e;
        leg.foot[1] = PV.Path.roadY + 0.10 * Math.sin(Math.PI * u);
      }
    }
  }

  K.update = function (dt) {
    const P = PV.Path;
    // idle state machine (deterministic rng, no Math.random)
    if (K.idleT > 0) {
      K.idleT -= dt;
      if (K.idleT <= 0) { K.lookAt = null; K.nextIdle = 7 + K.rnd() * 6; K.walkT = 0; }
    } else {
      K.walkT += dt;
      if (K.walkT >= K.nextIdle) {
        // stop to look at the nearest wildflower within reach
        let best = null, bd = 3.5;
        for (let i = 0; i < P.flowerPts.length; i++) {
          const f = P.flowerPts[i];
          const d = Math.hypot(f[0] - K.pos[0], f[1] - K.pos[2]);
          if (d < bd) { bd = d; best = f; }
        }
        if (best) {
          K.idleT = 2.6 + K.rnd() * 1.6;
          K.lookAt = best;
          // snap both feet to planted stance (no mid-air swing frozen)
          for (const leg of K.legs) {
            leg.stance = true;
            leg.anchor = [leg.foot[0], leg.foot[2]];
            leg.foot[1] = P.roadY;
          }
        } else {
          K.walkT = 0;
          K.nextIdle = 4 + K.rnd() * 4;
        }
      }
    }
    const walking = K.idleT <= 0;
    // advance along the road spline; reverse at the ends
    if (walking) {
      K.s += K.dir * K.speed * dt;
      if (K.s > P.len - 2.0) { K.s = P.len - 2.0; K.dir = -1; }
      if (K.s < 2.0) { K.s = 2.0; K.dir = 1; }
    }
    const cp = P.posAt(K.s);
    K.pos = [cp[0], P.roadY, cp[1]];
    K.tan = P.tangentAt(K.s);
    const fx = K.tan[0] * K.dir, fz = K.tan[1] * K.dir; // facing = tangent * dir
    K.yaw = Math.atan2(fx, fz);
    K.amp += ((walking ? 1 : 0) - K.amp) * Math.min(1, dt * 6);

    // head turn toward the flower being admired
    let targetHeadYaw = 0;
    if (K.lookAt) {
      const dx = K.lookAt[0] - K.pos[0], dz = K.lookAt[1] - K.pos[2];
      const fwd = dx * fx + dz * fz;
      const rgt = dx * fz - dz * fx; // local +x = (cos yaw, 0, -sin yaw) = (fz,0,-fx)
      targetHeadYaw = Math.max(-1.15, Math.min(1.15, Math.atan2(rgt, fwd)));
    }
    K.headYaw += (targetHeadYaw - K.headYaw) * Math.min(1, dt * 5);

    // legs
    const p = ((K.s / K.stride) % 1 + 1) % 1;
    updateLegs(p);

    // --- pose assembly: part matrices (also cached for the gate probe) ---
    const bob = 0.02 * Math.abs(Math.sin(2 * Math.PI * p)) * K.amp
      + 0.006 * Math.sin(performance.now() * 0.0022) * (1 - K.amp);
    const pelvisY = HIP_H + bob;
    const rx = fz, rz = -fx; // right vector (local +x world dir)
    const M = PV.m4;
    const parts = K.parts;

    for (let i = 0; i < 2; i++) {
      const leg = K.legs[i];
      const side = leg.side;
      const hip = [K.pos[0] + rx * side * 0.075, pelvisY, K.pos[2] + rz * side * 0.075];
      const dx = leg.foot[0] - hip[0], dy = leg.foot[1] - hip[1], dz = leg.foot[2] - hip[2];
      const fwd = dx * fx + dz * fz;
      const drop = -dy;
      // rotX(+a) sends the limb bottom to local -z; we need +fwd => a = atan2(-fwd, drop)
      const pitch = Math.atan2(-fwd, Math.max(0.05, drop));
      const len = Math.max(0.12, Math.hypot(fwd, drop));
      const mLeg = M.mul(M.trs(hip[0], hip[1], hip[2]),
        M.mul(M.rotY(K.yaw),
          M.mul(M.rotX(pitch), M.trs(0, 0, 0, 0.085, len, 0.085))));
      if (side < 0) parts.legL = mLeg; else parts.legR = mLeg;
      // foot slab stays flat on the ground plane
      parts['foot' + (side < 0 ? 'L' : 'R')] = M.mul(M.trs(leg.foot[0] + fx * 0.03, leg.foot[1] + 0.03, leg.foot[2] + fz * 0.03),
        M.mul(M.rotY(K.yaw), M.trs(0, 0, 0, 0.09, 0.06, 0.17)));
      // arm: opposite phase to same-side leg, swing about the shoulder
      const sh = [K.pos[0] + rx * side * 0.155, pelvisY + 0.31, K.pos[2] + rz * side * 0.155];
      const swing = Math.sin(2 * Math.PI * p + (side < 0 ? 0 : Math.PI) + Math.PI / 2) * 0.55 * K.amp;
      parts['arm' + (side < 0 ? 'L' : 'R')] = M.mul(M.trs(sh[0], sh[1], sh[2]),
        M.mul(M.rotY(K.yaw),
          M.mul(M.rotX(swing), M.trs(0, 0, 0, 0.055, 0.26, 0.055))));
    }
    // torso: slight forward lean while walking
    const lean = 0.10 * K.amp;
    parts.torso = M.mul(M.trs(K.pos[0], pelvisY + 0.19, K.pos[2]),
      M.mul(M.rotY(K.yaw), M.mul(M.rotX(lean), M.trs(0, 0, 0, 0.24, 0.34, 0.15))));
    // head + hair (nod down while admiring a flower)
    const headPitch = 0.06 + (K.lookAt ? 0.30 : 0);
    const hy = pelvisY + 0.47;
    parts.head = M.mul(M.trs(K.pos[0], hy, K.pos[2]),
      M.mul(M.rotY(K.yaw + K.headYaw), M.mul(M.rotX(headPitch), M.trs(0, 0, 0, 0.19, 0.20, 0.185))));
    parts.hairCap = M.mul(M.trs(K.pos[0] + fx * 0.005, hy + 0.055, K.pos[2] + fz * 0.005),
      M.mul(M.rotY(K.yaw + K.headYaw), M.trs(0, 0, 0, 0.205, 0.11, 0.20)));
    parts.hairBack = M.mul(M.trs(K.pos[0] - fx * 0.055, hy - 0.03, K.pos[2] - fz * 0.055),
      M.mul(M.rotY(K.yaw + K.headYaw), M.trs(0, 0, 0, 0.15, 0.15, 0.09)));
    parts.ponytail = M.mul(M.trs(K.pos[0] - fx * 0.115, hy - 0.02, K.pos[2] - fz * 0.115),
      M.mul(M.rotY(K.yaw + K.headYaw), M.trs(0, 0, 0, 0.06, 0.15, 0.06)));
    K.pelvisY = pelvisY;
  };

  function part(R, tpl, color, m) {
    R.setColor(color[0], color[1], color[2]);
    R.setModel(m);
    R.bind(tpl.vao);
    R.draw(tpl.count);
  }

  K.draw = function (R) {
    const m = K.parts;
    part(R, K.LIMB, COL.pants, m.legL);
    part(R, K.LIMB, COL.pants, m.legR);
    part(R, K.BOX, COL.shoes, m.footL);
    part(R, K.BOX, COL.shoes, m.footR);
    part(R, K.BOX, COL.shirt, m.torso);
    part(R, K.LIMB, COL.shirt, m.armL);
    part(R, K.LIMB, COL.shirt, m.armR);
    part(R, K.BOX, COL.skin, m.head);
    part(R, K.BOX, COL.hair, m.hairCap);
    part(R, K.BOX, COL.hair, m.hairBack);
    part(R, K.BOX, COL.hair, m.ponytail);
  };

  // gate probe: stance feet must be world-static; limb bottoms must reach feet
  K.probe = function () {
    const m = K.parts;
    return {
      s: +K.s.toFixed(4),
      dir: K.dir,
      idle: K.idleT > 0,
      amp: +K.amp.toFixed(3),
      pos: K.pos.slice(),
      tan: K.tan.slice(),
      yaw: +K.yaw.toFixed(4),
      headYaw: +K.headYaw.toFixed(4),
      footL: K.legs[0].foot.slice(),
      footR: K.legs[1].foot.slice(),
      stanceL: K.legs[0].stance,
      stanceR: K.legs[1].stance,
      legLBottom: applyM4(m.legL, [0, -1, 0]),
      legRBottom: applyM4(m.legR, [0, -1, 0]),
    };
  };

  K.state = function () {
    return {
      s: +K.s.toFixed(3),
      dir: K.dir,
      speed: K.speed,
      idle: K.idleT > 0,
      pos: K.pos.slice(),
      tan: K.tan.slice(),
      yaw: +K.yaw.toFixed(3),
    };
  };

  // test hook: force an idle stop at the nearest flower
  K.forceIdle = function () {
    const P = PV.Path;
    let best = null, bd = 1e9;
    for (let i = 0; i < P.flowerPts.length; i++) {
      const f = P.flowerPts[i];
      const d = Math.hypot(f[0] - K.pos[0], f[1] - K.pos[2]);
      if (d < bd) { bd = d; best = f; }
    }
    if (!best) return false;
    K.idleT = 3.0;
    K.lookAt = best;
    for (const leg of K.legs) {
      leg.stance = true;
      leg.anchor = [leg.foot[0], leg.foot[2]];
      leg.foot[1] = P.roadY;
    }
    return true;
  };

  K.reset = function () {
    K.s = 3.0; K.dir = 1; K.idleT = 0; K.walkT = 0; K.nextIdle = 8;
    K.amp = 0; K.headYaw = 0; K.lookAt = null;
    K.init(PV.Renderer.gl);
  };
})();