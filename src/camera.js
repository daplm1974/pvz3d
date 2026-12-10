(function () {
  'use strict';
  const PV = window.PV;
  const C = (PV.Cam = {
    yaw: 0.62, pitch: 0.85, dist: 12.0,
    target: [0, 0.6, 0],
    goal: { yaw: 0.62, pitch: 0.85, dist: 12.0, target: [0, 0.6, 0] },
    eye: [0, 0, 0], view: null,
    fov: 55 * Math.PI / 180,
    // === slice 41: follow mode (森林小路默认机位): main.js writes
    // goal.target/yaw from 笑笑 state every frame; this flag only tells the
    // input layer to skip drag-rotation (wheel zoom stays alive). ===
    follow: false,
  });

  C.applyPreset = function (k, snap) {
    const p = PV.CAM_PRESETS[k] || PV.CAM_PRESETS.iso;
    C.goal.yaw = p.yaw; C.goal.pitch = p.pitch; C.goal.dist = p.dist;
    C.goal.target = [0, 0.6, 0];
    if (snap) {
      C.yaw = p.yaw; C.pitch = p.pitch; C.dist = p.dist;
      C.target = [0, 0.6, 0];
    }
    C.update();
  };

  // focus a cell for a close-up (keeps current yaw)
  C.focusCell = function (c, r) {
    const cc = PV.cellCenter(c, r);
    C.goal.target = [cc[0], 0.7, cc[2]];
    C.goal.dist = 4.5;
    C.goal.pitch = 0.45;
  };

  // exponential smoothing toward goal; user drag/wheel writes both cur and goal
  C.tick = function (dt) {
    const k = 1 - Math.exp(-dt * 20);
    C.yaw += (C.goal.yaw - C.yaw) * k;
    C.pitch += (C.goal.pitch - C.pitch) * k;
    C.dist += (C.goal.dist - C.dist) * k;
    for (let i = 0; i < 3; i++) C.target[i] += (C.goal.target[i] - C.target[i]) * k;
    C.update();
  };

  C.update = function () {
    const cp = Math.cos(C.pitch), sp = Math.sin(C.pitch);
    C.eye = [
      C.target[0] + C.dist * cp * Math.sin(C.yaw),
      C.target[1] + C.dist * sp,
      C.target[2] + C.dist * cp * Math.cos(C.yaw),
    ];
    C.view = PV.m4.lookAt(C.eye, C.target, [0, 1, 0]);
  };

  // NDC ray for picking: nx, ny in [-1, 1], aspect = w/h
  C.ray = function (nx, ny, aspect) {
    const t = Math.tan(C.fov / 2);
    const f = PV.v3.norm(PV.v3.sub(C.target, C.eye));
    const r = PV.v3.norm(PV.v3.cross(f, [0, 1, 0]));
    const u = PV.v3.cross(r, f);
    const d = PV.v3.norm([
      r[0] * nx * t * aspect + u[0] * ny * t + f[0],
      r[1] * nx * t * aspect + u[1] * ny * t + f[1],
      r[2] * nx * t * aspect + u[2] * ny * t + f[2],
    ]);
    return { origin: C.eye, dir: d };
  };

  C.pickCell = function (nx, ny, aspect) {
    const rc = C.ray(nx, ny, aspect);
    if (Math.abs(rc.dir[1]) < 1e-6) return null;
    const t = -rc.origin[1] / rc.dir[1];
    if (t <= 0) return null;
    const x = rc.origin[0] + rc.dir[0] * t;
    const z = rc.origin[2] + rc.dir[2] * t;
    return PV.worldToCell(x, z);
  };
})();