// full-page screenshots including DOM UI (menu + seedbar)
const fs = require('fs');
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
  if (!target) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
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
  for (let i = 0; i < 60; i++) {
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break;
    await sleep(500);
  }
  await sleep(400);
  let r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\slice11_menu_page.png', Buffer.from(r.result.data, 'base64'));
  console.log('saved slice11_menu_page.png', fs.statSync('D:\\xx\\pvz3d\\qa_out\\slice11_menu_page.png').size);
  await ev('document.querySelector(\'#menu button[data-lv="normal"]\').click(); 1');
  await ev('window.PV.__PVZ3D.place(2, 2, "pea"); window.PV.__PVZ3D.place(3, 3, "sun"); window.PV.__PVZ3D.spawnZombie(1, 5.0, "cone"); 1');
  await sleep(600);
  r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\slice11_cards_page.png', Buffer.from(r.result.data, 'base64'));
  console.log('saved slice11_cards_page.png', fs.statSync('D:\\xx\\pvz3d\\qa_out\\slice11_cards_page.png').size);
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });