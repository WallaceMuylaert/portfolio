// Desenho da faixa de notas (rolando da direita para a esquerda), com o traço
// da voz de cada cantor na cor dele, e da letra.
(function (K) {
  'use strict';

  const BEFORE = 1.6;  // segundos visíveis antes do cursor
  const AFTER = 4.4;   // segundos visíveis depois do cursor

  function Lane(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.trails = new Map(); // id do cantor -> pontos
    this.last = new Map();   // id do cantor -> última nota alvo (para dobrar oitava)
    this.song = null;
  }

  Lane.prototype.setSong = function (song) {
    this.song = song;
    this.clearTrail();
    // faixa vertical: extensão da música com folga
    this.lo = song.minMidi - 3;
    this.hi = song.maxMidi + 3;
    if (this.hi - this.lo < 14) { const mid = (this.hi + this.lo) / 2; this.lo = mid - 7; this.hi = mid + 7; }
  };

  Lane.prototype.addSung = function (pid, t, midi, hit, target) {
    let tr = this.trails.get(pid);
    if (!tr) { tr = []; this.trails.set(pid, tr); }
    if (midi === null) { tr.push({ t, y: null }); return; }
    if (target !== undefined && target !== null) this.last.set(pid, target);
    const ref = this.last.has(pid) ? this.last.get(pid) : (this.lo + this.hi) / 2;
    tr.push({ t, y: K.Scoring.foldTo(midi, ref), hit, midi });
    if (tr.length > 600) tr.splice(0, 200);
  };

  Lane.prototype.clearTrail = function () { this.trails.clear(); this.last.clear(); };

  // players: [{id, color}]; fillOf(n) -> {ratio, color} da melhor parte acertada
  Lane.prototype.draw = function (now, players, fillOf) {
    const c = this.c, g = this.g;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!this.song) return;
    const lo = this.lo, hi = this.hi;
    const px = w / (BEFORE + AFTER);
    const cx = BEFORE * px;
    const X = (t) => cx + (t - now) * px;
    const Y = (m) => h - 10 - ((m - lo) / (hi - lo)) * (h - 20);
    const row = (h - 20) / (hi - lo);

    // linhas de fundo a cada Dó
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = 1;
    for (let m = Math.ceil(lo); m <= hi; m++) {
      if (m % 12 !== 0) continue;
      g.beginPath(); g.moveTo(0, Y(m)); g.lineTo(w, Y(m)); g.stroke();
    }

    // régua à esquerda: nome das notas (Dó, Ré, Mi...). Em cima é agudo, embaixo é grave.
    const fs = Math.max(10, Math.min(15, row * 0.9));
    g.font = '600 ' + fs + 'px Inter, system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    // com pouco espaço, pula o nome que ficaria colado no anterior (Mi/Fá e Si/Dó ficam a meio tom)
    const step = row >= fs * 1.5 ? [0, 2, 4, 5, 7, 9, 11] : row * 2 >= fs ? [0, 2, 4, 7, 9] : [0, 4, 7];
    for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) {
      const pc = (((m + (this.key || 0)) % 12) + 12) % 12;
      if (!step.includes(pc)) continue;
      g.fillStyle = pc === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.30)';
      g.fillText(K.Pitch.noteName(m + (this.key || 0)), 6, Y(m));
    }
    g.font = '700 11px Inter, system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.textAlign = 'right';
    g.textBaseline = 'top'; g.fillText('▲ agudo', cx - 8, 4);
    g.textBaseline = 'bottom'; g.fillText('▼ grave', cx - 8, h - 2);

    // notas alvo (o dourado vem do tema)
    const gold = K.Theme ? K.Theme.goldColor() : 'rgb(255,200,60)';
    const goldA = (a) => gold.replace('rgb(', 'rgba(').replace(')', ',' + a + ')');
    const barH = Math.max(8, Math.min(22, row * 0.9));
    for (const n of this.song.notes) {
      if (n.t1 < now - BEFORE || n.t0 > now + AFTER || n.type === 'free') continue;
      const x0 = X(n.t0), x1 = X(n.t1) - 2;
      const y = Y(n.midi) - barH / 2;
      const golden = n.type === 'golden';
      const bw = Math.max(4, x1 - x0);
      g.fillStyle = golden ? goldA(0.3) : 'rgba(255,255,255,0.16)';
      roundRect(g, x0, y, bw, barH, barH / 2);
      g.fill();
      g.strokeStyle = golden ? gold : 'rgba(255,255,255,0.75)';
      g.lineWidth = 1.5;
      g.stroke();
      const f = fillOf ? fillOf(n) : null;
      if (f && f.ratio > 0) {
        g.save();
        roundRect(g, x0, y, bw, barH, barH / 2);
        g.clip();
        g.fillStyle = golden ? gold : f.color;
        g.fillRect(x0, y, bw * f.ratio, barH);
        g.restore();
      }
      // nome da nota dentro da barra, quando cabe
      if (bw > 30) {
        const nm = K.Pitch.noteName(n.midi + (this.key || 0));
        g.textAlign = 'left';
        if (barH >= 14) { // dentro da barra
          g.font = '700 ' + Math.min(13, barH - 3) + 'px Inter, system-ui, sans-serif';
          g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,0.75)';
          g.fillText(nm, x0 + 8, y + barH / 2 + 0.5);
        } else { // barra fina: em cima dela
          g.font = '700 11px Inter, system-ui, sans-serif';
          g.textBaseline = 'bottom'; g.fillStyle = golden ? goldA(0.9) : 'rgba(255,255,255,0.7)';
          g.fillText(nm, x0 + 4, y - 1);
        }
      }
    }

    // traço da voz de cada cantor
    g.lineCap = 'round';
    for (const p of players || []) {
      const tr = this.trails.get(p.id);
      if (!tr) continue;
      let prev = null;
      for (const q of tr) {
        if (q.t < now - BEFORE - 0.2 || q.t > now + 0.05 || q.y === null) { prev = null; continue; }
        const x = X(q.t), y = Y(Math.max(lo, Math.min(hi, q.y)));
        if (prev && Math.abs(prev.y - y) < row * 2.5 && x - prev.x < 20) {
          g.globalAlpha = q.hit ? 1 : 0.4;
          g.lineWidth = q.hit ? 5 : 3;
          g.strokeStyle = p.color;
          g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(x, y); g.stroke();
        }
        prev = { x, y };
      }
      g.globalAlpha = 1;
      const last = tr[tr.length - 1];
      if (last && last.y !== null && now - last.t < 0.25) {
        const y = Y(Math.max(lo, Math.min(hi, last.y)));
        g.fillStyle = p.color;
        g.beginPath(); g.arc(cx, y, last.hit ? 8 : 6, 0, Math.PI * 2); g.fill();
        if (last.hit) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
        // a nota que a pessoa está cantando, ao lado da bolinha
        if (last.midi !== undefined && last.midi !== null) {
          g.font = '700 13px Inter, system-ui, sans-serif';
          g.textAlign = 'left'; g.textBaseline = 'middle';
          g.fillStyle = p.color;
          g.fillText(K.Pitch.noteName(last.midi + (this.key || 0)), cx + 12, y);
        }
      }
    }

    // cursor
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, h); g.stroke();
  };

  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // ---------- Letra ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // leadEl: barrinha que esvazia antes de uma linha começar (avisa quando entrar)
  function Lyrics(curEl, nextEl, leadEl) {
    this.cur = curEl; this.next = nextEl; this.lead = leadEl; this.song = null; this.shown = -2; this.spans = [];
  }
  Lyrics.prototype.setSong = function (song) {
    this.song = song; this.shown = -2; this.cur.innerHTML = ''; this.next.innerHTML = '';
    if (this.lead) this.lead.style.opacity = 0;
  };

  function lineHtml(ln) {
    return ln.notes.map((n) => '<span class="' + (n.type === 'golden' ? 'gold' : '') + '">' + esc(n.text) + '</span>').join('');
  }

  Lyrics.prototype.update = function (now) {
    const s = this.song;
    if (!s) return;
    // linha atual: a primeira que ainda não terminou
    const li = s.lines.findIndex((ln) => now < ln.t1 + 0.3);
    if (li !== this.shown) {
      this.shown = li;
      this.cur.innerHTML = li >= 0 ? lineHtml(s.lines[li]) : '';
      this.next.innerHTML = li >= 0 && li + 1 < s.lines.length ? lineHtml(s.lines[li + 1]) : '';
      this.spans = Array.from(this.cur.querySelectorAll('span'));
    }
    if (this.lead) {
      // contagem antes de entrar: aparece se faltam até 3 s e a pausa foi longa
      const ln = li >= 0 ? s.lines[li] : null;
      const wait = ln ? ln.t0 - now : 0;
      const prevEnd = li > 0 ? s.lines[li - 1].t1 : 0;
      const show = ln && wait > 0 && wait <= 3 && ln.t0 - prevEnd > 2.5;
      this.lead.style.opacity = show ? 1 : 0;
      if (show) this.lead.style.transform = 'scaleX(' + (wait / 3).toFixed(3) + ')';
    }
    if (li < 0) return;
    const ln = s.lines[li];
    ln.notes.forEach((n, i) => {
      const sp = this.spans[i];
      if (!sp) return;
      const p = now <= n.t0 ? 0 : now >= n.t1 ? 1 : (now - n.t0) / (n.t1 - n.t0);
      sp.style.setProperty('--p', (p * 100).toFixed(1) + '%');
    });
  };

  K.Lane = Lane;
  K.Lyrics = Lyrics;
  K.esc = esc;
})(window.K = window.K || {});
