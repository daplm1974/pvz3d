// slice 10 test: plant types + cooldowns + shovel + zombie types + mower + banner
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
  if (!target) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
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

  async function clickCell(c, r) {
    const px = JSON.parse(await ev(`(function(){var pr=window.PV.__PVZ3D.projectCell(${c},${r});var rc=document.getElementById("gl").getBoundingClientRect();return JSON.stringify([rc.left+(pr[0]+1)/2*rc.width, rc.top+(1-(pr[1]+1)/2)*rc.height]);})()`));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px[0], y: px[1] });
    await sleep(100);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px[0], y: px[1], button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px[0], y: px[1], button: 'left', clickCount: 1 });
    await sleep(100);
    await ev('window.PV.__PVZ3D.step(2)');
  }

  // 1. sunflower costs 50 and enters cooldown
  await ev('window.PV.__PVZ3D.selectSeed(1)');
  await clickCell(5, 5);
  let st = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  let pl = JSON.parse(await ev('JSON.stringify(window.PV.Plants.list.map((p) => [p.c, p.r, p.type, p.hp]))'));
  check('sunflower placed for 50', st.sun === 100 && pl.length === 1 && pl[0][2] === 'sun', JSON.stringify(st) + JSON.stringify(pl));
  // 2. cooldown blocks immediate second sunflower
  await clickCell(6, 5);
  pl = JSON.parse(await ev('JSON.stringify(window.PV.Plants.list.length)'));
  check('cooldown blocks replant', pl === 1, 'plants=' + pl);
  // 3. sunflower produces orbs (clear sky-sun noise first)
  await ev('window.PV.Econ.list.length = 0; window.PV.Econ.spawnT = 0; 1');
  await ev('window.PV.__PVZ3D.step(450)');
  st = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  check('sunflower + sky produced orbs', st.orbs >= 2, 'orbs=' + st.orbs);
  // 4. wall-nut hp 300
  await ev('window.PV.__PVZ3D.selectSeed(2)');
  await clickCell(6, 1);
  pl = JSON.parse(await ev('JSON.stringify(window.PV.Plants.list.map((p) => [p.c, p.r, p.type, p.hp]))'));
  check('wall-nut placed hp300', pl.some((p) => p[0] === 6 && p[1] === 1 && p[2] === 'nut' && p[3] === 300), JSON.stringify(pl));
  // 5. shovel removes it
  await ev('window.PV.__PVZ3D.setShovel(true)');
  await clickCell(6, 1);
  pl = JSON.parse(await ev('JSON.stringify(window.PV.Plants.list.length)'));
  check('shovel removes plant', pl === 1, 'plants=' + pl);
  // 6. cone zombie hp 175
  await ev('window.PV.__PVZ3D.spawnZombie(2, 5, "cone")');
  let zs = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())'));
  check('cone zombie hp175', zs.some((z) => z.hp === 175), JSON.stringify(zs));
  // 7. runner speed ~1.0 m/s
  await ev('window.PV.__PVZ3D.spawnZombie(3, 5, "run")');
  await ev('window.PV.__PVZ3D.step(60)');
  zs = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())'));
  const runner = zs.find((z) => z.row === 3);
  check('runner walks ~1.0 m/s', runner && Math.abs(runner.x - 4.0) < 0.15, JSON.stringify(runner));
  // 8. wave banner shows
  await ev('window.PV.__PVZ3D.forceWave()');
  let w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  check('wave banner active', w.bannerT > 0, JSON.stringify(w));
  // 9. screenshot with house + mowers + types on lawn
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.place(2, 2, "pea")');
  await ev('window.PV.__PVZ3D.place(3, 3, "sun")');
  await ev('window.PV.__PVZ3D.place(4, 4, "nut")');
  await ev('window.PV.__PVZ3D.spawnZombie(2, 4.5, "cone")');
  await ev('window.PV.__PVZ3D.spawnZombie(4, 3.0, "run")');
  await ev('window.PV.__PVZ3D.spawnZombie(1, 6.0, "basic")');
  await ev('window.PV.__PVZ3D.setCam("iso", true)');
  await ev('window.PV.__PVZ3D.step(60)');
  const url = await ev('window.PV.__PVZ3D.pushShot("slice10") ? "data:image/png" : "fail"');
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\slice10_play.png', Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved slice10_play.png', fs.statSync('D:\\xx\\pvz3d\\qa_out\\slice10_play.png').size);

  console.log('--- summary: ' + pass + ' passed, ' + fail + ' failed ---');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });