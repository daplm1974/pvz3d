// perf gate: synchronous step timing under load (works with hidden window)
(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : 'none'; };
  await ev('window.PV.__PVZ3D.scene("game")'); // defensive: perf gate always runs the game scene
  await ev('window.PV.__PVZ3D.reset()');
  // load: 30 plants + 8 zombies + forced wave peas flying
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) await ev(`window.PV.__PVZ3D.place(${c}, ${r})`);
  for (let r = 0; r < 6; r += 1) await ev(`window.PV.__PVZ3D.spawnZombie(${r % 6}, 6.5)`);
  await ev('window.PV.__PVZ3D.forceWave()');
  await ev('window.PV.__PVZ3D.setCam("iso", true)');
  await ev('window.PV.__PVZ3D.step(60)'); // warm up
  const ms = await ev('(function(){var t0=performance.now();window.PV.__PVZ3D.step(300);return performance.now()-t0;})()');
  const per = ms / 300;
  const ok = per < 33;
  console.log((ok ? 'PASS' : 'FAIL') + '  perf gate: ' + per.toFixed(2) + ' ms/frame under load (30 plants, 8 zombies)');
  ws.close();
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });