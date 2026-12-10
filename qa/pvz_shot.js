// Reload pvz3d, seed demo plants, capture 3 camera presets.
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const outDir = 'D:\\xx\\pvz3d\\qa_out';
  fs.mkdirSync(outDir, { recursive: true });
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
    if ((await ev('!!(window.PV.__PVZ3D)')) === true) { booted = true; break; }
    await sleep(500);
  }
  if (!booted) { console.error('NO HOOKS after reload'); process.exit(3); }
  console.log('booted:', await ev('window.PV.__PVZ3D.version'));
  await ev('(function(){var P=[[1,1],[2,3],[4,2],[5,4],[0,5],[7,0],[8,3]];for(var i=0;i<P.length;i++)window.PV.__PVZ3D.place(P[i][0],P[i][1]);return 1;})()');
  await sleep(800);
  for (const cam of ['iso', 'tactical', 'close']) {
    await ev(`window.PV.__PVZ3D.setCam(${JSON.stringify(cam)})`);
    await ev('window.PV.__PVZ3D.step(4)');
    await sleep(300);
    const url = await ev('(function(){var c=document.getElementById("gl");return c.toDataURL("image/png");})()');
    if (typeof url === 'string' && url.startsWith('data:image/png')) {
      const p = outDir + '\\slice1_' + cam + '.png';
      fs.writeFileSync(p, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
      console.log('saved:', p, fs.statSync(p).size);
    } else console.error('grab failed for', cam);
  }
  console.log('stats:', await ev('JSON.stringify(window.PV.__PVZ3D.stats())'));
  ws.close();
  console.log('DONE');
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });