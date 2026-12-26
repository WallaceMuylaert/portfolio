// Pontuação estilo karaokê de notas: compara o tom cantado com a nota alvo,
// aceitando qualquer oitava (homem e mulher cantam a mesma música).
// 9.000 pontos pelas notas (douradas valem o dobro) + 1.000 de bônus por linhas.
// Cada cantor tem o seu Scorer; nada é gravado nas notas da música.
(function (K) {
  'use strict';

  const TOL = { facil: 2, normal: 1, dificil: 0 }; // semitons de folga
  const RATINGS = [
    [0.95, 'Perfeito!'], [0.8, 'Ótimo!'], [0.6, 'Bom'], [0.4, 'Ok'], [0.2, 'Fraco'], [0, 'Quase nada']
  ];

  function pcDist(a, b) {
    const d = (((Math.round(a) - Math.round(b)) % 12) + 12) % 12;
    return Math.min(d, 12 - d);
  }

  // Leva o tom cantado para a oitava mais próxima do alvo (só para desenhar).
  function foldTo(midi, target) {
    return midi + 12 * Math.round((target - midi) / 12);
  }

  function rate(r) {
    for (const [min, label] of RATINGS) if (r >= min) return label;
    return RATINGS[RATINGS.length - 1][1];
  }

  function weightOf(n) {
    return n.type === 'free' ? 0 : (n.t1 - n.t0) * (n.type === 'golden' ? 2 : 1);
  }

  function Scorer(song, level) {
    this.song = song;
    this.tol = TOL[level] !== undefined ? TOL[level] : 1;
    let weightSum = 0;
    for (const n of song.notes) weightSum += weightOf(n);
    this.pointsPerWeight = weightSum ? 9000 / weightSum : 0;
    this.lineBonusEach = song.lines.length ? 1000 / song.lines.length : 0;
    this.hit = new Float64Array(song.notes.length); // segundos acertados de cada nota
    this.reset();
  }

  Scorer.prototype.reset = function () {
    this.idx = 0;
    this.lastT = null;
    this.notePoints = 0;
    this.linePoints = 0;
    this.doneLines = new Set();
    this.lineResults = [];
    this.hit.fill(0);
  };

  // Nota alvo no instante t (ou null). Anda para frente e para trás.
  Scorer.prototype.noteAt = function (t) {
    const notes = this.song.notes;
    if (!notes.length) return null;
    if (this.idx >= notes.length) this.idx = 0;
    while (this.idx > 0 && notes[this.idx].t0 > t) this.idx--;
    while (this.idx < notes.length - 1 && notes[this.idx].t1 <= t) this.idx++;
    const n = notes[this.idx];
    return n.t0 <= t && t < n.t1 ? n : null;
  };

  // Recebe uma leitura do microfone no tempo t (segundos de música).
  Scorer.prototype.feed = function (t, midi) {
    const dt = this.lastT === null ? 0 : Math.max(0, Math.min(0.1, t - this.lastT));
    this.lastT = t;
    const note = this.noteAt(t);
    let hit = false;
    if (note && midi !== null && note.type !== 'free') {
      hit = note.type === 'rap' ? true : pcDist(midi, note.midi) <= this.tol;
      if (hit) {
        const len = note.t1 - note.t0;
        const add = Math.min(dt, len - this.hit[note.idx]);
        if (add > 0) {
          this.hit[note.idx] += add;
          this.notePoints += add * (note.type === 'golden' ? 2 : 1) * this.pointsPerWeight;
        }
      }
    }
    this.closeLines(t);
    return { note, hit };
  };

  // fração acertada de uma nota (para desenhar)
  Scorer.prototype.ratioOf = function (n) {
    const len = n.t1 - n.t0;
    return len > 0 ? Math.min(1, this.hit[n.idx] / len) : 0;
  };

  // Fecha as linhas que já passaram e dá o bônus.
  Scorer.prototype.closeLines = function (t) {
    const lines = this.song.lines;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (this.doneLines.has(i) || t < ln.t1 + 0.15) continue;
      this.doneLines.add(i);
      let w = 0, got = 0;
      for (const n of ln.notes) {
        const nw = weightOf(n);
        if (!nw) continue;
        // quem segurou 90% da nota leva a nota inteira (a leitura é a cada ~30 ms)
        const len = n.t1 - n.t0;
        if (this.hit[n.idx] >= 0.9 * len && this.hit[n.idx] < len) {
          this.notePoints += (len - this.hit[n.idx]) * (n.type === 'golden' ? 2 : 1) * this.pointsPerWeight;
          this.hit[n.idx] = len;
        }
        w += nw;
        got += (this.hit[n.idx] / len) * nw;
      }
      const ratio = w ? got / w : 1;
      // bônus cresce com o acerto, nada abaixo de 30%
      this.linePoints += this.lineBonusEach * Math.max(0, Math.min(1, (ratio - 0.3) / 0.6));
      const res = { line: i, ratio, label: rate(ratio) };
      this.lineResults.push(res);
      if (this.onLine) this.onLine(res);
    }
  };

  Scorer.prototype.total = function () {
    return Math.round(this.notePoints + this.linePoints);
  };

  // Depois da música: testa atrasos de 0 a 900 ms com as leituras gravadas
  // (raw = [tempo, tom, tempo, tom...]) e diz qual faria a voz bater melhor.
  function bestLatency(song, raw, tol, current) {
    const notes = song.notes;
    if (raw.length < 200 || !notes.length) return null;
    function hits(ms) {
      let h = 0, j = 0;
      for (let i = 0; i < raw.length; i += 2) {
        const t = raw[i] - ms / 1000;
        while (j < notes.length - 1 && notes[j].t1 <= t) j++;
        while (j > 0 && notes[j].t0 > t) j--;
        const n = notes[j];
        if (n.t0 <= t && t < n.t1 && n.type !== 'free' && pcDist(raw[i + 1], n.midi) <= tol) h++;
      }
      return h;
    }
    const cur = hits(current);
    let best = current, bestH = cur;
    for (let ms = 0; ms <= 900; ms += 10) { const h = hits(ms); if (h > bestH) { bestH = h; best = ms; } }
    if (Math.abs(best - current) < 60 || bestH < cur * 1.1) return null;
    return best;
  }

  // Modo livre: sem arquivo de notas não há melodia para comparar.
  // Mede só se a voz fica perto de alguma nota da escala (afinação geral).
  function FreeMeter() { this.reset(); }
  FreeMeter.prototype.reset = function () { this.voiced = 0; this.inTune = 0; };
  FreeMeter.prototype.feed = function (midi) {
    if (midi === null) return null;
    const cents = Math.abs(midi - Math.round(midi)) * 100;
    this.voiced++;
    if (cents <= 25) this.inTune++;
    return cents;
  };
  FreeMeter.prototype.percent = function () {
    return this.voiced ? Math.round((100 * this.inTune) / this.voiced) : 0;
  };

  K.Scoring = { Scorer, FreeMeter, foldTo, pcDist, rate, bestLatency, TOL };
})(window.K = window.K || {});
