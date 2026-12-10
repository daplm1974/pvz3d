// step-by-step bisect of the iso canopy-off capture (probe pattern that works)
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  console.log('target ok');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  console.log('ws open');
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : 'ERR';
  };
  await send('Runtime.enable');
  await send('Page.enable');
  console.log('enabled');
  await send('Page.reload', { ignoreCache: true });
  console.log('reloaded');
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break;
  }
  console.log('booted');
  const mode = process.argv[2] || 'off';
  if (mode === 'off') console.log('canopy:', await ev('window.PV.__PVZ3D.canopy(false)'));
  console.log('reset:', await ev('window.PV.__PVZ3D.reset()'));
  console.log('setcam:', await ev('window.PV.__PVZ3D.setCam("iso")'));
  await ev('window.PV.__PVZ3D.draw(false)');
  await sleep(300);
  console.log('step:', await ev('window.PV.__PVZ3D.step(8)'));
  await sleep(200);
  console.log('ping:', await ev('1+1'));
  const t0 = Date.now();
  const shot = await Promise.race([
    send('Page.captureScreenshot', { format: 'png' }),
    sleep(25000).then(() => null),
  ]);
  console.log('capture after', Date.now() - t0, 'ms');
  if (shot && shot.result && shot.result.data) {
    const p = 'D:\\xx\\pvz3d\\qa_out\\dbg_iso_nc.png';
    fs.writeFileSync(p, Buffer.from(shot.result.data, 'base64'));
    console.log('saved', p, fs.statSync(p).size);
  } else {
    console.log('capture failed');
  }
  ws.close();
  console.log('DONE');
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });