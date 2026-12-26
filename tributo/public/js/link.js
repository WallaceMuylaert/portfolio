// Ligação TV <-> celular pelo servidor local (WebSocket), com reconexão.
(function (K) {
  'use strict';

  function Link(room, role, onMsg, onStatus) {
    this.room = room; this.role = role; this.onMsg = onMsg; this.onStatus = onStatus || function () {};
    this.ws = null; this.closed = false; this.retry = 500;
    this.connect();
  }

  Link.prototype.connect = function () {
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

  Link.prototype.send = function (obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  };

  Link.prototype.close = function () { this.closed = true; this.ws && this.ws.close(); };

  K.Link = Link;
})(window.K = window.K || {});
