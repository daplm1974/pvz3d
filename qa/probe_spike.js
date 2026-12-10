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
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true }), sleep(30000).then(() => null)]);
    return r && r.result && r.result.result ? r.result.result.value : 'TIMEOUT';
  };
  await send('Runtime.enable');
  await send('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i++) { await sleep(500); if ((await ev('!!(window.PV && window.PV.__PVZ3D)')) === true) break; }
  console.log(await ev(`(function(){
    function worst(buf, label) {
      var P = buf.pos; var bw = 0; var ba = 0; var bb = 0;
      for (var i = 0; i < P.length; i += 9) {
        var a = i, b = i + 3, c = i + 6;
        var dx = P[a]-P[b], dy = P[a+1]-P[b+1], dz = P[a+2]-P[b+2];
        var d = dx*dx+dy*dy+dz*dz;
        if (d > bw) { bw = d; ba = a; bb = b; }
      }
      return label + ' worstEdge=' + Math.sqrt(bw).toFixed(1) + ' vA=[' + P[ba]+','+P[ba+1]+','+P[ba+2]+'] vB=[' + P[bb]+','+P[bb+1]+','+P[bb+2]+']';
    }
    return worst(window.PV.Forest.dbgT, 'T') + ' | ' + worst(window.PV.Forest.dbgC, 'C') + ' | ' + worst(window.PV.Forest.dbgS, 'S') + ' | ' + worst(window.PV.Forest.dbgOut, 'OUT');
  })()`));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
