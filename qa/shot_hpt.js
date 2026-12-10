// capture the running HPT window for visual comparison
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  let target = null;
  for (let i = 0; i < 20; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      target = list.find((t) => t.type === 'page' && t.url.includes('Hillpasstrail'));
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
  await send('Page.enable');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(2500);
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (!r.result || !r.result.data) { console.error('NO DATA', JSON.stringify(r).slice(0, 200)); ws.close(); return; }
  const buf = Buffer.from(r.result.data, 'base64');
  const fd = fs.openSync('D:\\xx\\pvz3d\\qa_out\\cmp_hpt.png', 'w');
  fs.writeSync(fd, buf);
  fs.fsyncSync(fd);
  fs.closeSync(fd);
  console.error('saved cmp_hpt.png', fs.statSync('D:\\xx\\pvz3d\\qa_out\\cmp_hpt.png').size);
  ws.close();
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });