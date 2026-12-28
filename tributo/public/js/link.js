// Ligação da sala: TV <-> celulares e convidados.
// Dois jeitos, com a mesma interface:
// - 'ws': pelo servidor do Tributo no computador de casa (WebSocket, mesma rede Wi-Fi)
// - 'p2p': pela internet, direto entre os aparelhos (WebRTC com PeerJS). Não precisa de
//   servidor próprio: serve para o Tributo publicado no Netlify e para quem está longe.
// A TV é o centro da sala: o que um celular manda vai só para a TV (com "from" = id dele)
// e o que a TV manda vai para todos. A TV também avisa quem está na sala ("peers").
(function (K) {
  'use strict';

  const PREFIX = 'tributo-sala-';

  // ---------- servidor local (WebSocket) ----------
  function WsLink(room, role, onMsg, onStatus) {
    this.room = room; this.role = role; this.onMsg = onMsg; this.onStatus = onStatus || function () {};
    this.ws = null; this.closed = false; this.retry = 500;
    this.connect();
  }
  WsLink.prototype.connect = function () {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    // caminho relativo à página: funciona na raiz do servidor e dentro de uma subpasta
    const dir = location.pathname.replace(/[^/]*$/, '');
    const url = proto + '//' + location.host + dir + 'ws?room=' + encodeURIComponent(this.room) + '&role=' + this.role;
    let ws;
    try { ws = new WebSocket(url); } catch (e) { this.onStatus('erro'); return; }
    this.ws = ws;
    this.onStatus('conectando');
    ws.onopen = () => { this.retry = 500; this.onStatus('ok'); };
    ws.onmessage = (e) => { try { this.onMsg(JSON.parse(e.data)); } catch (err) { /* ignora */ } };
    ws.onclose = () => {
      this.onStatus('caiu');
      if (!this.closed) setTimeout(() => this.connect(), this.retry = Math.min(5000, this.retry * 2));
    };
  };
  WsLink.prototype.send = function (obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  };
  WsLink.prototype.close = function () { this.closed = true; this.ws && this.ws.close(); };

  // ---------- pela internet (WebRTC) ----------
  function peerOptions() {
    // para testes: um servidor PeerJS próprio salvo neste navegador; senão, o público do PeerJS
    try {
      const own = JSON.parse(localStorage.getItem('tributo.peerServer') || 'null');
      if (own && own.host) return Object.assign({ debug: 0 }, own);
    } catch (e) { /* ok */ }
    return { debug: 0 };
  }
  function shortId() { return Math.random().toString(16).slice(2, 8); }
  function isObj(d) { return d && typeof d === 'object' && !Array.isArray(d); }

  // a TV abre a sala e repassa as mensagens
  function P2PHub(room, onMsg, onStatus) {
    this.room = room; this.onMsg = onMsg; this.onStatus = onStatus || function () {};
    this.conns = new Map(); // id -> conexão
    this.closed = false; this.tries = 0;
    this.open();
  }
  P2PHub.prototype.open = function () {
    if (this.closed) return;
    this.onStatus('conectando');
    const peer = new window.Peer(PREFIX + this.room, peerOptions());
    this.peer = peer;
    peer.on('open', () => { this.tries = 0; this.onStatus('ok'); this.announce(); });
    peer.on('connection', (conn) => {
      const id = shortId();
      conn.on('open', () => {
        this.conns.set(id, conn);
        conn.send({ type: 'welcome', id });
        this.announce();
      });
      conn.on('data', (d) => {
        if (!isObj(d) || !this.conns.has(id)) return;
        d.from = id;
        try { this.onMsg(d); } catch (e) { /* ok */ }
      });
      const bye = () => { if (this.conns.delete(id)) this.announce(); };
      conn.on('close', bye);
      conn.on('error', bye);
    });
    peer.on('disconnected', () => { if (!this.closed && !peer.destroyed) { this.onStatus('caiu'); try { peer.reconnect(); } catch (e) { /* ok */ } } });
    peer.on('error', (err) => {
      if (this.closed) return;
      const t = err && err.type;
      if (t === 'peer-unavailable') return; // conexão de saída que falhou: não acontece na TV
      if (t === 'unavailable-id') {
        // o código ainda está preso (TV recarregada) ou em uso noutra aba
        peer.destroy();
        if (++this.tries >= 4) { this.onStatus('ocupada'); return; }
        setTimeout(() => this.open(), 2500);
        return;
      }
      if (t === 'browser-incompatible') { this.onStatus('sem-suporte'); return; }
      this.onStatus('caiu');
      if (peer.destroyed || t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') {
        try { peer.destroy(); } catch (e) { /* ok */ }
        setTimeout(() => this.open(), Math.min(10000, 1500 * ++this.tries));
      }
    });
  };
  P2PHub.prototype.announce = function () {
    const mics = Array.from(this.conns.keys());
    const msg = { type: 'peers', tv: 1, mic: mics.length, mics };
    try { this.onMsg(Object.assign({}, msg)); } catch (e) { /* ok */ }
    this.send(msg);
  };
  P2PHub.prototype.send = function (obj) {
    for (const c of this.conns.values()) if (c.open) { try { c.send(obj); } catch (e) { /* ok */ } }
  };
  P2PHub.prototype.close = function () { this.closed = true; try { this.peer.destroy(); } catch (e) { /* ok */ } };

  // celular ou convidado: entra na sala da TV
  function P2PClient(room, onMsg, onStatus) {
    this.room = room; this.onMsg = onMsg; this.onStatus = onStatus || function () {};
    this.conn = null; this.closed = false; this.retry = 1500;
    this.open();
  }
  P2PClient.prototype.open = function () {
    if (this.closed) return;
    this.onStatus('conectando');
    const peer = new window.Peer(peerOptions());
    this.peer = peer;
    peer.on('open', () => this.dial());
    peer.on('disconnected', () => { if (!this.closed && !peer.destroyed) { try { peer.reconnect(); } catch (e) { /* ok */ } } });
    peer.on('error', (err) => {
      if (this.closed) return;
      const t = err && err.type;
      if (t === 'browser-incompatible') { this.onStatus('sem-suporte'); return; }
      if (t === 'peer-unavailable') { this.onStatus('sem-tv'); this.later(() => this.dial()); return; }
      this.onStatus('caiu');
      if (peer.destroyed || t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') {
        try { peer.destroy(); } catch (e) { /* ok */ }
        this.later(() => this.open());
      }
    });
  };
  P2PClient.prototype.later = function (fn) {
    clearTimeout(this.t);
    this.t = setTimeout(fn, this.retry);
    this.retry = Math.min(8000, this.retry * 1.6);
  };
  P2PClient.prototype.dial = function () {
    if (this.closed || !this.peer || this.peer.destroyed) return;
    if (this.conn) { const old = this.conn; this.conn = null; try { old.close(); } catch (e) { /* ok */ } }
    const conn = this.peer.connect(PREFIX + this.room, { serialization: 'json', reliable: true });
    this.conn = conn;
    conn.on('open', () => { this.retry = 1500; this.onStatus('ok'); });
    conn.on('data', (d) => { if (isObj(d)) { try { this.onMsg(d); } catch (e) { /* ok */ } } });
    conn.on('close', () => {
      if (this.closed || this.conn !== conn) return;
      this.onStatus('caiu');
      this.onMsg({ type: 'peers', tv: 0, mic: 0, mics: [] });
      this.later(() => this.dial());
    });
  };
  P2PClient.prototype.send = function (obj) {
    if (this.conn && this.conn.open) { try { this.conn.send(obj); } catch (e) { /* ok */ } }
  };
  P2PClient.prototype.close = function () {
    this.closed = true; clearTimeout(this.t);
    try { this.peer.destroy(); } catch (e) { /* ok */ }
  };

  // Mesma chamada de antes; mode 'p2p' usa a internet, senão o servidor local
  function Link(room, role, onMsg, onStatus, mode) {
    if (mode === 'p2p') {
      if (typeof window.Peer !== 'function') { (onStatus || function () {})('sem-suporte'); return { send() {}, close() {} }; }
      return role === 'tv' ? new P2PHub(room, onMsg, onStatus) : new P2PClient(room, onMsg, onStatus);
    }
    return new WsLink(room, role, onMsg, onStatus);
  }

  // o servidor do Tributo está rodando? (no Netlify ou num site estático, não)
  Link.detect = async function () {
    try {
      const r = await fetch('api/info', { cache: 'no-store' });
      // só o servidor de casa responde com a lista de IPs; a função do Netlify também tem
      // api/info (para a busca), mas lá a sala é pela internet
      if (r.ok && /json/.test(r.headers.get('content-type') || '') && Array.isArray((await r.json()).ips)) return 'ws';
    } catch (e) { /* sem servidor */ }
    return 'p2p';
  };

  K.Link = Link;
})(window.K = window.K || {});
