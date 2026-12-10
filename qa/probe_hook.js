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
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }), sleep(20000).then(() => null)]);
    return r && r.result && r.result.result ? JSON.stringify(r.result.result.value) : 'TIMEOUT';
  };
  await send('Runtime.enable');
  console.log('hook:', await ev('(function(){const R=window.PV.Renderer; const orig=R.drawInstanced; window.__dbg=[]; R.drawInstanced=function(m,n,t){const g=R.gl; const b=g.getError(); const r=orig.apply(this,arguments); const a=g.getError(); window.__dbg.push([n,t|0,b,a]); if(window.__dbg.length>4) window.__dbg.shift(); return r;}; return "hooked";})()'));
  await sleep(1200);
  console.log('dbg:', await ev('JSON.stringify(window.__dbg)'));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
