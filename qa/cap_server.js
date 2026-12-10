// qa/cap_server.js: local receiver for page-pushed screenshots (bypasses CDP big messages)
const http = require('http');
const fs = require('fs');
const PORT = 9226;
const OUT = 'D:\\xx\\pvz3d\\qa_out\\';
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const m = /[?&]name=([a-z0-9_]+)/i.exec(req.url || '');
    const name = m ? m[1] : 'shot';
    const b64 = body.indexOf(',') >= 0 ? body.slice(body.indexOf(',') + 1) : body;
    try {
      fs.writeFileSync(OUT + name + '.png', Buffer.from(b64, 'base64'));
      console.log('saved', name, fs.statSync(OUT + name + '.png').size);
      res.writeHead(200); res.end('ok');
    } catch (e) {
      console.log('ERR', e.message);
      res.writeHead(500); res.end('err');
    }
  });
}).listen(PORT, '127.0.0.1', () => console.log('cap server on', PORT));