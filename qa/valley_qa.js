// valley_qa.js — gate for the standalone autumn_valley_truck.html animation.
// Host 通检 item 5: self-built asserts + perf + screenshot triad.
// Usage: node qa/valley_qa.js   (needs headless Edge on CDP 9224 + cap_server on 9226)
'use strict';
const URL = 'file:///D:/xx/pvz3d/autumn_valley_truck.html';
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ok  ' + msg); } else { fail++; console.log('  FAIL ' + msg); } };

(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page');
  if (!t) { console.log('no CDP page target'); process.exit(1); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(((m.params.exceptionDetails.exception || {}).description || '').slice(0, 200));
  };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return { exc: JSON.stringify(r.exceptionDetails).slice(0, 300) };
    return { v: r.result && r.result.result ? r.result.result.value : undefined };
  };
  await send('Runtime.enable');
  await send('Page.navigate', { url: URL });
  await new Promise((r) => setTimeout(r, 3500));
  for (let i = 0; i < 30; i++) { const h = await ev('!!window.__VALLEY'); if (h.v === true) break; await new Promise((r) => setTimeout(r, 400)); }

  console.log('valley_qa:');
  ok((await ev('!!window.__VALLEY')).v === true, 'boot hooks present');
  ok(errs.length === 0, 'no page exceptions (' + errs.slice(0, 1).join('') + ')');
  await ev('window.__VALLEY.pause(true)'); // QA: step() becomes the only clock driver

  const s0 = (await ev('JSON.stringify(window.__VALLEY.state())')).v;
  const st0 = JSON.parse(s0);
  ok(st0.roadLen > 200, 'road spline length ' + Math.round(st0.roadLen) + 'm > 200');
  ok(st0.trees >= 100, 'trees instanced ' + st0.trees);
  ok(st0.rocks >= 40, 'rocks instanced ' + st0.rocks);

  // deterministic sim: 120 steps of 1/60 => +2.0s
  await ev('window.__VALLEY.step(120)');
  const st1 = JSON.parse((await ev('JSON.stringify(window.__VALLEY.state())')).v);
  ok(Math.abs((st1.simT - st0.simT) - 2.0) < 1e-6, 'sim clock exact: +' + (st1.simT - st0.simT).toFixed(4) + 's');
  ok(st1.truckS > st0.truckS, 'truck advances along spline (' + st0.truckS.toFixed(1) + ' -> ' + st1.truckS.toFixed(1) + ')');
  ok(st1.alive > 50, 'dust particles alive ' + st1.alive);

  // camera phase cycle: oblique(0) -> front(1) -> oblique(0) over 26s
  ok(st1.phase === 0, 'phase 0 early in cycle');
  await ev('window.__VALLEY.step(Math.round(11 * 60))');
  ok(JSON.parse((await ev('JSON.stringify(window.__VALLEY.state())')).v).phase === 1, 'phase 1 mid cycle (front-centered)');
  await ev('window.__VALLEY.step(Math.round(10 * 60))');
  await ev('(function(){ for (var i = 0; i < 30 * 60; i++) { window.__VALLEY.step(1); if (window.__VALLEY.state().phase === 0) return true; } return false; })()');
  ok(JSON.parse((await ev('JSON.stringify(window.__VALLEY.state())')).v).phase === 0, 'phase returns to 0 (wrap of cycle)');

  // screenshot triad (cap_server 9226): follow / front / env(waterfall)
  const sh1 = (await ev('window.__VALLEY.shot("g_follow")')).v;
  await ev('(function(){ for (var i = 0; i < 26 * 60; i++) { window.__VALLEY.step(1); if (window.__VALLEY.state().phase === 1) return true; } return false; })()');
  const sh2 = (await ev('window.__VALLEY.shot("g_front")')).v;
  await ev('window.__VALLEY.noCamUpdate(true)');
  await ev('window.__VALLEY.freeCam([8, 12, 30], [24, 10, 56])');
  await ev('window.__VALLEY.step(1)');
  const sh3 = (await ev('window.__VALLEY.shot("g_env")')).v;
  ok(sh1 === true && sh2 === true && sh3 === true, 'three screenshots pushed to cap_server');
  const perfRaw = await ev(`(function(){
    var gl = window.__VALLEY.gl;
    var n = 0, t0 = performance.now();
    for (var i = 0; i < 60; i++) { window.__VALLEY.step(1); n += gl.getError(); }
    return JSON.stringify({ ms: (performance.now() - t0) / 60, err: n });
  })()`);
  const pf = perfRaw.v ? JSON.parse(perfRaw.v) : null;
  ok(pf !== null, 'perf probe ran' + (pf ? '' : ' (' + (perfRaw.exc || '?') + ')'));
  if (pf) {
    ok(pf.ms < 33, 'frame time ' + pf.ms.toFixed(2) + 'ms < 33ms');
    ok(pf.err <= 60 * 0.02, 'GL errors over 60 frames: ' + pf.err);
  }

  console.log('valley_qa: ' + pass + ' pass, ' + fail + ' fail');
  ws.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('valley_qa: harness error ' + e.message); process.exit(1); });