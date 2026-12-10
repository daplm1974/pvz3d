// time the CDP websocket handshake to 9224
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const t0 = Date.now();
  const list = await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t = list.find((x) => x.type === 'page' && x.url.includes('pvz3d'));
  console.log('target', Date.now() - t0, !!t);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  const opened = await Promise.race([
    new Promise((res) => { ws.onopen = () => res('open'); ws.onerror = () => res('error'); }),
    sleep(10000).then(() => 'hang'),
  ]);
  console.log('ws', Date.now() - t0, opened);
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });