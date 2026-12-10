// probe step() exception with details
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
    if (r.result && r.result.exceptionDetails) return 'EXC: ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text);
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
  console.log('step(1) =>', await ev('window.PV.__PVZ3D.step(1)'));
  console.log('cam =>', await ev('JSON.stringify(window.PV.__PVZ3D.stats().cam)'));
  console.log('step(30) =>', await ev('window.PV.__PVZ3D.step(30)'));
  console.log('cam =>', await ev('JSON.stringify(window.PV.__PVZ3D.stats().cam)'));
  console.log('lastT vs now =>', await ev('JSON.stringify({last: window.PV.__dbgLastT || null})'));
  ws.close();
  console.log('DONE');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });