// probe: readPixels at sky / moss / lawn + texture info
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
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return 'EXC: ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text);
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
  await send('Page.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 60; i++) {
    if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break;
    await sleep(500);
  }
  await ev('window.PV.__PVZ3D.reset()');
  await ev('window.PV.__PVZ3D.setCam("close", true)');
  await ev('window.PV.__PVZ3D.step(4)');
  console.log('tex:', await ev('JSON.stringify(window.PV.__PVZ3D.tex())'));
  console.log('px top(sky?):', await ev('(function(){var g=PV.Renderer.gl;var p=new Uint8Array(4);g.readPixels(Math.floor(g.drawingBufferWidth/2), g.drawingBufferHeight-8, 1,1, g.RGBA, g.UNSIGNED_BYTE, p);return Array.from(p);})()'));
  console.log('px topleft(moss?):', await ev('(function(){var g=PV.Renderer.gl;var p=new Uint8Array(4);g.readPixels(60, g.drawingBufferHeight-60, 1,1, g.RGBA, g.UNSIGNED_BYTE, p);return Array.from(p);})()'));
  console.log('px center(lawn?):', await ev('(function(){var g=PV.Renderer.gl;var p=new Uint8Array(4);g.readPixels(Math.floor(g.drawingBufferWidth/2), Math.floor(g.drawingBufferHeight/2), 1,1, g.RGBA, g.UNSIGNED_BYTE, p);return Array.from(p);})()'));
  console.log('sky draw state:', await ev('(function(){PV.Renderer.useTex(0);return "off";})()'));
  await ev('window.PV.__PVZ3D.step(2)');
  console.log('px top after useTex(0):', await ev('(function(){var g=PV.Renderer.gl;var p=new Uint8Array(4);g.readPixels(Math.floor(g.drawingBufferWidth/2), g.drawingBufferHeight-8, 1,1, g.RGBA, g.UNSIGNED_BYTE, p);return Array.from(p);})()'));
  console.log('gl error:', await ev('window.PV.Renderer.gl.getError()'));
  console.log('sky vao colors sample:', await ev('(function(){var s=PV.Sky;return s.vao? "has vao":"no vao";})()'));
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });