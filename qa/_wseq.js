(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) return 'EXC ' + JSON.stringify(r.exceptionDetails).slice(0, 200); return r.result && r.result.result ? r.result.result.value : 'none'; };
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'file:///D:/xx/pvz3d/autumn_valley_truck.html?v=200' });
  await new Promise((r) => setTimeout(r, 3500));
  await ev('window.__VALLEY.pause(true)');
  await ev('window.__VALLEY.reset()');
  for (let s = 0; s < 40; s++) {
    if (s > 0) await ev('window.__VALLEY.step(60)');
    const nm = 'seq' + String(s).padStart(2, '0');
    await ev(`window.__VALLEY.shot("${nm}")`);
    const st = JSON.parse(await ev('JSON.stringify(window.__VALLEY.state())'));
    console.log(nm, 'simT=' + st.simT.toFixed(1), 's=' + st.truckS.toFixed(1), 'weather=' + st.weather, 'cam=' + st.cam[0].toFixed(1) + ',' + st.cam[2].toFixed(1));
  }
  ws.close();
})().catch((e) => { console.error('ERR', e.message); });
