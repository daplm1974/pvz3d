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
  console.log(await ev(`(function(){
    var F = window.PV.Forest;
    var mk = F.dbgMarks[2283];
    var P = mk[0].pos, s = mk[1], n = mk[2];
    var out = [];
    for (var i = 0; i < n; i++) out.push(P[(s+i)*3].toFixed(1)+','+P[(s+i)*3+1].toFixed(1)+','+P[(s+i)*3+2].toFixed(1));
    return 'prev: ' + JSON.stringify(F.dbgMarks[2282].slice(1)) + ' next: ' + JSON.stringify(F.dbgMarks[2284].slice(1)) + ' :: ' + out.join(' | ');
  })()`));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
