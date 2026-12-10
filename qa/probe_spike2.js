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
    var F = window.PV.Forest;
    function label(buf){ if(buf===F.dbgT)return 'T'; if(buf===F.dbgC)return 'C'; if(buf===F.dbgS)return 'S'; if(buf===F.dbgOut)return 'OUT'; return '?'; }
    var bw = 0, info = 'none';
    for (const mk of F.dbgMarks) {
      var P = mk[0].pos, start = mk[1], n = mk[2];
      for (var i = 0; i < n - 2; i += 3) {
        var a = (start + i) * 3, b = a + 3, c = a + 6;
        if (b + 2 >= P.length) continue;
        var d1 = (P[a]-P[b])*(P[a]-P[b])+(P[a+1]-P[b+1])*(P[a+1]-P[b+1])+(P[a+2]-P[b+2])*(P[a+2]-P[b+2]);
        var d2 = (P[a]-P[c])*(P[a]-P[c])+(P[a+1]-P[c+1])*(P[a+1]-P[c+1])+(P[a+2]-P[c+2])*(P[a+2]-P[c+2]);
        var d3 = (P[b]-P[c])*(P[b]-P[c])+(P[b+1]-P[c+1])*(P[b+1]-P[c+1])+(P[b+2]-P[c+2])*(P[b+2]-P[c+2]);
        var d = Math.max(d1, d2, d3);
        if (d > bw) { bw = d; info = label(mk[0]) + ' chunk@' + start + ' edge=' + Math.sqrt(d).toFixed(1) + ' vA=[' + P[a].toFixed(1)+','+P[a+1].toFixed(1)+','+P[a+2].toFixed(1)+'] vB=[' + P[b].toFixed(1)+','+P[b+1].toFixed(1)+','+P[b+2].toFixed(1)+'] vC=[' + P[c].toFixed(1)+','+P[c+1].toFixed(1)+','+P[c+2].toFixed(1)+']'; }
      }
    }
    return info;
  })()`));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
