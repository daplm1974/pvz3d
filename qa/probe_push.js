// probe: page-pushed capture via cap_server (no CDP bulk transfer)
const fs = require('fs');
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
  await ev('window.PV.__PVZ3D.draw(false)');
  if (process.argv[2] === 'nocanopy') await ev('window.PV.__PVZ3D.canopy(false)');
  if (process.argv[2] === 'rain') await ev('window.PV.__PVZ3D.rain(true)');
  if (process.argv[2] === 'mood') await ev('window.PV.__PVZ3D.mood(1)');
  if (process.argv[2] === 'pause') { await ev('window.PV.__PVZ3D.pauseBlur(true)'); await ev('window.PV.__PVZ3D.step(90)'); }
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.setCam("iso")');
  await ev('window.PV.__PVZ3D.step(8)');
  console.log('push:', await ev('window.PV.__PVZ3D.pushShot("dbg_iso_nc")'));
  await ev('window.PV.__PVZ3D.setCam("close")');
  await ev('window.PV.__PVZ3D.step(8)');
  console.log('push2:', await ev('window.PV.__PVZ3D.pushShot("dbg_close_nc")'));
  await ev('window.PV.__PVZ3D.setCam("low")');
  await ev('window.PV.__PVZ3D.step(8)');
  console.log('push3:', await ev('window.PV.__PVZ3D.pushShot("dbg_tac_nc")'));
  await ev('window.PV.__PVZ3D.draw(true)');
  ws.close();
  console.log('DONE');
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });