// probe wet/SSR state
async function main() {
  const l = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = l.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; ws.onerror = r; });
  let id = 0; const p = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
  const send = (m, pr) => new Promise((r) => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: pr || {} })); });
  const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : 'ERR'; };
  await send('Runtime.enable');
  console.log('rainV:', await ev('String(PV.Renderer.rainV)'));
  console.log('rainHook:', await ev('String(PV.__PVZ3D.rain())'));
  console.log('wetLoc:', await ev('!!PV.Renderer.u.wet'));
  console.log('ssrLoc:', await ev('!!PV.Renderer.pu.ssr'));
  // force wet and read a pixel row via readPixels after a step
  console.log('force:', await ev('(function(){ PV.__PVZ3D.rain(true); PV.Renderer.setRain(1, 0); PV.__PVZ3D.step(4); var gl=PV.Renderer.gl; var px=new Uint8Array(4); gl.readPixels(400, 300, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px.join(); })()'));
  console.log('alphaRow:', await ev('(function(){ PV.__PVZ3D.setCam("low"); PV.__PVZ3D.step(4); var gl=PV.Renderer.gl; var w=gl.drawingBufferWidth; var px=new Uint8Array(w*4); gl.readPixels(0, Math.floor(gl.drawingBufferHeight*0.4), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); var lo=0, mid=0, hi=0; for (var i=3;i<px.length;i+=4){ if(px[i]<120) lo++; else if(px[i]<250) mid++; else hi++; } return "lo="+lo+" mid="+mid+" hi="+hi; })()'));
  ws.close(); process.exit(0);
}
main().catch((e) => { console.error('F', e.message); process.exit(1); });