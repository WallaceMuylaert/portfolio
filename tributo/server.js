#!/usr/bin/env node
// Tributo — servidor local do karaokê (sem dependências).
// - Serve a pasta public/ em http://<ip>:8080 (TV e PC)
// - Se existir certs/key.pem e certs/cert.pem, também em https://<ip>:8443 (celular como microfone)
// - Liga TV e celular pela mesma "sala" via WebSocket em /ws?room=1234&role=tv|mic
// - Lista as músicas de public/songs em /api/songs
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const ROOT = path.join(__dirname, 'public');
const HTTP_PORT = parseInt(process.env.PORT || '8080', 10);
const HTTPS_PORT = parseInt(process.env.HTTPS_PORT || '8443', 10);
const CERT_DIR = path.join(__dirname, 'certs');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.wav': 'audio/wav', '.ico': 'image/x-icon'
};

// IPs da máquina, com a rede de casa (192.168.x, 10.x) antes de Docker/VPN/WSL
function lanIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  const rank = (ip) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 3 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

// arquivos UltraStar costumam estar em Windows-1252
function readText(file) {
  const buf = fs.readFileSync(file);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}

let hasHttps = false;

// chave da API do YouTube (opcional, para a busca): variável YT_API_KEY ou arquivo youtube-key.txt
function ytKey() {
  if (process.env.YT_API_KEY) return process.env.YT_API_KEY.trim();
  try { return fs.readFileSync(path.join(__dirname, 'youtube-key.txt'), 'utf8').trim(); } catch (e) { return ''; }
}

async function ytSearch(q, res) {
  const key = ytKey();
  if (!key) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'O servidor não tem chave do YouTube.' })); }
  const url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&safeSearch=none'
    + '&q=' + encodeURIComponent(q.slice(0, 200)) + '&key=' + encodeURIComponent(key);
  try {
    const r = await fetch(url);
    const data = await r.json();
    if (!r.ok) {
      const reason = data && data.error && data.error.errors && data.error.errors[0] && data.error.errors[0].reason;
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: reason === 'quotaExceeded' ? 'A cota diária da chave do YouTube acabou.'
        : (reason === 'keyInvalid' || reason === 'badRequest') ? 'O YouTube recusou a chave do servidor. Confira a chave e se a YouTube Data API v3 está ativada.'
        : 'O YouTube recusou a busca (' + (reason || r.status) + ').' }));
    }
    // devolve só o necessário (a chave nunca sai do servidor)
    json(res, { items: (data.items || []).map((it) => ({ id: it.id, snippet: { title: it.snippet.title, channelTitle: it.snippet.channelTitle, thumbnails: { default: it.snippet.thumbnails && it.snippet.thumbnails.default } } })) });
  } catch (e) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Sem conexão com o YouTube.' }));
  }
}

