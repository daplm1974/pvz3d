// probe camera basis + view matrix values
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    const r = await send('Runtime.evaluate', { expression: '!!(window.PV && window.PV.__PVZ3D)', returnByValue: true });
    if (r.result.result.value === true) break;
  }
  await send('Runtime.evaluate', { expression: 'window.PV.__PVZ3D.setCam("close", true)', returnByValue: true });
  await sleep(1500);
  const r = await send('Runtime.evaluate', { expression: 'JSON.stringify(window.PV.__PVZ3D.basis())', returnByValue: true });
  console.log('basis:', r.result.result.value);
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });