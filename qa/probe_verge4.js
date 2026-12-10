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
    const r = await Promise.race([send('Runtime.evaluate', { expression: expr, returnByValue: true }), sleep(20000).then(() => null)]);
    return r && r.result && r.result.result ? r.result.result.value : 'TIMEOUT';
  };
  await send('Runtime.enable');
  console.log(await ev(`(function(){
    var gl = window.PV.Renderer.gl;
    gl.getError();
    var out = [];
    var v = gl.createVertexArray();
    gl.bindVertexArray(v); out.push(gl.getError());
    var b0 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b0);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,0, 1,0,0, 0,0,1, 0,0,0, 0,0,1, 1,0,1]), gl.STATIC_DRAW); out.push(gl.getError());
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); out.push(gl.getError());
    var b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(18).fill(1), gl.STATIC_DRAW); out.push(gl.getError());
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); out.push(gl.getError());
    var b2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b2);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(18).fill(0), gl.STATIC_DRAW); out.push(gl.getError());
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0); out.push(gl.getError());
    gl.bindVertexArray(null); out.push(gl.getError());
    gl.drawArrays(gl.TRIANGLES, 0, 6); out.push(gl.getError());
    return JSON.stringify(out);
  })()`));
  ws.close();
}
main().catch((e) => { console.log('ERR', e.message); });
