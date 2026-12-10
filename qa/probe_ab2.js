const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), sleep(30000).then(() => null)]);
    return r && r.result && r.result.result ? JSON.stringify(r.result.result.value) : 'TIMEOUT';
  };
  await send('Runtime.enable');
  console.log('A:', await ev('(function(){window.PV.__PVZ3D.setCam("close",true); window.PV.__PVZ3D.step(2); return window.PV.__PVZ3D.pushShot("dbg_h_A");})()'));
  console.log('B:', await ev('(function(){window.PV.Forest.__noHydr=true; window.PV.Forest.init(window.PV.Renderer.gl); window.PV.__PVZ3D.setCam("close",true); window.PV.__PVZ3D.step(2); return window.PV.__PVZ3D.pushShot("dbg_h_B");})()'));
  console.log('C:', await ev('(function(){window.PV.Grass.__noFlw2=true; window.PV.Grass.init(window.PV.Renderer.gl); window.PV.__PVZ3D.setCam("close",true); window.PV.__PVZ3D.step(2); return window.PV.__PVZ3D.pushShot("dbg_h_C");})()'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