function handler(req, res) {
  let url, rel;
  try {
    url = new URL(req.url, 'http://x');
    rel = decodeURIComponent(url.pathname);
  } catch (e) { res.writeHead(400); return res.end(); }
  if (url.pathname === '/api/info') {
    return json(res, { ips: lanIps(), httpPort: HTTP_PORT, httpsPort: hasHttps ? HTTPS_PORT : null, ytSearch: !!ytKey() });
  }
  if (url.pathname === '/api/yt-search') return ytSearch(url.searchParams.get('q') || '', res);
  if (url.pathname === '/api/songs') {
    const dir = path.join(ROOT, 'songs');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.txt')); } catch (e) { /* vazio */ }
    const songs = files.map((f) => {
      const head = readText(path.join(dir, f)).slice(0, 4000);
      const tag = (k) => ((head.match(new RegExp('^#' + k + ':(.*)$', 'mi')) || [])[1] || '').trim();
      return { file: 'songs/' + f, title: tag('TITLE') || f, artist: tag('ARTIST'), youtube: !!tag('YOUTUBE') };
    }).sort((a, b) => a.title.localeCompare(b.title));
    return json(res, songs);
  }
  // arquivos estáticos
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    // suporte a Range para áudio/vídeo
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (range && (range[1] || range[2])) {
      let start, end;
      if (range[1]) { start = parseInt(range[1], 10); end = range[2] ? Math.min(parseInt(range[2], 10), st.size - 1) : st.size - 1; }
      else { start = Math.max(0, st.size - parseInt(range[2], 10)); end = st.size - 1; } // "bytes=-500": últimos 500
      if (start > end || start >= st.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

function json(res, obj) {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

// ---------- WebSocket mínimo (RFC 6455, só texto) ----------
const rooms = new Map(); // sala -> Set de clientes

function upgrade(req, socket) {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.endsWith('/ws') || req.headers.upgrade?.toLowerCase() !== 'websocket') return socket.destroy();
  const key = req.headers['sec-websocket-key'];
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);

  const room = (url.searchParams.get('room') || '').slice(0, 12);
  const role = url.searchParams.get('role') === 'mic' ? 'mic' : 'tv';
  const client = { socket, role, room, id: crypto.randomBytes(3).toString('hex') };
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(client);
  socket.write(frame(Buffer.from(JSON.stringify({ type: 'welcome', id: client.id }), 'utf8')));
  announce(room);

  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 0x0f;
      const masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 1e6) return socket.destroy();
      const need = off + (masked ? 4 : 0) + len;
      if (buf.length < need) return;
      let data = buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) {
        const mask = buf.subarray(off, off + 4);
        data = Buffer.from(data.map((b, i) => b ^ mask[i & 3]));
      }
      buf = buf.subarray(need);
      if (op === 0x8) return socket.end(frame(Buffer.alloc(0), 0x8));
      if (op === 0x9) { socket.write(frame(data, 0xa)); continue; }
      if (op === 0x1) relay(client, data.toString('utf8'));
    }
  });
  const bye = () => { const set = rooms.get(room); if (set) { set.delete(client); if (!set.size) rooms.delete(room); else announce(room); } };
  socket.on('close', bye);
  socket.on('error', bye);
}

function frame(payload, op = 0x1) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}

function relay(from, text) {
  const set = rooms.get(from.room);
  if (!set) return;
  // mensagens dos celulares levam o id de quem mandou (cada celular é um cantor)
  if (from.role === 'mic') {
    try { const m = JSON.parse(text); m.from = from.id; text = JSON.stringify(m); } catch (e) { return; }
  }
  const f = frame(Buffer.from(text, 'utf8'));
  for (const c of set) if (c !== from && c.role !== from.role && !c.socket.destroyed) c.socket.write(f);
}

function announce(room) {
  const set = rooms.get(room);
  if (!set) return;
  let tv = 0;
  const mics = [];
  for (const c of set) if (c.role === 'tv') tv++; else mics.push(c.id);
  const f = frame(Buffer.from(JSON.stringify({ type: 'peers', tv, mic: mics.length, mics }), 'utf8'));
  for (const c of set) if (!c.socket.destroyed) c.socket.write(f);
}

// ---------- inicia ----------
const plain = http.createServer(handler);
plain.on('upgrade', upgrade);
plain.listen(HTTP_PORT, () => {
  const ips = lanIps();
  console.log('\n🎤 Tributo rodando');
  console.log(`  Neste computador:  http://localhost:${HTTP_PORT}`);
  ips.forEach((ip) => console.log(`  Na TV (mesma rede): http://${ip}:${HTTP_PORT}/?tv`));
});

try {
  const key = fs.readFileSync(path.join(CERT_DIR, 'key.pem'));
  const cert = fs.readFileSync(path.join(CERT_DIR, 'cert.pem'));
  const secure = https.createServer({ key, cert }, handler);
  secure.on('upgrade', upgrade);
  secure.listen(HTTPS_PORT, () => {
    hasHttps = true;
    lanIps().forEach((ip) => console.log(`  Celular (microfone): https://${ip}:${HTTPS_PORT}/mic.html`));
  });
} catch (e) {
  console.log('  (Sem certificado: celular como microfone desligado. Rode "npm run cert" para ativar.)');
}
