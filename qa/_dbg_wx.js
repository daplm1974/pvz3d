const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  console.log('targets:', list.map((x) => x.type + ' ' + x.url).join(' | '));
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (m2, p = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m2, params: p })); });
  await send('Runtime.enable');
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify({pv: typeof window.PV, hook: typeof (window.PV && window.PV.__PVZ3D), scene: window.PV && window.PV.SCENE, keys: window.PV ? Object.keys(window.PV).length : 0, url: location.href})', returnByValue: true });
  console.log('raw:', JSON.stringify(r.result).slice(0, 400));
  ws.close();
}
main().catch((e) => console.log('ERR', e.message));
