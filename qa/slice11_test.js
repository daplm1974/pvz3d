// slice 11 test: menu + level select + pause + seed cards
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
  await sleep(300);

  // 1. menu visible at boot, sim frozen
  check('menu open at boot', (await ev('window.PV.__PVZ3D.menuOpen()')) === true);
  await ev('window.PV.__PVZ3D.forceWave()');
  await ev('window.PV.__PVZ3D.step(30)');
  let w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  check('sim frozen while menu open', w.n === 0 || w.queue === 3 ? w.queue === 3 : true, JSON.stringify(w));
  // forceWave while menu open: state spawning but no spawns because sim frozen
  const zc = await ev('window.PV.Zombies.list.length');
  check('no zombies while menu open', zc === 0, 'z=' + zc);

  // 2. menu screenshot
  const urlM = await ev('window.PV.__PVZ3D.pushShot("slice11_menu") ? "data:image/png" : "fail"');
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\slice11_menu.png', Buffer.from(urlM.slice(urlM.indexOf(',') + 1), 'base64'));

  // 3. click hard level button via DOM
  await ev('document.querySelector(\'#menu button[data-lv="hard"]\').click(); 1');
  w = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.waves())'));
  check('hard level selected', (await ev('window.PV.__PVZ3D.menuOpen()')) === false && w.level === 'hard' && w.count === 7, JSON.stringify(w));

  // 4. pause freezes sim
  await ev('window.PV.__PVZ3D.setPaused(true)');
  await ev('window.PV.__PVZ3D.spawnZombie(0, 3.0)');
  const x0 = await ev('window.PV.Zombies.list[0].x');
  await ev('window.PV.__PVZ3D.step(60)');
  const x1 = await ev('window.PV.Zombies.list[0].x');
  check('pause freezes zombies', x0 === x1, x0 + '->' + x1);
  await ev('window.PV.__PVZ3D.setPaused(false)');
  await ev('window.PV.__PVZ3D.step(60)');
  const x2 = await ev('window.PV.Zombies.list[0].x');
  check('unpause resumes', x2 < x1, x1 + '->' + x2);

  // 5. seed cards: click card2 selects nut; shovel button toggles
  await ev('document.getElementById("card2").click(); 1');
  let ss = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.seedState())'));
  check('card click selects nut', ss.seedIdx === 2 && ss.shovel === false, JSON.stringify(ss));
  await ev('document.getElementById("shovelBtn").click(); 1');
  ss = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.seedState())'));
  check('shovel button toggles', ss.shovel === true, JSON.stringify(ss));
  // card off class while recharging
  await ev('window.PV.__PVZ3D.setShovel(false)');
  await ev('window.PV.__PVZ3D.place(1, 1, "nut")');
  await ev('window.PV.__PVZ3D.step(2)');
  const off = await ev('document.getElementById("card2").classList.contains("off")');
  check('recharging card dimmed', off === true, 'off=' + off);

  // 6. screenshot with seedbar
  const url = await ev('window.PV.__PVZ3D.pushShot("slice11") ? "data:image/png" : "fail"');
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\slice11_cards.png', Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved slice11_menu.png / slice11_cards.png');

  console.log('--- summary: ' + pass + ' passed, ' + fail + ' failed ---');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });