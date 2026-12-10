// probe pvz3d page state
(async () => {
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  console.log('target url:', t && t.url);
  if (!t) process.exit(2);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (x) => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true });
    if (r.result && r.result.exceptionDetails) return 'EXC: ' + r.result.exceptionDetails.text;
    return r.result && r.result.result ? r.result.result.value : 'none';
  };
  console.log('state:', await ev('JSON.stringify({rs:document.readyState, pv:!!window.PV, ver:window.PV&&window.PV.VERSION, hook:!!window.__PVZ3D, hud:(document.getElementById("hud")||{textContent:""}).textContent})'));
  console.log('gl:', await ev('(function(){try{var c=document.getElementById("gl");var g=c.getContext("webgl2");return g?"ctx-ok":"ctx-null";}catch(e){return "throw "+e.message;}})()'));
  ws.close();
  console.log('DONE');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });