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
  console.log('vergeCount:', await ev('window.PV.Arena.vergeCount'));
  console.log('vergeVao:', await ev('!!window.PV.Arena.vergeVao'));
  console.log('soilCount:', await ev('window.PV.Arena.soilCount'));
  console.log('err:', await ev('(function(){var gl=window.PV.Renderer.gl; gl.bindVertexArray(window.PV.Arena.vergeVao); var e=gl.getError(); gl.bindVertexArray(null); return e;})()'));
  console.log('drawErr:', await ev('(function(){var gl=window.PV.Renderer.gl; window.PV.Renderer.setColor(1,0,1); window.PV.Arena.drawVerge(gl); return gl.getError();})()'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
