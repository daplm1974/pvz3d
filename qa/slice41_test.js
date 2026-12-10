// slice 41 gate: 森林小路场景 — 天气整表契约 / keep-out 审计 / 足置式行走
// 不打滑探针 / 相机模式 / 天气三要素同变 / 场景往返 / path 场景 perf。
// 运行前提：Edge CDP 9224 已开 pvz3d 页面（start-pvz3d.bat 或 headless 同款）。
(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true });
    if (r.exceptionDetails) throw new Error('EVAL: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.reload', { ignoreCache: true });
  let booted = false;
  for (let i = 0; i < 60; i++) {
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) { booted = true; break; }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!booted) { console.log('NO HOOKS after reload'); process.exit(3); }

  let pass = 0, fail = 0;
  const ok = (name, cond, extra) => {
    if (cond) { pass++; console.log('  ok  ' + name); }
    else { fail++; console.log('FAIL  ' + name + (extra !== undefined ? ' — ' + extra : '')); }
  };

  // --- 1. modules + road ---
  ok('modules loaded (Path/Char/Weather/table)', (await ev('!!(PV.Path && PV.Char && PV.Weather && PV.WEATHER_PRESETS)')) === true);
  const info = await ev('PV.__PVZ3D.pathInfo()');
  ok('road spline len > 30m', info.roadLen > 30, 'len=' + info.roadLen);
  ok('trees placed >= 10', info.counts.trees >= 10, JSON.stringify(info.counts));
  ok('shrubs placed >= 6', info.counts.shrubs >= 6, JSON.stringify(info.counts));
  ok('ferns instanced >= 20', info.counts.ferns >= 20, JSON.stringify(info.counts));
  ok('flowers instanced >= 12', info.counts.flowers >= 12, JSON.stringify(info.counts));
  ok('verge pebbles instanced >= 40', info.counts.pebbles >= 40, JSON.stringify(info.counts));
  ok('canopy cards + trunks built', info.counts.cards > 500 && info.counts.trunks > 100, JSON.stringify(info.counts));

  // --- 2. keep-out audit (scene-placement-audit) ---
  ok('keep-out violations == 0', info.audit.violations.length === 0, JSON.stringify(info.audit.violations.slice(0, 3)));
  ok('tree min dist > halfW+1.7', info.audit.minDist.tree > 0.85 + 1.7 - 0.02, 'minTree=' + info.audit.minDist.tree);
  ok('shrub min dist > halfW+1.0', info.audit.minDist.shrub > 0.85 + 1.0 - 0.02, 'minShrub=' + info.audit.minDist.shrub);
  ok('fern/flw min dist > halfW+0.30', info.audit.minDist.fern > 0.85 + 0.30 - 0.02 && info.audit.minDist.flw > 0.85 + 0.30 - 0.02,
    'fern=' + info.audit.minDist.fern + ' flw=' + info.audit.minDist.flw);

  // --- 3. weather table field contract (pack/01: 15+ fields isomorphic) ---
  const table = await ev(`(function(){
    var ks = Object.keys(PV.WEATHER_PRESETS);
    var F = ['dir','color','hemiSky','hemiGround','fogColor','skyZenith','skyMid','skyHorizon',
             'cloudBright','cloudDark','tyndallColor','tyndallStrength','exposure','rainDensity','rainOpacity','wetness'];
    var bad = [];
    for (var i = 0; i < ks.length; i++) {
      var p = PV.WEATHER_PRESETS[ks[i]];
      for (var j = 0; j < F.length; j++) {
        var v = p[F[j]];
        if (v === undefined) bad.push(ks[i] + ':' + F[j] + ':missing');
        else if (Array.isArray(v) && v.length !== 3) bad.push(ks[i] + ':' + F[j] + ':len');
        else if (!Array.isArray(v) && typeof v !== 'number') bad.push(ks[i] + ':' + F[j] + ':type');
      }
    }
    return { n: ks.length, bad: bad };
  })()`);
  ok('9 weather tiers in table', table.n === 9, 'n=' + table.n);
  ok('field contract 16 fields x 9 tiers', table.bad.length === 0, table.bad.join(','));
  ok('unknown key -> overcast fallback', (await ev('PV.Weather.apply("zzz_nope")')) === 'overcast');

  // --- 4. scene switch + default follow camera ---
  ok('setScene(path) ok', (await ev('PV.__PVZ3D.scene("path")')) === true && (await ev('PV.SCENE')) === 'path');
  ok('default cam mode = follow', (await ev('PV.__PVZ3D.camMode()')) === 'follow');

  // --- 5. walking + foot-planting no-slip probe ---
  await ev('PV.__PVZ3D.step(30)');
  const s0 = await ev('PV.__PVZ3D.charState()');
  await ev('PV.__PVZ3D.step(60)');
  const s1 = await ev('PV.__PVZ3D.charState()');
  const ds = s1.s - s0.s;
  ok('char advances along spline', Math.abs(ds) > 0.5, 'ds=' + ds.toFixed(3));
  // body displacement synced with road tangent at walk speed
  const tSync = await ev(`(function(){
    var a = PV.Char.state();
    PV.__PVZ3D.step(30);
    var b = PV.Char.state();
    var dx = b.pos[0] - a.pos[0], dz = b.pos[2] - a.pos[2];
    var dist = Math.hypot(dx, dz);
    var tan = a.tan;
    var dot = dist > 1e-4 ? (dx * tan[0] + dz * tan[1]) / dist * (b.dir >= a.dir ? 1 : -1) : 0;
    return { dist: dist, dot: dot, expected: PV.Char.speed * 0.5 };
  })()`);
  ok('displacement || tangent (dot > 0.9)', tSync.dot > 0.9, 'dot=' + tSync.dot.toFixed(3));
  ok('speed ~ configured (0.7-1.4x)', tSync.dist > tSync.expected * 0.7 && tSync.dist < tSync.expected * 1.4,
    'dist=' + tSync.dist.toFixed(3) + ' expected=' + tSync.expected.toFixed(3));
  // stance foot world-static across consecutive frames (no slip), foot on road
  const slip = await ev(`(function(){
    var worstL = 0, worstR = 0, nL = 0, nR = 0, offRoad = 0, n = 0;
    var prevL = null, prevR = null;
    for (var i = 0; i < 60; i++) {
      PV.__PVZ3D.step(1);
      var pr = PV.Char.probe();
      if (pr.stanceL) {
        n++;
        var d = PV.Path.distToRoad(pr.footL[0], pr.footL[2]);
        if (d > 1.05) offRoad++;
        if (prevL) { worstL = Math.max(worstL, Math.hypot(pr.footL[0] - prevL[0], pr.footL[2] - prevL[2])); }
        prevL = pr.footL;
      } else prevL = null;
      if (pr.stanceR) {
        var d2 = PV.Path.distToRoad(pr.footR[0], pr.footR[2]);
        if (d2 > 1.05) offRoad++;
        if (prevR) { worstR = Math.max(worstR, Math.hypot(pr.footR[0] - prevR[0], pr.footR[2] - prevR[2])); }
        prevR = pr.footR;
      } else prevR = null;
      if (pr.stanceL) nL++;
      if (pr.stanceR) nR++;
    }
    return { worstL: worstL, worstR: worstR, nL: nL, nR: nR, offRoad: offRoad, n: n };
  })()`);
  ok('stance frames observed (both legs)', slip.nL > 5 && slip.nR > 5, JSON.stringify(slip));
  ok('LEFT foot no-slip (drift < 1cm)', slip.worstL < 0.01, 'worstL=' + slip.worstL.toFixed(4));
  ok('RIGHT foot no-slip (drift < 1cm)', slip.worstR < 0.01, 'worstR=' + slip.worstR.toFixed(4));
  ok('stance feet on road corridor', slip.offRoad === 0, 'offRoad=' + slip.offRoad + '/' + slip.n);
  // limb bottoms reach the planted feet (rig binds to foot anchors)
  const bind = await ev(`(function(){
    PV.__PVZ3D.step(1);
    var pr = PV.Char.probe();
    var f = pr.stanceL ? pr.footL : pr.footR;
    var b = pr.stanceL ? pr.legLBottom : pr.legRBottom;
    return Math.hypot(f[0] - b[0], f[2] - b[2]);
  })()`);
  ok('limb bottom == foot anchor (< 3cm)', bind < 0.03, 'gap=' + bind.toFixed(4));

  // --- 6. idle: stop to look at flowers ---
  const idleOn = await ev('PV.Char.forceIdle()');
  ok('forceIdle finds a flower', idleOn === true);
  await ev('PV.__PVZ3D.step(20)');
  const idleState = await ev('PV.Char.probe()');
  ok('idle pose engaged', idleState.idle === true);
  ok('head turned toward flower', Math.abs(idleState.headYaw) > 0.05, 'headYaw=' + idleState.headYaw);
  await ev('PV.__PVZ3D.step(260)'); // idle 3.0s -> resume
  ok('walk resumes after idle', (await ev('PV.Char.probe()')).idle === false);

  // --- 7. camera modes ---
  for (const m of ['iso', 'tactical', 'follow']) {
    await ev(`PV.__PVZ3D.camMode(${JSON.stringify(m)})`);
    await ev('PV.__PVZ3D.step(20)');
    const eyeOk = await ev('(function(){var e=PV.Cam.eye;return isFinite(e[0])&&isFinite(e[1])&&isFinite(e[2]);})()');
    const tgtOk = await ev('(function(){var g=PV.Cam.goal.target,c=PV.Char.state().pos;return Math.hypot(g[0]-c[0],g[2]-c[2])<1.5;})()');
    ok('cam mode ' + m + ': eye finite + target tracks 笑笑', eyeOk === true && tgtOk === true, m);
  }

  // --- 8. weather per-tier: sky/fog/wetness three elements change together ---
  const tiers = await ev(`(function(){
    var keys = ['drizzle','overcast','storm_break','downpour','dusk','dawn','goldmist','clear','mist'];
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      PV.Weather.apply(keys[i]);
      PV.__PVZ3D.step(2);
      var st = PV.Weather.state();
      out.push({ key: st.key, sky: st.sky, fog: st.fog, wet: st.wet, rainV: st.rainV });
    }
    return out;
  })()`);
  ok('all 9 tiers applied', tiers.length === 9 && tiers.every((x) => x.sky && x.fog));
  const skySet = new Set(tiers.map((x) => x.sky.join(',')));
  const fogSet = new Set(tiers.map((x) => x.fog.join(',')));
  const wetSet = new Set(tiers.map((x) => x.wet));
  ok('sky 3-layer distinct per tier (>=8)', skySet.size >= 8, 'distinct=' + skySet.size);
  ok('fog color distinct per tier (>=8)', fogSet.size >= 8, 'distinct=' + fogSet.size);
  ok('wetness distinct per tier (>=7)', wetSet.size >= 7, 'distinct=' + wetSet.size);
  ok('clear tier: no rain streaks', tiers.find((x) => x.key === 'clear').rainV === 0);
  ok('rain tiers: streaks on', tiers.filter((x) => x.key !== 'clear').every((x) => x.rainV > 0));

  // --- 9. auto-cycle ---
  const autoKey0 = await ev('PV.Weather.key');
  await ev('PV.Weather.tick(13)'); // exceed autoEvery=12 in one shot
  ok('auto tick requires auto on (no change)', (await ev('PV.Weather.key')) === autoKey0);
  await ev('PV.Weather.setAuto(true); PV.Weather.tick(13)');
  ok('auto-cycle advances tier', (await ev('PV.Weather.key')) !== autoKey0);
  await ev('PV.Weather.setAuto(false)');

  // --- 10. GL error floor (registered deviation D6): a pre-existing 2/frame
  // INVALID_OPERATION (1282) is present in the slice-40 build in BOTH scenes
  // (verified by stash-and-measure) — rendering/screenshots unaffected. The
  // honest slice-41 gate is regression-based: weather/filter/quality/scene ops
  // must not ADD error sources above the game-scene baseline. ---
  const glRates = await ev(`(function(){
    function rate(nFrames) {
      var gl = PV.Renderer.gl, e, total = 0;
      do { e = gl.getError(); } while (e !== 0);
      for (var i = 0; i < nFrames; i++) {
        PV.__PVZ3D.step(1);
        do { e = gl.getError(); if (e !== 0) total++; } while (e !== 0);
      }
      return total;
    }
    var out = {};
    PV.__PVZ3D.scene('game');
    PV.__PVZ3D.step(5);
    out.game = rate(6) / 6;
    PV.Weather.apply('goldmist');
    PV.__PVZ3D.scene('path');
    PV.__PVZ3D.step(4);
    out.pathWeather = rate(4) / 4;
    var ft = 0;
    for (var i = 0; i < 6; i++) { PV.FILTER = i; ft += rate(1); }
    out.pathFilters = ft / 6;
    PV.FILTER = 0;
    var qt = 0;
    var order = ['low', 'med', 'high'];
    for (var j = 0; j < 3; j++) { PV.QUALITY_KEY = order[j]; PV.Renderer.resize(); qt += rate(2); }
    out.pathQuality = qt / 6;
    PV.QUALITY_KEY = 'med'; PV.Renderer.resize();
    return out;
  })()`);
  ok('GL floor: game baseline measured', typeof glRates.game === 'number' && glRates.game >= 0, JSON.stringify(glRates));
  ok('path scene adds no new GL errors', glRates.pathWeather <= glRates.game + 0.01, JSON.stringify(glRates));
  ok('6 filter ids add no new GL errors', glRates.pathFilters <= glRates.game + 0.01, JSON.stringify(glRates));
  ok('quality ladder adds no new GL errors', glRates.pathQuality <= glRates.game + 0.01, JSON.stringify(glRates));

  // --- 11. path-scene perf (集显目标 >=30fps => <33ms/frame) ---
  await ev('PV.QUALITY_KEY = "med"; PV.Renderer.resize();');
  await ev('PV.__PVZ3D.step(60)'); // warm up
  const ms = await ev('(function(){var t0=performance.now();PV.__PVZ3D.step(180);return performance.now()-t0;})()');
  const per = ms / 180;
  ok('path scene perf < 33ms/frame', per < 33, per.toFixed(2) + ' ms/frame');

  // --- 12. scene roundtrip back to game (wet rig restored, error rate at floor) ---
  ok('setScene(game) ok', (await ev('PV.__PVZ3D.scene("game")')) === true && (await ev('PV.SCENE')) === 'game');
  await ev('PV.__PVZ3D.reset(); PV.__PVZ3D.step(10)');
  const gameRate = await ev(`(function(){
    PV.Renderer.setRain(0, 0);
    var gl = PV.Renderer.gl, e, total = 0;
    do { e = gl.getError(); } while (e !== 0);
    for (var i = 0; i < 6; i++) { PV.__PVZ3D.step(1); do { e = gl.getError(); if (e !== 0) total++; } while (e !== 0); }
    return total / 6;
  })()`);
  ok('game scene resumes at baseline error rate', gameRate <= glRates.game + 0.01, 'game=' + gameRate + ' baseline=' + glRates.game);

  console.log((fail === 0 ? 'PASS' : 'FAIL') + '  slice41 gate: ' + pass + ' pass, ' + fail + ' fail');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });