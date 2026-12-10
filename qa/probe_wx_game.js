// slice 42 probe: weather capability in the GAME scene (lawn defense)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); return; }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), sleep(25000).then(() => null)]);
    if (!r || !r.result) return 'TIMEOUT';
    const v = r.result.result ? r.result.result.value : JSON.stringify(r.result);
    return typeof v === 'string' ? v : JSON.stringify(v);
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === 'true') break;
  }
  console.log('scene:', await ev('window.PV.SCENE'));
  console.log('wx-off state:', await ev('JSON.stringify(window.PV.__PVZ3D.weatherState())'));
  console.log('push A:', await ev('window.PV.__PVZ3D.step(2), window.PV.__PVZ3D.pushShot("wx_game_default")'));
  console.log('apply:', await ev('window.PV.__PVZ3D.weather("downpour")'));
  console.log('wx-on state:', await ev('JSON.stringify(window.PV.__PVZ3D.weatherState())'));
  console.log('hud:', await ev('(function(){window.PV.__PVZ3D.step(1); return document.getElementById("hud").textContent.slice(0,80);})()'));
  console.log('push B:', await ev('window.PV.__PVZ3D.step(3), window.PV.__PVZ3D.pushShot("wx_game_downpour")'));
  ws.close();
  console.log('DONE');
}
main().catch((e) => { console.log('ERR', e.message); });