// Pontuação estilo karaokê de notas: compara o tom cantado com a nota alvo,
// aceitando qualquer oitava (homem e mulher cantam a mesma música).
// 9.000 pontos pelas notas (douradas valem o dobro) + 1.000 de bônus por linhas.
// Cada cantor tem o seu Scorer; nada é gravado nas notas da música.
//
// Em vez de "classificar" cada leitura como certa ou errada no instante exato,
// o Scorer DECIDE a que nota cada leitura pertence:
// 1. Atraso aprendido sozinho: a cada 1,5 s ele testa atrasos de 0 a 900 ms nas
//    últimas leituras (correlação cruzada entre a voz e a melodia) e anda na
//    direção do melhor, com histerese para não ficar pulando.
// 2. Alinhamento monotônico (uma versão online e gulosa do DTW/Viterbi): cada
//    leitura escolhe, entre as notas próximas no tempo, a de menor custo
//    (distância de tom + quanto está fora da nota), sem nunca voltar para uma
//    nota que já passou. Quem adianta ou atrasa um pouco a sílaba ainda pontua.
(function (K) {
  'use strict';

  const TOL = { facil: 2, normal: 1, dificil: 0 }; // semitons de folga
  const SLACK = { facil: 0.18, normal: 0.12, dificil: 0.08 }; // segundos de folga no ritmo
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

  // opts.lag: atraso inicial da voz (s); opts.auto: aprende o atraso sozinho
  function Scorer(song, level, opts) {
    opts = opts || {};
    this.song = song;
    this.tol = TOL[level] !== undefined ? TOL[level] : 1;
    this.slack = SLACK[level] !== undefined ? SLACK[level] : 0.12;
    this.lag = Math.max(0, Math.min(0.9, opts.lag || 0));
    this.auto = opts.auto !== false;
    this.bufT = new Float64Array(600); this.bufM = new Float32Array(600); // últimas leituras com voz
    // início de cada nota, para buscar por bisseção
    this.starts = song.notes.map((n) => n.t0);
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
    this.lastIdx = -1;     // última nota acertada: o alinhamento só anda para frente
    this.bufN = 0; this.bufPos = 0;
    this.nextEstimate = 0;
    this.lagHistory = [];  // atraso aprendido ao longo da música (para o gráfico e testes)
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

  // primeira nota que começa depois de t (bisseção)
  Scorer.prototype.firstAfter = function (t) {
    const a = this.starts;
    let lo = 0, hi = a.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m + 1; else hi = m; }
    return lo;
  };

  // A decisão: entre as notas perto de t, qual esta leitura está cantando?
  // Custo = distância de tom (semitons, qualquer oitava) + tempo fora da nota / folga.
  Scorer.prototype.decide = function (t, midi) {
    const notes = this.song.notes, slack = this.slack;
    let best = null, bestCost = Infinity, bestPitch = Infinity;
    const end = Math.min(notes.length, this.firstAfter(t + slack) );
    for (let i = Math.max(0, this.lastIdx, end - 4); i < end; i++) {
      const n = notes[i];
      if (n.type === 'free' || t >= n.t1 + slack) continue;
      const out = t < n.t0 ? n.t0 - t : t >= n.t1 ? t - n.t1 : 0;
      const pitch = n.type === 'rap' ? 0 : pcDist(midi, n.midi);
      const cost = pitch + out / slack;
      if (cost < bestCost) { bestCost = cost; best = n; bestPitch = pitch; }
    }
    return best && bestPitch <= this.tol ? best : null;
  };

  // Correlação cruzada nas últimas leituras: qual atraso faz a voz bater com a melodia?
  Scorer.prototype.matchesAt = function (lag) {
    const notes = this.song.notes;
    let h = 0;
    for (let k = 0; k < this.bufN; k++) {
      const t = this.bufT[k] - lag;
      const i = this.firstAfter(t) - 1;
      if (i < 0) continue;
      const n = notes[i];
      if (t < n.t1 && n.type !== 'free' && (n.type === 'rap' || pcDist(this.bufM[k], n.midi) <= this.tol)) h++;
    }
    return h;
  };
  Scorer.prototype.estimateLag = function () {
    if (this.bufN < 60) return;
    const cur = this.matchesAt(this.lag);
    let bestH = -1, best = this.lag;
    const scores = [];
    for (let ms = 0; ms <= 900; ms += 10) { const h = this.matchesAt(ms / 1000); scores.push(h); if (h > bestH) { bestH = h; best = ms / 1000; } }
    // entre os quase empatados, fica com o mais perto do atual (estabilidade)
    for (let i = 0; i < scores.length; i++) {
      if (scores[i] >= bestH * 0.97 && Math.abs(i / 100 - this.lag) < Math.abs(best - this.lag)) best = i / 100;
    }
    // só confia num pico claro: bem acima da média de todos os atrasos testados
    // (voz aleatória dá uma curva achatada) e melhor que o atraso atual
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    if (bestH >= 25 && bestH >= mean * 1.4 && bestH >= cur * 1.05 + 2) this.lag += 0.7 * (best - this.lag);
    this.lagHistory.push(Math.round(this.lag * 1000));
  };

  // Recebe uma leitura do microfone no tempo t da MÚSICA (sem descontar atraso).
  Scorer.prototype.feed = function (tRaw, midi) {
    const dt = this.lastT === null ? 0 : Math.max(0, Math.min(0.1, tRaw - this.lastT));
    this.lastT = tRaw;
    if (midi !== null && this.auto) {
      this.bufT[this.bufPos] = tRaw; this.bufM[this.bufPos] = midi;
      this.bufPos = (this.bufPos + 1) % this.bufT.length;
      this.bufN = Math.min(this.bufN + 1, this.bufT.length);
      if (tRaw >= this.nextEstimate) { this.nextEstimate = tRaw + 1.5; this.estimateLag(); }
    }
    const t = tRaw - this.lag;
    let note = this.noteAt(t);
    let hit = false;
    if (midi !== null) {
      const chosen = this.decide(t, midi);
      if (chosen) {
        note = chosen; hit = true;
        this.lastIdx = chosen.idx;
        const len = chosen.t1 - chosen.t0;
        const add = Math.min(dt, len - this.hit[chosen.idx]);
        if (add > 0) {
          this.hit[chosen.idx] += add;
          this.notePoints += add * (chosen.type === 'golden' ? 2 : 1) * this.pointsPerWeight;
        }
      }
    }
    this.closeLines(t);
    return { note, hit, t };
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
      if (this.doneLines.has(i) || t < ln.t1 + this.slack + 0.15) continue;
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
