// iso shot with leaf-card canopy disabled (bisect the iso streak artifact)
const fs = require('fs');
console.log('START');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  let target = null;
  for (let i = 0; i < 30; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
      target = list.find((t) => t.type === 'page' && t.url.includes('pvz3d'));
      if (target) break;
    } catch {}
    await sleep(1000);
  }
  if (!target) { console.error('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.reload', { ignoreCache: true });
  let booted = false;
  for (let i = 0; i < 60; i++) {
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) { booted = true; break; }
    await sleep(500);
  }
  if (!booted) { console.error('NO HOOKS'); process.exit(3); }
  await ev('window.PV.__PVZ3D.canopy(false)');
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.setCam("iso")');
  await ev('window.PV.__PVZ3D.step(8)');
  await sleep(200);
  const url = await ev('(function(){var c=document.getElementById("gl");return c.toDataURL("image/png");})()');
  const p = 'D:\\xx\\pvz3d\\qa_out\\dbg_iso_nc.png';
  fs.writeFileSync(p, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved:', p, fs.statSync(p).size);
  ws.close();
  console.log('DONE');
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });