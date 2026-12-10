(function () {
  'use strict';
  const PV = window.PV;
  const canvas = document.getElementById('gl');
  const hud = document.getElementById('hud');
  if (!PV.Renderer.init(canvas)) {
    hud.textContent = 'WebGL2 unavailable in this browser';
    return;
  }
  PV.Arena.init(PV.Renderer.gl);
  PV.Mesh.init(PV.Renderer.gl);
  PV.TexGen.init(PV.Renderer.gl);
  PV.Rain3D.init(PV.Renderer.gl);
  PV.Sky.init(PV.Renderer.gl);
  PV.Forest.init(PV.Renderer.gl);
  PV.Grass.init(PV.Renderer.gl);
  PV.House.init();
  PV.Plants.init(PV.Renderer.gl);
  PV.Zombies.init(PV.Renderer.gl);
  PV.Cam.applyPreset('iso');
  let lastT = 0;

  let hover = null;
  let seedIdx = 0;
  let shovel = false;
  let rain = false;
  let rainSnd = false;
  let birdT = 4;
  let dropT = 0.3;
  let curCam = 'iso';
  // DOF strength per camera preset (close-up = cinematic blur)
  const DOFC = { iso: 0.15, tactical: 0.3, low: 0.05, close: 0.9 };
  const cds = [0, 0, 0, 0, 0];
  let dragging = false;
  let downX = 0, downY = 0, lastX = 0, lastY = 0;
  let fps = 0, frames = 0, fpsT = performance.now();

  const overlay = document.getElementById('overlay');
  const overlayText = document.getElementById('overlayText');
  const menu = document.getElementById('menu');
  const cards = [0, 1, 2, 3, 4].map((i) => document.getElementById('card' + i));
  const fills = [0, 1, 2, 3, 4].map((i) => document.getElementById('fill' + i));
  const shovelBtn = document.getElementById('shovelBtn');
  let menuOpen = true;
  let paused = false;

  function refreshHud() {
    hud.textContent = '☀ ' + Math.floor(PV.Econ.sun) +
      '  |  🚜 ' + PV.House.parkCount() +
      '  |  wave ' + PV.Waves.n + '/' + PV.Waves.cfg.count + ' ' + PV.Waves.level +
      (PV.Waves.bannerT > 0 ? ' incoming!' : '') +
      (paused ? ' paused' : '') +
      (shovel ? ' shovel:ON' : '') +
      '  |  1/2/3 seed, X shovel, P pause, R restart';
    for (let i = 0; i < PV.SEED_KEYS.length; i++) {
      const s = PV.SEEDS[PV.SEED_KEYS[i]];
      cards[i].classList.toggle('sel', i === seedIdx && !shovel);
      cards[i].classList.toggle('off', cds[i] > 0 || PV.Econ.sun < s.cost);
      fills[i].style.height = (cds[i] > 0 ? (cds[i] / s.cd) * 100 : 0) + '%';
    }
    shovelBtn.classList.toggle('sel', shovel);
    if (PV.Waves.state === 'won' || PV.Waves.state === 'lost') {
      overlayText.textContent = PV.Waves.state === 'won' ? '森林守住了！' : '僵尸吃掉了你的脑子…';
      overlay.style.display = 'flex';
    } else {
      overlay.style.display = 'none';
    }
  }
  refreshHud();

  function resetAll() {
    menu.style.display = 'none';
    menuOpen = false;
    PV.Plants.list.length = 0;
    PV.Zombies.list.length = 0;
    PV.Combat.peas.length = 0;
    PV.Econ.reset();
    PV.Waves.reset();
    PV.House.reset();
    seedIdx = 0;
    shovel = false;
    for (let i = 0; i < cds.length; i++) cds[i] = 0;
    refreshHud();
  }

  // shared plant path: cost + cooldown + add; returns false when blocked
  function plantAt(c, r, type) {
    const si = PV.SEED_KEYS.indexOf(type);
    const s = PV.SEEDS[type];
    if (si < 0 || cds[si] > 0 || PV.Econ.sun < s.cost) return false;
    PV.Econ.sun -= s.cost;
    cds[si] = s.cd;
    PV.Plants.add(c, r, type);
    return true;
  }

  function ndc(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    ];
  }

  // world point -> NDC [-1,1]
  function projectPoint(x, y, z) {
    const aspect = PV.Renderer.w / PV.Renderer.h;
    const proj = PV.m4.persp(PV.Cam.fov, aspect, 0.1, 100);
    const vp = PV.m4.mul(proj, PV.Cam.view);
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    return [cx / cw, cy / cw, cw];
  }

  // sun orb click? returns index or -1 (screen-space radius 40px)
  function pickOrb(n) {
    const rect = canvas.getBoundingClientRect();
    for (let i = 0; i < PV.Econ.list.length; i++) {
      const o = PV.Econ.list[i];
      const p = projectPoint(o.x, o.y, o.z);
      if (p[2] <= 0) continue;
      const px = (p[0] - n[0]) / 2 * rect.width;
      const py = (p[1] - n[1]) / 2 * rect.height;
      if (px * px + py * py < 40 * 40) return i;
    }
    return -1;
  }

  canvas.addEventListener('pointermove', function (e) {
    if (e.buttons & 1) {
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 4) dragging = true;
      if (dragging) {
        PV.Cam.yaw -= dx * 0.005;
        PV.Cam.pitch = Math.min(1.45, Math.max(0.12, PV.Cam.pitch + dy * 0.005));
        PV.Cam.goal.yaw = PV.Cam.yaw;
        PV.Cam.goal.pitch = PV.Cam.pitch;
      }
    }
    lastX = e.clientX; lastY = e.clientY;
    PV.Cam.update();
    const n = ndc(e);
    hover = PV.Cam.pickCell(n[0], n[1], PV.Renderer.w / PV.Renderer.h);
  });
  canvas.addEventListener('pointerdown', function (e) {
    PV.Audio.init();
    PV.Audio.rainBed(rain);
    PV.Audio.wind(0.35);
    downX = e.clientX; downY = e.clientY; lastX = e.clientX; lastY = e.clientY;
    dragging = false;
  });
  canvas.addEventListener('pointerup', function (e) {
    if (dragging) { dragging = false; return; }
    if (PV.Waves.state === 'won' || PV.Waves.state === 'lost') { resetAll(); return; }
    const n = ndc(e);
    const oi = pickOrb(n);
    if (oi >= 0) {
      PV.Econ.collect(oi);
      refreshHud();
      return;
    }
    const here = hover ? PV.Plants.at(hover[0], hover[1]) : null;
    if (shovel) {
      if (here) {
        PV.Plants.list = PV.Plants.list.filter((p) => p !== here);
        if (PV.Audio) PV.Audio.place();
      } else if (PV.Audio) {
        PV.Audio.deny();
      }
      refreshHud();
      return;
    }
    if (hover && !here) {
      if (plantAt(hover[0], hover[1], PV.SEED_KEYS[seedIdx])) {
        if (PV.Audio) PV.Audio.place();
      } else if (PV.Audio) {
        PV.Audio.deny();
      }
      refreshHud();
    }
    dragging = false;
  });
  overlay.addEventListener('pointerdown', function () { resetAll(); });
  Array.prototype.forEach.call(menu.querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () {
      PV.Waves.setLevel(b.getAttribute('data-lv'));
      menu.style.display = 'none';
      menuOpen = false;
      resetAll();
    });
  });
  Array.prototype.forEach.call(cards, function (c, i) {
    c.addEventListener('click', function () { seedIdx = i; shovel = false; refreshHud(); });
  });
  shovelBtn.addEventListener('click', function () { shovel = !shovel; refreshHud(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'r' || e.key === 'R') resetAll();
    else if (e.key === 'p' || e.key === 'P') { if (!menuOpen) { paused = !paused; PV.Renderer.pbTarget = paused ? 1 : 0; } }
    else if (e.key === 'm' || e.key === 'M') { PV.MOOD = PV.MOOD ? 0 : 1; PV.Renderer.setMood(PV.MOOD); }
    else if (e.key === '1') { seedIdx = 0; shovel = false; }
    else if (e.key === '2') { seedIdx = 1; shovel = false; }
    else if (e.key === '3') { seedIdx = 2; shovel = false; }
    else if (e.key === '4') { seedIdx = 3; shovel = false; }
    else if (e.key === '5') { seedIdx = 4; shovel = false; }
    else if (e.key === 'w' || e.key === 'W') rain = !rain;
    else if (e.key === 'x' || e.key === 'X') shovel = !shovel;
    else if (e.key === 'f' || e.key === 'F') PV.FILTER = ((PV.FILTER || 0) + 1) % 6;
    else if (e.key === 'q' || e.key === 'Q') {
      // manual quality step (low/med/high) + persist; resets auto ladder
      const order = ['low', 'med', 'high'];
      PV.QUALITY_KEY = order[(order.indexOf(PV.QUALITY_KEY) + 1) % 3];
      try { localStorage.setItem('pvz3d-q', PV.QUALITY_KEY); } catch (err) {}
      scaleIdx = 0; PV.Renderer.dprScale = 1; PV.Renderer.resize();
      slowSince = 0; fastSince = 0;
    }
    refreshHud();
  });
  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    PV.Cam.dist = Math.min(20, Math.max(4, PV.Cam.dist * (1 + e.deltaY * 0.001)));
    PV.Cam.goal.dist = PV.Cam.dist;
    PV.Cam.update();
  }, { passive: false });
  window.addEventListener('resize', function () { PV.Renderer.resize(); });

  function drawFrame(t) {
    const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
    lastT = t;
    PV.Renderer.setTime(t / 1000);
    PV.Renderer.setRain(rain ? 1 : 0, t / 1000);
    if (rain !== rainSnd) { rainSnd = rain; PV.Audio.rainBed(rain); }
    // bird chirp timer (HPT hud_audio :1152-1155): suppressed while raining
    birdT -= dt;
    if (birdT <= 0) {
      if (!rain && PV.Audio.ctx) PV.Audio.bird(0.5 + Math.random() * 0.5);
      birdT = 2.4 + Math.random() * 3.8;
    }
    // raindrop impact ticks while raining (HPT hud_audio :784)
    dropT -= dt;
    if (dropT <= 0) {
      if (rain && PV.Audio.ctx) PV.Audio.drop(0.4 + Math.random() * 0.6);
      dropT = 0.12 + Math.random() * 0.28;
    }
    const sim = !menuOpen && !paused;
    if (sim) {
      PV.Combat.update(dt);
      PV.Zombies.update(dt);
      PV.Plants.update(dt);
      PV.Econ.update(dt);
      PV.Waves.update(dt);
      PV.House.update(dt);
      for (let i = 0; i < cds.length; i++) if (cds[i] > 0) cds[i] = Math.max(0, cds[i] - dt);
    }
    PV.Cam.tick(dt);
    PV.Renderer.resize();
    const aspect = PV.Renderer.w / PV.Renderer.h;
    const proj = PV.m4.persp(PV.Cam.fov, aspect, 0.1, 100);
    const gl = PV.Renderer.gl;
    PV.Renderer.frame(proj, PV.Cam.view);
    PV.Renderer.drawSky();
    PV.Sky.draw(PV.Renderer);

    // opaque pass
    PV.Renderer.setModel(PV.m4.ident());
    // ground bypasses fog (its vDist misbehaves); flat moss color
    PV.Renderer.setUnlit(1);
    PV.Renderer.setColor(0.21, 0.28, 0.16);
    PV.Renderer.useTex('moss', 0.35, 1.5);
    PV.Arena.drawGround(gl);
    PV.Renderer.setUnlit(0);
    PV.Renderer.setColor(PV.COLORS.soil[0], PV.COLORS.soil[1], PV.COLORS.soil[2]);
    PV.Renderer.useTex('soil', 0.9, 2.5);
    PV.Arena.drawSoil(gl);
    // gravel verge band (HPT shoulder-gravel spirit)
    PV.Renderer.setColor(0.45, 0.43, 0.40);
    PV.Renderer.useTex('gravel', 2.4, 1.2);
    PV.Arena.drawVerge(gl);
    PV.Renderer.setColor(1, 1, 1);
    PV.Renderer.useTex('lawn', 1.1, 1.2);
    PV.Arena.drawLawn(gl);
    PV.Renderer.useTex(0);
    PV.Grass.draw(PV.Renderer);
    PV.Forest.draw(PV.Renderer);
    PV.House.draw(PV.Renderer);
    PV.House.drawMowers(PV.Renderer);
    PV.Plants.drawOpaque(PV.Renderer);
    PV.Zombies.draw(PV.Renderer);
    if (rain) PV.Rain3D.draw(PV.Renderer);
    PV.Combat.draw(PV.Renderer);
    PV.Econ.draw(PV.Renderer);

    // multiplicative shadow pass
    if (!PV.__noShadows) {
      PV.Renderer.beginMul();
      PV.Renderer.dapple(1, 0.9);
      PV.Plants.drawShadows(PV.Renderer);
      PV.Zombies.drawShadows(PV.Renderer, PV.Mesh.getQuad());
      PV.Renderer.dapple(0);
      PV.Renderer.endBlend();
    }
    // alpha blend: hover highlight
    if (hover) {
      PV.Renderer.beginBlend();
      const cc = PV.cellCenter(hover[0], hover[1]);
      PV.Renderer.setModel(PV.m4.trs(cc[0], 0.02, cc[2], PV.GRID.cell * 0.96, 1, PV.GRID.cell * 0.96));
      PV.Renderer.setColor(PV.COLORS.hover[0], PV.COLORS.hover[1], PV.COLORS.hover[2]);
      PV.Renderer.setAlpha(0.45);
      PV.Plants.drawQuad(PV.Renderer);
      PV.Renderer.setAlpha(1);
      PV.Renderer.endBlend();
    }
    // cinematic DOF per camera preset (HPT frame_post spirit)
    const ce = PV.Cam.eye, ct = PV.Cam.target;
    const fd = Math.hypot(ce[0] - ct[0], ce[1] - ct[1], ce[2] - ct[2]);
    PV.Renderer.setDof(fd, DOFC[curCam] !== undefined ? DOFC[curCam] : 0.15);
    PV.Renderer.endFrame();
    refreshHud();
  }

  let drawOff = false;
  // === slice 40: auto perf ladder — rAF-interval EMA drives render scale +
  // quality step-down so weak GPUs get relief without ops (HPT preset spirit)
  const SCALES = [1, 0.85, 0.7, 0.55];
  let emaMs = 16.7, lastLoopT = 0, bootT = 0, scaleIdx = 0, slowSince = 0, fastSince = 0;
  function perfTick(t) {
    if (!bootT) { bootT = t; lastLoopT = t; return; }
    const d = t - lastLoopT; lastLoopT = t;
    if (d > 0 && d < 500) emaMs = emaMs * 0.9 + d * 0.1;
    if (PV.__noAutoPerf || t < bootT + 12000) return;
    if (emaMs > 22) {
      fastSince = 0;
      if (!slowSince) slowSince = t;
      else if (t - slowSince > 2500) {
        slowSince = 0;
        if (scaleIdx < SCALES.length - 1) { scaleIdx++; PV.Renderer.dprScale = SCALES[scaleIdx]; PV.Renderer.resize(); }
        else if (PV.QUALITY_KEY === 'high') { PV.QUALITY_KEY = 'med'; PV.Renderer.resize(); }
        else if (PV.QUALITY_KEY === 'med') { PV.QUALITY_KEY = 'low'; PV.Renderer.resize(); }
      }
    } else if (emaMs < 12) {
      slowSince = 0;
      if (!fastSince) fastSince = t;
      else if (t - fastSince > 10000 && scaleIdx > 0) {
        scaleIdx--; fastSince = 0;
        PV.Renderer.dprScale = SCALES[scaleIdx]; PV.Renderer.resize();
      }
    } else { slowSince = 0; fastSince = 0; }
  }
  function loop(t) {
    perfTick(t);
    if (!drawOff) drawFrame(t);
    frames++;
    if (t - fpsT > 1000) { fps = frames; frames = 0; fpsT = t; }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  try {
    const q0 = localStorage.getItem('pvz3d-q');
    if (q0 && PV.QUALITY[q0]) PV.QUALITY_KEY = q0;
    PV.Renderer.resize();
  } catch (err) {}

  // test hooks (always on in slice 1; gate behind ?debug later if needed)
  PV.__PVZ3D = {
    perf: function () {
      return { fps: fps, ema: +emaMs.toFixed(1), scale: SCALES[scaleIdx], quality: PV.QUALITY_KEY };
    },
    stats: function () {
      return {
        plants: PV.Plants.list.length,
        zombies: PV.Zombies.list.length,
        peas: PV.Combat.peas.length,
        fps: fps,
        quality: PV.QUALITY_KEY,
        cam: [+PV.Cam.yaw.toFixed(2), +PV.Cam.pitch.toFixed(2), +PV.Cam.dist.toFixed(1)],
        hover: hover,
      };
    },
    place: function (c, r, type) { plantAt(c, r, type || 'pea'); refreshHud(); },
    setCam: function (k, snap) { curCam = k; PV.Cam.applyPreset(k, snap); },
    focusCell: function (c, r) { PV.Cam.focusCell(c, r); },
    // world cell -> NDC [-1,1] (z = clip w, must be > 0 when on screen)
    projectCell: function (c, r) {
      var cc = PV.cellCenter(c, r);
      return projectPoint(cc[0], 0, cc[2]);
    },
    projectOrb: function (i) {
      var o = PV.Econ.list[i];
      return o ? projectPoint(o.x, o.y, o.z) : null;
    },
    spawnZombie: function (row, x, type) { PV.Zombies.spawn(row, x, type); refreshHud(); },
    selectSeed: function (i) { seedIdx = i; shovel = false; },
    setShovel: function (b) { shovel = !!b; },
    seedState: function () { return { seedIdx: seedIdx, shovel: shovel, cds: cds.slice() }; },
    mowers: function () { return PV.House.state(); },
    spawnSun: function (x, z) { PV.Econ.spawn(x || 0, z || 0); refreshHud(); },
    econ: function () { return { sun: PV.Econ.sun, orbs: PV.Econ.list.length }; },
    waves: function () { return { n: PV.Waves.n, state: PV.Waves.state, queue: PV.Waves.queue, bannerT: +PV.Waves.bannerT.toFixed(1), level: PV.Waves.level, count: PV.Waves.cfg.count }; },
    menuOpen: function () { return menuOpen; },
    setPaused: function (b) { paused = !!b; },
    paused: function () { return paused; },
    setLevel: function (k) { PV.Waves.setLevel(k); },
    forceWave: function () { PV.Waves.start(); refreshHud(); },
    reset: function () { resetAll(); },
    shadows: function (on) { PV.__noShadows = !on; },
    tex: function () { return PV.TexGen.info(); },
    rain: function (b) { if (b === undefined) return rain; rain = b; },
    filter: function (f) { if (f === undefined) return PV.FILTER; PV.FILTER = f; },
    mood: function (v) { PV.MOOD = v; PV.Renderer.setMood(v); },
    pauseBlur: function (b) { PV.Renderer.pbTarget = b ? 1 : 0; },
    cardInfo: function () { return PV.Forest.cardInfo; },
    canopy: function (on) { PV.Forest.noCanopy = !on; },
    cardMode: function (m) { PV.Forest.cardMode = m; },
    draw: function (on) { drawOff = !on; },
    // QA: push a screenshot from inside the page to qa/cap_server.js (no CDP bulk transfer)
    pushShot: function (name) {
      const c = document.getElementById('gl');
      const url = c.toDataURL('image/png');
      return fetch('http://127.0.0.1:9226/shot?name=' + encodeURIComponent(name), {
        method: 'POST',
        body: url,
      }).then(function (r) { return r.ok; }).catch(function () { return false; });
    },
    post: function (on) { PV.Renderer.postOff = !on; },
    basis: function () { return { b: PV.Renderer.dbgBasis, view: Array.from(PV.Cam.view).slice(0, 4) }; },
    zombiesState: function () {
      return PV.Zombies.list.map((z) => ({ row: z.row, x: +z.x.toFixed(2), hp: Math.round(z.hp), state: z.state, slowT: +z.slowT.toFixed(2), type: z.type }));
    },
    step: function (n) {
      var t0 = performance.now();
      var count = n || 1;
      for (var i = 0; i < count; i++) drawFrame(t0 + i * 16.7);
      return PV.Plants.list.length;
    },
    version: PV.VERSION,
  };
})();