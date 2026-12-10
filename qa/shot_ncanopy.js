// capture close view with canopy cards disabled (bisect the streak artifact)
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
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break;
  }
  const mode = process.argv[2] || 'off';
  if (mode === 'off') await ev('window.PV.__PVZ3D.canopy(false)');
  else if (mode === 'solid') await ev('window.PV.__PVZ3D.cardMode(1)');
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.setCam("' + (process.argv[3] || 'close') + '", true)');
  await ev('window.PV.__PVZ3D.step(4)');
  const url = await ev('(function(){var c=document.getElementById("gl");return c.toDataURL("image/png");})()');
  const out = 'D:\\xx\\pvz3d\\qa_out\\dbg_' + mode + '.png';
  fs.writeFileSync(out, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved', out, fs.statSync(out).size);
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });