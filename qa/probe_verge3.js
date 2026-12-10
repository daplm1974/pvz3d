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
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true }), sleep(20000).then(() => null)]);
    return r && r.result && r.result.result ? r.result.result.value : 'TIMEOUT';
  };
  await send('Runtime.enable');
  console.log('ctl:', await ev('(function(){var gl=window.PV.Renderer.gl; var v=gl.createVertexArray(); gl.bindVertexArray(v); var e1=gl.getError(); gl.bindVertexArray(window.PV.Arena.vergeVao); var e2=gl.getError(); gl.bindVertexArray(window.PV.Arena.soilVao); var e3=gl.getError(); gl.bindVertexArray(null); return JSON.stringify([gl.isVertexArray(v), gl.isVertexArray(window.PV.Arena.vergeVao), gl.isVertexArray(window.PV.Arena.soilVao), e1, e2, e3]);})()'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
