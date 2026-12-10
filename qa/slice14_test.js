// slice 14 test: snow pea slow + cherry bomb blast + bucket zombie + rain weather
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

  // 1. five seed cards in DOM
  const ncards = await ev('document.querySelectorAll("#seedbar .card:not(#shovelBtn)").length');
  check('five seed cards', ncards === 5, 'cards=' + ncards);
  // 2. bucket zombie hp 300
  await ev('window.PV.__PVZ3D.spawnZombie(0, 7, "bucket")');
  let zs = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())'));
  check('bucket zombie hp300', zs.some((z) => z.type === 'bucket' && z.hp === 300), JSON.stringify(zs));
  // 3. snow pea costs 175 and slows
  await ev('window.PV.Econ.sun = 1000');
  await ev('window.PV.__PVZ3D.selectSeed(3)');
  await ev('window.PV.__PVZ3D.place(2, 1, "snow")');
  let st = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.econ())'));
  check('snow pea costs 175', st.sun === 825, 'sun=' + st.sun);
  await ev('window.PV.__PVZ3D.spawnZombie(1, 5, "basic")');
  await ev('window.PV.__PVZ3D.step(240)');
  zs = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())'));
  const sn = zs.find((z) => z.row === 1);
  check('snow pea slows zombie', sn && sn.slowT > 0 && sn.hp < 100, JSON.stringify(sn));
  // 4. cherry bomb blasts nearby zombies
  await ev('window.PV.Econ.sun = 1000');
  await ev('window.PV.__PVZ3D.selectSeed(4)');
  await ev('window.PV.__PVZ3D.place(5, 3, "cho")');
  await ev('window.PV.__PVZ3D.spawnZombie(3, 1.5, "basic")');
  await ev('window.PV.__PVZ3D.spawnZombie(3, 2.2, "basic")');
  await ev('window.PV.__PVZ3D.step(150)');
  zs = JSON.parse(await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())'));
  check('cherry bomb blasts radius', zs.filter((z) => z.row === 3 && z.hp > 0).length === 0, JSON.stringify(zs));
  // 5. cherry plant removed after blast
  let pl = JSON.parse(await ev('JSON.stringify(window.PV.Plants.list.map((p) => p.type))'));
  check('cherry consumed after blast', pl.indexOf('cho') === -1, JSON.stringify(pl));
  // 6. rain toggle + rain shot
  await ev('window.PV.__PVZ3D.rain(true)');
  await ev('window.PV.__PVZ3D.setCam("iso", true)');
  await ev('window.PV.__PVZ3D.step(30)');
  const rv = await ev('window.PV.Renderer.rainV');
  check('rain uniform on', rv === 1, 'rainV=' + rv);
  const url = await ev('window.PV.__PVZ3D.pushShot("slice14") ? "data:image/png" : "fail"');
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\slice14_rain.png', Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved slice14_rain.png', fs.statSync('D:\\xx\\pvz3d\\qa_out\\slice14_rain.png').size);
  await ev('window.PV.__PVZ3D.rain(false)');

  console.log('--- summary: ' + pass + ' passed, ' + fail + ' failed ---');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });