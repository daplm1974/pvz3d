// slice 6 test: economy, wave loop, breach/lives, win/lose overlay, restart, audio ctx
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log('PASS  ' + name + (extra ? '  (' + extra + ')' : '')); }
  else { fail++; console.log('FAIL  ' + name + (extra ? '  (' + extra + ')' : '')); }
}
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
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return 'EXC: ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text);
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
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
  await ev('window.PV.__PVZ3D.setCam("tactical", true)');
  await ev('window.PV.__PVZ3D.step(2)');

  // 1. economy start
  let e = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  check('start sun = 150', e.sun === 150, JSON.stringify(e));

  // 2. click places plant, charges 100
  async function clickAt(exprPx) {
    const px = JSON.parse(await ev(exprPx));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px[0], y: px[1] });
    await sleep(100);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px[0], y: px[1], button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px[0], y: px[1], button: 'left', clickCount: 1 });
    await sleep(100);
  }
  await clickAt('(function(){var pr=window.PV.__PVZ3D.projectCell(3,2);var r=document.getElementById("gl").getBoundingClientRect();return JSON.stringify([r.left+(pr[0]+1)/2*r.width, r.top+(1-(pr[1]+1)/2)*r.height]);})()');
  await ev('window.PV.__PVZ3D.step(2)');
  e = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  const plants1 = await ev('window.PV.Plants.list.length');
  check('click plants and charges 100', plants1 === 1 && e.sun === 50, 'plants=' + plants1 + ' sun=' + e.sun);

  // 3. second click denied (sun 50 < 100)
  await clickAt('(function(){var pr=window.PV.__PVZ3D.projectCell(4,3);var r=document.getElementById("gl").getBoundingClientRect();return JSON.stringify([r.left+(pr[0]+1)/2*r.width, r.top+(1-(pr[1]+1)/2)*r.height]);})()');
  await ev('window.PV.__PVZ3D.step(2)');
  e = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  const plants2 = await ev('window.PV.Plants.list.length');
  check('poor click denied', plants2 === 1 && e.sun === 50, 'plants=' + plants2 + ' sun=' + e.sun);

  // 4. spawn sun orb, click to collect
  await ev('window.PV.__PVZ3D.spawnSun(0, 0)');
  await ev('window.PV.__PVZ3D.step(1)');
  await clickAt('(function(){var pr=window.PV.__PVZ3D.projectOrb(0);var r=document.getElementById("gl").getBoundingClientRect();return JSON.stringify([r.left+(pr[0]+1)/2*r.width, r.top+(1-(pr[1]+1)/2)*r.height]);})()');
  e = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  check('sun orb collected (+25)', e.sun === 75, 'sun=' + e.sun);

  // 5. audio ctx created by user gesture
  const hasCtx = await ev('!!(window.PV.Audio.ctx)');
  check('audio ctx live after gesture', hasCtx === true);

  // 6. wave starts and spawns
  await ev('window.PV.__PVZ3D.forceWave()');
  let w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  check('forceWave starts wave 1', w.n === 1 && w.state === 'spawning', JSON.stringify(w));
  await ev('window.PV.__PVZ3D.step(140)');
  const zc = await ev('window.PV.Zombies.list.length');
  check('wave spawns zombies', zc >= 1, 'zombies=' + zc);

  // 7. breach fires the row mower and mows the zombie
  await ev('window.PV.__PVZ3D.spawnZombie(0, -4.0)');
  await ev('window.PV.__PVZ3D.step(140)');
  const mow = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.mowers())'));
  const row0 = await ev('window.PV.Zombies.list.filter((z) => z.row === 0 && z.x < 0 && z.state !== "dying").length');
  check('breach fires row mower, zombie mowed', mow[0] !== 'park' && row0 === 0, JSON.stringify(mow) + ' row0near=' + row0);

  // 7b. second breach in same row (mower gone) = lose
  await ev('window.PV.__PVZ3D.spawnZombie(0, -4.0)');
  await ev('window.PV.__PVZ3D.step(140)');
  w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  check('second breach loses', w.state === 'lost', JSON.stringify(w));

  await ev('window.PV.__PVZ3D.reset()');

  // 8. win state + overlay
  await ev('window.PV.Zombies.list.length = 0; window.PV.Waves.n = 5; window.PV.Waves.queue = 0; 1');
  await ev('window.PV.__PVZ3D.step(2)');
  w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  const ov = await ev('getComputedStyle(document.getElementById("overlay")).display');
  check('win state shows overlay', w.state === 'won' && ov === 'flex', JSON.stringify(w) + ' overlay=' + ov);

  // 9. restart via overlay click
  await ev('document.getElementById("overlay").dispatchEvent(new PointerEvent("pointerdown", {bubbles:true}))');
  e = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  const ov2 = await ev('getComputedStyle(document.getElementById("overlay")).display');
  const mow2 = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.mowers())'));
  check('overlay click restarts', e.sun === 150 && w.n === 0 && mow2.every((s) => s === 'park') && ov2 === 'none', JSON.stringify(e) + JSON.stringify(w));

  console.log('--- summary: ' + pass + ' passed, ' + fail + ' failed ---');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });