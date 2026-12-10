const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), sleep(20000).then(() => null)]);
    return r && r.result && r.result.result ? JSON.stringify(r.result.result.value) : 'TIMEOUT';
  };
  await send('Runtime.enable');
  await send('Page.enable');
  const errs = [];
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300)); if (m.method === 'Log.entryAdded') errs.push(m.params.entry.text.slice(0, 200)); });
  await send('Log.enable').catch(() => {});
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) { await sleep(500); if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break; }
  await sleep(1500);
  console.log('errs:', errs.slice(0, 6).join(' | ') || 'none');
  console.log('manual:', await ev('(function(){try{window.PV.Renderer.drawInstanced(window.PV.Grass.tuftMesh, 1080, true); return "ok";}catch(e){return "THROW " + e.message;}})()'));
  console.log('shot:', await ev('window.PV.__PVZ3D.pushShot("dbg_e_manual")'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
