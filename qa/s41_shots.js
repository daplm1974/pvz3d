// slice 41 screenshots: 3 张验收图 + 9 档天气各一张（pushShot -> cap_server 9226）
// 截图只走 pushShot（坑 #5/#9：CDP 批量 captureScreenshot 会杀渲染器）。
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
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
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
  if (!booted) { console.log('NO HOOKS'); process.exit(3); }

  const shot = async (name) => {
    const r = await ev(`PV.__PVZ3D.pushShot(${JSON.stringify(name)})`);
    console.log((r ? 'ok  ' : 'FAIL') + ' shot ' + name);
    if (!r) process.exitCode = 1;
  };

  await ev('PV.__PVZ3D.scene("path")');
  await ev('PV.Weather.apply("clear"); PV.__PVZ3D.weatherAuto(false);');
  // 1) iso panorama: whole winding road + forest bands
  await ev('PV.__PVZ3D.camMode("iso")');
  await ev('PV.__PVZ3D.step(60)');
  await shot('s41_iso');
  // 2) 笑笑 follow close-up (walk pose)
  await ev('PV.__PVZ3D.camMode("follow")');
  await ev('PV.__PVZ3D.step(120)');
  await shot('s41_follow');
  // 3) any-weather close-up: downpour follow (rain streaks + wet road + puddles)
  await ev('PV.Weather.apply("downpour")');
  await ev('PV.__PVZ3D.step(40)');
  await shot('s41_weather');
  // 9 tiers: iso panorama per tier (sky/fog/wetness must visibly change together)
  const keys = ['drizzle', 'overcast', 'storm_break', 'downpour', 'dusk', 'dawn', 'goldmist', 'clear', 'mist'];
  await ev('PV.__PVZ3D.camMode("iso")');
  for (const k of keys) {
    await ev(`PV.Weather.apply(${JSON.stringify(k)}); PV.__PVZ3D.step(30);`);
    await shot('s41_w_' + k);
  }
  // cleanup: back to game scene so later gates (perf_test) see a clean state
  await ev('PV.__PVZ3D.scene("game"); PV.__PVZ3D.reset(); PV.__PVZ3D.step(5);');
  console.log('s41 shots done');
  ws.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });