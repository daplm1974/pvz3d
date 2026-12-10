// slice 3 silhouette shots: shaped plants + walking zombies, iso + close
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
    const cand = new WebSocket(target.webSocketDebuggerUrl);
    const opened = await Promise.race([
      new Promise((res) => { cand.onopen = () => res(true); cand.onerror = () => res(false); }),
      sleep(5000).then(() => false),
    ]);
    if (opened) ws = cand;
    else { try { cand.close(); } catch {} await sleep(1000); }
  }
  if (!ws) { console.error('WS HANG'); process.exit(4); }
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
  if (process.argv[2] === 'nopost') await ev('window.PV.__PVZ3D.post(false)');
  // pause rAF: synchronous step() frames only, no GPU backlog to stall captures
  await ev('window.PV.__PVZ3D.draw(false)');
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.place(2,2)');
  await ev('window.PV.__PVZ3D.place(2,3)');
  await ev('window.PV.__PVZ3D.place(4,4)');
  await ev('window.PV.__PVZ3D.spawnZombie(2, 2.8)');
  await ev('window.PV.__PVZ3D.spawnZombie(3, 3.4)');
  await ev('window.PV.__PVZ3D.spawnZombie(4, 2.2)');
  await ev('window.PV.__PVZ3D.step(40)');
  for (const cam of ['iso', 'close']) {
    await ev(`window.PV.__PVZ3D.setCam(${JSON.stringify(cam)})`);
    await ev('window.PV.__PVZ3D.step(6)');
    await sleep(200);
    const url = await ev('(function(){var c=document.getElementById("gl");return c.toDataURL("image/png");})()');
    if (typeof url === 'string' && url.startsWith('data:image/png')) {
      const p = 'D:\\xx\\pvz3d\\qa_out\\slice4_' + cam + '.png';
      fs.writeFileSync(p, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
      console.log('saved:', p, fs.statSync(p).size);
    } else console.error('grab failed', cam);
  }
  await ev('window.PV.__PVZ3D.shadows(false)');
  await ev('window.PV.__PVZ3D.setCam("iso")');
  await ev('window.PV.__PVZ3D.step(6)');
  await sleep(200);
  const url2 = await ev('(function(){var c=document.getElementById("gl");return c.toDataURL("image/png");})()');
  if (typeof url2 === 'string' && url2.startsWith('data:image/png')) {
    const p2 = 'D:\\xx\\pvz3d\\qa_out\\slice4_iso_noshadow.png';
    fs.writeFileSync(p2, Buffer.from(url2.slice(url2.indexOf(',') + 1), 'base64'));
    console.log('saved:', p2, fs.statSync(p2).size);
  }
  await ev('window.PV.__PVZ3D.shadows(true)');
  await ev('window.PV.__PVZ3D.draw(true)');
  console.log('stats:', await ev('JSON.stringify(window.PV.__PVZ3D.stats())'));
  ws.close();
  console.log('DONE');
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });