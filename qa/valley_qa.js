// valley v2 QA gate — CDP 9224 + cap_server 9226; same-task render+toDataURL only.
// usage: node qa/valley_qa.js
'use strict';
const CDP = 'http://127.0.0.1:9224';
const CAP = 'http://127.0.0.1:9226';
const FILE = 'file:///D:/xx/pvz3d/autumn_valley_truck.html';
const crypto = require('crypto');
const fs = require('fs');

let pass = 0, fail = 0;
const lines = [];
function ok(name, cond, extra) {
  if (cond) { pass++; lines.push('PASS ' + name + (extra ? '  ' + extra : '')); }
  else { fail++; lines.push('FAIL ' + name + (extra ? '  ' + extra : '')); }
}

(async () => {
  // file sha (deterministic deliverable hash)
  const buf = fs.readFileSync('D:/xx/pvz3d/autumn_valley_truck.html');
  const sha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  lines.push('sha256(16) ' + sha + '  bytes ' + buf.length);

  const list = await (await fetch(CDP + '/json/list')).json();
  const tab = list.find((x) => x.type === 'page');
  if (!tab) throw new Error('no page target');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(((m.params.exceptionDetails.exception || {}).description || '').slice(0, 220));
  };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return { exc: JSON.stringify(r.exceptionDetails).slice(0, 260) };
    return { val: r.result && r.result.result ? r.result.result.value : undefined };
  };
  const evv = async (x) => (await ev(x)).val;
  const boot = async (v) => {
    errs.length = 0;
    await send('Page.navigate', { url: FILE + '?v=' + v });
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 350));
      if ((await evv('!!window.__VALLEY')) === true) break;
    }
    return errs.slice();
  };

  // ---------- boot ----------
  let e0 = await boot(101);
  ok('boot no exceptions', e0.length === 0, e0[0] || '');
  const st0 = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())') || '{}');
  ok('state alive', st0.trees > 100 && st0.rocks > 0, 'trees=' + st0.trees + ' rocks=' + st0.rocks);
  ok('default weather goldmist', st0.weather === 'goldmist');
  // freeze rAF drift: all probes drive sim via step() only
  await evv('window.__VALLEY.pause(true)');

  // ---------- wheel no-slip probe ----------
  await evv('window.__VALLEY.step(240)');
  const wp = JSON.parse(await evv('JSON.stringify(window.__VALLEY.truckDbg())'));
  const slip = Math.abs(wp.wheelAng - wp.dist / 0.56);
  ok('wheel no-slip exact', slip < 1e-9, 'wheelAng=' + wp.wheelAng.toFixed(6) + ' dist/0.56=' + (wp.dist / 0.56).toFixed(6));
  const rpm = (wp.dist / 0.56) / 240 * 60 / (2 * Math.PI);
  lines.push('probe wheel: ground speed 7.0 m/s, wheel rpm ' + rpm.toFixed(2) + ' (radius 0.56)');

  // ---------- determinism (same steps -> same core fingerprint) ----------
  await evv('window.__VALLEY.reset()');
  await evv('window.__VALLEY.step(240)');
  const fp1 = await evv('window.__VALLEY.fingerprintCore()');
  e0 = await boot(102);
  await evv('window.__VALLEY.reset()');
  await evv('window.__VALLEY.step(240)');
  const fp2 = await evv('window.__VALLEY.fingerprintCore()');
  ok('sim deterministic across reloads', fp1 === fp2, fp1 === fp2 ? '' : fp1 + ' != ' + fp2);

  // ---------- water UV scroll probe (waterfall region pixel diff) ----------
  await evv('window.__VALLEY.setWeatherKey("clear")');
  const th = await evv('window.__VALLEY.th(46,26)');
  await evv(`window.__VALLEY.freeCam([46,${(th + 2.6).toFixed(2)},26],[24,6,56])`);
  const sample = async () => {
    await evv('window.__VALLEY.shot("qa_tmp")');
    const px = [];
    for (const [fx, fy] of [[0.40, 0.20], [0.42, 0.35], [0.44, 0.50], [0.42, 0.20], [0.44, 0.35]]) {
      px.push(await evv(`window.__VALLEY.readPx(${Math.round(758 * fx)},${Math.round(524 * (1 - fy))})`));
    }
    return px;
  };
  const s1 = await sample();
  await evv('window.__VALLEY.step(30)');
  const s2 = await sample();
  let diff = 0;
  for (let i = 0; i < s1.length; i++) for (let c = 0; c < 3; c++) diff = Math.max(diff, Math.abs(s1[i][c] - s2[i][c]));
  ok('water UV scroll visible', diff > 2.0, 'max channel diff=' + diff.toFixed(2));

  // ---------- 9-weather triple probe ----------
  const keys = ['drizzle', 'overcast', 'storm_break', 'downpour', 'dusk', 'dawn', 'goldmist', 'clear', 'mist'];
  const triples = [];
  for (const k of keys) {
    await evv(`window.__VALLEY.setWeatherKey(${JSON.stringify(k)})`);
    await evv('window.__VALLEY.step(2)');
    const sky = await evv(`window.__VALLEY.readPx(379, 480)`);
    const mid = await evv(`window.__VALLEY.readPx(379, 260)`);
    const st = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())'));
    triples.push({ k, sky: sky.slice(0, 3), mid: mid.slice(0, 3), wet: st.wetness });
  }
  let distinct = true, prev = null;
  for (const t of triples) {
    if (prev && t.sky.join() === prev.sky.join() && t.wet === prev.wet && t.mid.join() === prev.mid.join()) distinct = false;
    prev = t;
  }
  ok('9 weathers triple varies', distinct && triples.length === 9, triples.map((t) => t.k + ':' + t.wet).join(' '));
  lines.push('probe weather triples: ' + triples.map((t) => `${t.k} sky[${t.sky}] fog[${t.mid}] wet=${t.wet}`).join(' | '));
  // unknown key falls back to overcast
  await evv('window.__VALLEY.setWeatherKey("no_such_key")');
  ok('unknown weather -> overcast', (await evv('window.__VALLEY.state()')).weather === 'overcast');

  // ---------- rain density gating (ZERO far layer) ----------
  await evv('window.__VALLEY.setWeatherKey("goldmist")');
  await evv('window.__VALLEY.step(2)');
  const rDry = JSON.parse(await evv('JSON.stringify(window.__VALLEY.rainDbg())')).n;
  await evv('window.__VALLEY.setWeatherKey("downpour")');
  await evv('window.__VALLEY.step(2)');
  const rWet = JSON.parse(await evv('JSON.stringify(window.__VALLEY.rainDbg())')).n;
  ok('rain scales with density', rDry === 0 && rWet > 200, 'dry=' + rDry + ' downpour=' + rWet);

  // ---------- pause ----------
  await evv('window.__VALLEY.pause(true)');
  const p1 = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())')).simT;
  await new Promise((r) => setTimeout(r, 400));
  const p2 = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())')).simT;
  ok('pause freezes sim', p1 === p2);
  await evv('window.__VALLEY.pause(false)');

  // ---------- quality cycle ----------
  const q1 = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())')).tier;
  await evv('window.__VALLEY.cycleQualityKey(1)');
  const q2 = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())')).tier;
  ok('quality cycles', q1 !== q2, q1 + ' -> ' + q2);

  // ---------- GL error floor ----------
  const glErr = await evv('window.__VALLEY.gl.getError()');
  ok('gl error floor clean', glErr === 0, 'err=' + glErr);

  // ---------- perf ----------
  await evv('window.__VALLEY.setWeatherKey("downpour")');
  await new Promise((r) => setTimeout(r, 2500));
  const fps = JSON.parse(await evv('JSON.stringify(window.__VALLEY.state())')).fps;
  ok('fps >= 30 (headless)', fps >= 30, 'fps=' + fps.toFixed(1));

  // ---------- 4 deliverable screenshots ----------
  await evv('window.__VALLEY.setWeatherKey("goldmist")');
  await evv('window.__VALLEY.step(300)');
  const tp = JSON.parse(await evv('JSON.stringify(window.__VALLEY.truckDbg().pos)'));
  await evv(`window.__VALLEY.freeCam([${(tp[0] + 30).toFixed(1)},${(tp[1] + 24).toFixed(1)},${(tp[2] - 30).toFixed(1)}],[${tp[0].toFixed(1)},${(tp[1] + 2).toFixed(1)},${tp[2].toFixed(1)}])`);
  ok('shot v_iso', (await evv('window.__VALLEY.shot("v_iso")')) === true);
  // front closeup: stand in front of truck along -F
  await evv(`(() => { const t = window.__VALLEY.truckDbg(); const F = t.F; const p = t.pos; window.__VALLEY.freeCam([p[0] - F[0] * 12, window.__VALLEY.th(p[0] - F[0] * 12, p[2] - F[2] * 12) + 3.2, p[2] - F[2] * 12], [p[0], p[1] + 2.0, p[2]]); })()`);
  ok('shot v_front', (await evv('window.__VALLEY.shot("v_front")')) === true);
  const thf = await evv('window.__VALLEY.th(48,22)');
  await evv(`window.__VALLEY.freeCam([48,${(thf + 3.5).toFixed(2)},22],[24,5,58])`);
  ok('shot v_water', (await evv('window.__VALLEY.shot("v_water")')) === true);
  await evv('window.__VALLEY.setWeatherKey("storm_break")');
  await evv('window.__VALLEY.step(120)');
  await evv(`(() => { const t = window.__VALLEY.truckDbg(); const y = t.yaw; const R = [Math.cos(y), 0, -Math.sin(y)]; const p = t.pos; const ex = p[0] + R[0] * 11, ez = p[2] + R[2] * 11; window.__VALLEY.freeCam([ex, window.__VALLEY.th(ex, ez) + 4.5, ez], [p[0], p[1] + 1.8, p[2]]); })()`);
  ok('shot v_weather', (await evv('window.__VALLEY.shot("v_weather")')) === true);

  ws.close();
  console.log(lines.join('\n'));
  console.log(`\nGATE ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('GATE ERR', e.stack || e.message); process.exit(2); });