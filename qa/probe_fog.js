// probe: magenta fog to identify the pale background region
const fs = require('fs');
(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : 'none'; };
  await ev('window.PV.FOG.color = [1, 0, 1]; 1');
  await ev('window.PV.__PVZ3D.setCam("iso")');
  await ev('window.PV.__PVZ3D.step(4)');
  const url = await ev('(function(){var c=document.getElementById("gl");return c.toDataURL("image/png");})()');
  fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\probe_fog_magenta.png', Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('saved probe');
  ws.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });