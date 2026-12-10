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
    function scan(buf, label){
      var bad = 0, first = null;
      for (var i = 0; i < buf.pos.length; i++) { if (!isFinite(buf.pos[i])) { bad++; if (first === null) first = i; } }
      for (var i = 0; i < buf.nor.length; i++) { if (!isFinite(buf.nor[i])) { bad += 1000; if (first === null) first = -1 - i; } }
      return label + ':bad=' + bad + (first !== null ? '@' + first : '');
    }
    var r = [scan(F.dbgT,'T'), scan(F.dbgC,'C'), scan(F.dbgS,'S'), scan(F.dbgOut,'OUT')].join(' | ');
    // locate NaN vertex in T: which chunk
    var P = F.dbgT.pos;
    for (var i = 0; i < P.length; i++) {
      if (!isFinite(P[i])) {
        var mk = null;
        for (var j = 0; j < F.dbgMarks.length; j++) { var m = F.dbgMarks[j]; if (m[0] === F.dbgT && m[1] * 3 <= i && (m[1] + m[2]) * 3 > i) { mk = m; break; } }
        return r + ' :: T NaN@' + i + ' chunk=' + (mk ? mk[1] + '/' + mk[2] : '?');
      }
    }
    return r;
  })()`));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
