// isolate: manual frame + Plants.drawOpaque only, capture canvas
(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  if (!t) { console.log('NO TARGET'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return 'EXC: ' + (r.result.exceptionDetails.exception ? r.result.exceptionDetails.exception.description : r.result.exceptionDetails.text);
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
  const fs = require('fs');
  // manual frame with only plants drawn on clear color
  const shot = await ev('(function(){var R=PV.Renderer;var gl=R.gl;var aspect=R.w/R.h;var proj=PV.m4.persp(PV.Cam.fov,aspect,0.1,100);R.frame(proj,PV.Cam.view);R.setColor(1,0,1);R.setModel(PV.m4.ident());R.bind(PV.Mesh.getQuad().vao);R.draw(6);PV.Plants.drawOpaque(R);PV.Zombies.draw(R);return document.getElementById("gl").toDataURL("image/png");})()');
  if (typeof shot === 'string' && shot.startsWith('data:image/png')) {
    fs.writeFileSync('D:\\xx\\pvz3d\\qa_out\\probe_plants_only.png', Buffer.from(shot.slice(shot.indexOf(',') + 1), 'base64'));
    console.log('saved probe_plants_only.png');
  } else {
    console.log('shot:', shot);
  }
  console.log('sphere count:', await ev('window.PV.Mesh.getSphere().count'));
  console.log('cyl count:', await ev('window.PV.Mesh.getCyl(0.07,0.10,0.60,7).count'));
  console.log('plant0 matrix probe:', await ev('(function(){var cc=PV.cellCenter(PV.Plants.list[0].c,PV.Plants.list[0].r);var S=function(sx,sy,sz){return PV.m4.trs(0,0,0,sx,sy,sz)};var m=PV.m4.mul(PV.m4.trs(cc[0],0.84,cc[2]),S(0.72,0.64,0.64));return JSON.stringify(Array.from(m).map(function(v){return +v.toFixed(2)}));})()'));
  ws.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });