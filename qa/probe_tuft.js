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
  console.log('tuftN', await ev('window.PV.Grass.tuftN'));
  console.log('meshInfo', await ev('JSON.stringify({count: window.PV.Grass.tuftMesh.count, indexed: window.PV.Grass.tuftMesh.indexed, mi: window.PV.Grass.tuftMesh.maxInstances, a0: window.PV.Grass.tuftMesh.dataA[0], a3: window.PV.Grass.tuftMesh.dataA[3], b0: window.PV.Grass.tuftMesh.dataB[0]})'));
  console.log('hasDrawInst', await ev('typeof window.PV.Renderer.drawInstanced'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
