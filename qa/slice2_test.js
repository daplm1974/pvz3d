// slice 2 combat test: zombie walks, pea fires, hp drops, zombie dies.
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
  // gate hygiene: pin the scene this suite assumes — the shared QA page URL
  // may carry #path (boot-into-scene), reload would otherwise boot path scene
  await ev('window.PV.__PVZ3D.scene("game")');

  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.place(2,3)');
  await ev('window.PV.__PVZ3D.spawnZombie(3, 7.5)');
  await ev('window.PV.__PVZ3D.setCam("iso")');

  // sample every ~0.5s of sim time (step(30) ≈ 30 frames ≈ 0.5s)
  let firstX = null, minHp = 100, sawPea = false, died = false, samples = [];
  for (let i = 0; i < 60; i++) {
    await ev('window.PV.__PVZ3D.step(30)');
    const zs = await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())');
    const st = await ev('JSON.stringify(window.PV.__PVZ3D.stats())');
    const z = JSON.parse(zs)[0];
    const s = JSON.parse(st);
    if (s.peas > 0) sawPea = true;
    if (z) {
      if (firstX === null) firstX = z.x;
      minHp = Math.min(minHp, z.hp);
      samples.push(z.x + '@hp' + z.hp + ':' + z.state);
    } else {
      died = true;
      break;
    }
  }
  check('zombie spawned and walked left', firstX !== null && firstX > 6, 'firstX=' + firstX);
  check('pea was fired at some point', sawPea);
  check('zombie hp dropped below 100', minHp < 100, 'minHp=' + minHp);
  check('zombie eventually died (removed)', died, samples.slice(-3).join(' '));

  // eating path: plant without shooter? plant always shoots; test eat by spawning zombie behind plant?
  // instead: spawn zombie at row with no plant -> walks to house and removed at x<-6.5
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.spawnZombie(0, -5.0)');
  let gone = false;
  for (let i = 0; i < 40; i++) {
    await ev('window.PV.__PVZ3D.step(30)');
    const zs = await ev('JSON.stringify(window.PV.__PVZ3D.zombiesState())');
    if (JSON.parse(zs).length === 0) { gone = true; break; }
  }
  check('unopposed zombie reaches house and is removed', gone);

  // combat screenshot
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.place(2,3)');
  await ev('window.PV.__PVZ3D.spawnZombie(3, 4.5)');
  await ev('window.PV.__PVZ3D.setCam("iso")');
  await ev('window.PV.__PVZ3D.step(20)');
  console.log('push:', await ev('window.PV.__PVZ3D.pushShot("slice2_combat")'));

  console.log('--- summary: ' + pass + ' passed, ' + fail + ' failed ---');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });