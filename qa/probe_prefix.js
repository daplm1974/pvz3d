// clone of slice4_shot prefix to find the silent exit
console.log('TOP');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  fs.mkdirSync('D:\\xx\\pvz3d\\qa_out', { recursive: true });
  let target = null;
  for (let i = 0; i < 30; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
      target = list.find((t) => t.type === 'page' && t.url.includes('pvz3d'));
      if (target) break;
    } catch {}
    await sleep(1000);
  }
  console.log('TGT', !!target);
  if (!target) { console.error('NO TARGET'); process.exit(2); }
  let ws = null;
  for (let i = 0; i < 6 && !ws; i++) {
    console.log('ws try', i);
    const cand = new WebSocket(target.webSocketDebuggerUrl);
    const opened = await Promise.race([
      new Promise((res) => { cand.onopen = () => res(true); cand.onerror = () => res(false); }),
      sleep(5000).then(() => false),
    ]);
    console.log('ws result', opened);
    if (opened) ws = cand;
    else { try { cand.close(); } catch {} await sleep(1000); }
  }
  if (!ws) { console.error('WS HANG'); process.exit(4); }
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;
  console.log('pre-pageenable');
  await send('Page.enable');
  console.log('page-enabled');
  await send('Runtime.enable');
  console.log('runtime-enabled');
  await send('Page.reload', { ignoreCache: true });
  console.log('reloaded');
  let booted = false;
  for (let i = 0; i < 60; i++) {
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) { booted = true; break; }
    await sleep(500);
  }
  console.log('booted', booted);
  if (process.env.DRAWOFF !== '0') { await ev('window.PV.__PVZ3D.draw(false)'); console.log('draw off'); }
  console.log('qual:', await ev('window.PV.QUALITY_KEY'));
  await ev('window.PV.QUALITY_KEY = "low"; window.PV.Renderer.resize();');
  console.log('qual2:', await ev('window.PV.QUALITY_KEY'));
  await ev('window.PV.__PVZ3D.reset()');
  console.log('reset');
  await ev('window.PV.__PVZ3D.setCam("iso")');
  console.log('setcam');
  await ev('window.PV.__PVZ3D.step(8)');
  console.log('step');
  await sleep(200);
  const shot = await Promise.race([
    send('Page.captureScreenshot', { format: 'png' }),
    sleep(20000).then(() => null),
  ]);
  console.log('screenshot', shot && shot.result ? 'ok' : 'fail');
  if (shot && shot.result && shot.result.data) {
    const p = 'D:\\xx\\pvz3d\\qa_out\\dbg_iso_nc.png';
    fs.writeFileSync(p, Buffer.from(shot.result.data, 'base64'));
    console.log('saved', p, fs.statSync(p).size);
  }
  await ev('window.PV.__PVZ3D.draw(true)');
  ws.close();
  console.log('DONE');
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });