// probe sky draw state + sky-only capture
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const l = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = l.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; ws.onerror = r; });
  let id = 0; const p = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  const send = (m, pr) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: pr || {} })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : 'ERR';
  };
  await send('Runtime.enable');
  console.log('has drawSky:', await ev('typeof PV.Renderer.drawSky'));
  console.log('br:', await ev('PV.Renderer.br ? PV.Renderer.br.join() : "none"'));
  console.log('tan:', await ev('String(PV.Renderer.tanV)'));
  console.log('fwd:', await ev('PV.Renderer.fwd ? PV.Renderer.fwd.join() : "none"'));
  console.log('skyProg:', await ev('!!PV.Renderer.skyProg'));
  console.log('push skyonly:', await ev('(function(){ PV.Renderer.drawSky(); return PV.__PVZ3D.pushShot("dbg_skyonly"); })()'));
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('F', e.message); process.exit(1); });