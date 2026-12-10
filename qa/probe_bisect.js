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
    return r && r.result && r.result.result ? r.result.result.value : 'TIMEOUT';
  };
  await send('Runtime.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) { await sleep(500); if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break; }
  console.log('noHyd:', await ev('(function(){window.PV.Forest.__noHydr=true; window.PV.Forest.init(window.PV.Renderer.gl); window.PV.__PVZ3D.step(2); return window.PV.__PVZ3D.pushShot("dbg_b_noHyd");})()'));
  console.log('noSnag:', await ev('(function(){window.PV.Forest.__noHydr=false; window.PV.Forest.__noSnag=true; window.PV.Forest.init(window.PV.Renderer.gl); window.PV.__PVZ3D.step(2); return window.PV.__PVZ3D.pushShot("dbg_b_noSnag");})()'));
  console.log('noBam:', await ev('(function(){window.PV.Forest.__noSnag=false; window.PV.Forest.__noBam=true; window.PV.Forest.init(window.PV.Renderer.gl); window.PV.__PVZ3D.step(2); return window.PV.__PVZ3D.pushShot("dbg_b_noBam");})()'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
