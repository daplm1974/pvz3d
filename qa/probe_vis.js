// check page visibility + basic liveness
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
  const ev = async (expr) => {
    const r = await Promise.race([
      send('Runtime.evaluate', { expression: expr, returnByValue: true }),
      sleep(5000).then(() => null),
    ]);
    return r && r.result && r.result.result ? r.result.result.value : 'TIMEOUT';
  };
  await send('Runtime.enable');
  console.log('visibility:', await ev('document.visibilityState'));
  console.log('hidden:', await ev('document.hidden'));
  console.log('inner:', await ev('window.innerWidth + "x" + window.innerHeight'));
  console.log('dpr:', await ev('window.devicePixelRatio'));
  console.log('ctx lost:', await ev('window.PV && window.PV.Renderer ? window.PV.Renderer.gl.isContextLost() : "n/a"'));
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });