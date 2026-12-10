// identify which pixels belong to the verge band: magenta overlay probe
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await Promise.race([
      send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }),
      sleep(30000).then(() => null),
    ]);
    return r && r.result && r.result.result ? r.result.result.value : 'TIMEOUT';
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break;
  }
  console.log('booted');
  console.log('verge:', await ev(
    'window.PV.Renderer.setColor(1,0,1);' +
    'window.PV.Renderer.useTex("gravel",2.4,1.2);' +
    'window.PV.Renderer.setModel(window.PV.m4.trs(0,0.6,0,1,1,1));' +
    'window.PV.Arena.drawVerge(window.PV.Renderer.gl);' +
    'window.PV.Renderer.setModel(window.PV.m4.ident());' +
    'window.PV.Renderer.setColor(0,1,0);' +
    'window.PV.Arena.drawVerge(window.PV.Renderer.gl);' +
    'window.PV.__PVZ3D.pushShot("dbg_verge_mag")'
  ));
  await sleep(1500);
  console.log('DONE');
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); process.exit(1); });