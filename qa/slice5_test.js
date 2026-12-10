// slice 5 test: picking round-trip at every preset + real mouse clicks + camera transitions + focus close-up
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('PASS  ' + name + (extra ? '  (' + extra + ')' : '')); }
  else { fail++; console.log('FAIL  ' + name + (extra ? '  (' + extra + ')' : '')); }
}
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
  // gate hygiene: pin the scene this suite assumes (page URL may carry #path)
  await ev('window.PV.__PVZ3D.scene("game")');
  await ev('window.PV.__PVZ3D.reset()');

  // 1. picking round-trip at every preset
  for (const p of ['iso', 'tactical', 'low', 'close']) {
    await ev(`window.PV.__PVZ3D.setCam(${JSON.stringify(p)}, true)`);
    await ev('window.PV.__PVZ3D.step(2)');
    const got = await ev('(function(){var pr=window.PV.__PVZ3D.projectCell(5,3);return JSON.stringify(window.PV.Cam.pickCell(pr[0],pr[1],window.PV.Renderer.w/window.PV.Renderer.h));})()');
    check('pick round-trip @ ' + p, got === '[5,3]', got);
  }

  // 2. real mouse click places plant at projected cell (two presets)
  for (const p of ['tactical', 'iso']) {
    await ev(`window.PV.__PVZ3D.setCam(${JSON.stringify(p)}, true)`);
    await ev('window.PV.__PVZ3D.step(2)');
    const px = await ev('(function(){var pr=window.PV.__PVZ3D.projectCell(2,1);var r=document.getElementById("gl").getBoundingClientRect();return JSON.stringify([r.left+(pr[0]+1)/2*r.width, r.top+(1-(pr[1]+1)/2)*r.height]);})()');
    const xy = JSON.parse(px);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: xy[0], y: xy[1] });
    await sleep(120);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: xy[0], y: xy[1], button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: xy[0], y: xy[1], button: 'left', clickCount: 1 });
    await ev('window.PV.__PVZ3D.step(2)');
    const placed = await ev('window.PV.Plants.at(2,1) !== null');
    check('mouse click places plant @ ' + p, placed === true);
  }

  // 3. transition: preset change eases, then settles
  await ev('window.PV.__PVZ3D.setCam("iso", true)');
  await ev('window.PV.__PVZ3D.setCam("tactical", false)');
  await ev('window.PV.__PVZ3D.step(2)');
  const mid = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.stats().cam)'));
  check('transition is gradual (mid != target)', Math.abs(mid[0] - 0) > 0.05, JSON.stringify(mid));
  await ev('window.PV.__PVZ3D.step(150)');
  const end = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.stats().cam)'));
  check('transition settles at target', Math.abs(end[0] - 0) < 0.02 && Math.abs(end[1] - 1.3) < 0.02, JSON.stringify(end));

  // 4. focus close-up keeps picking valid
  await ev('window.PV.__PVZ3D.focusCell(5, 3)');
  await ev('window.PV.__PVZ3D.step(150)');
  const got2 = await ev('(function(){var pr=window.PV.__PVZ3D.projectCell(5,3);return JSON.stringify(window.PV.Cam.pickCell(pr[0],pr[1],window.PV.Renderer.w/window.PV.Renderer.h));})()');
  check('picking valid after focus close-up', got2 === '[5,3]', got2);
  await ev('window.PV.__PVZ3D.step(4)');
  const url = await ev('window.PV.__PVZ3D.pushShot("slice5_pick") ? "data:image/png" : "fail"');
  if (typeof url === 'string' && url.startsWith('data:image/png')) {
    const pth = 'D:\\xx\\pvz3d\\qa_out\\slice5_focus.png';
    fs.writeFileSync(pth, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    console.log('saved:', pth, fs.statSync(pth).size);
  }

  console.log('--- summary: ' + pass + ' passed, ' + fail + ' failed ---');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });