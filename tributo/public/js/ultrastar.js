// Leitor de arquivos UltraStar (.txt): notas, letra, BPM e GAP.
// Formato: ": início duração tom sílaba" (normal), "*" dourada, "F" livre,
// "R"/"G" rap, "- início" quebra de linha, "E" fim. Tom 0 = Dó central (MIDI 60).
(function (K) {
  'use strict';

  function num(s) {
    return parseFloat(String(s).trim().replace(',', '.'));
  }

  function youtubeId(s) {
    if (!s) return '';
    s = String(s).trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);
    return m ? m[1] : '';
  }

  // Muitos arquivos UltraStar estão em Windows-1252, não UTF-8: tenta UTF-8 e cai
  // para 1252 se houver bytes inválidos (senão "canção" vira "can��o").
  function decode(buffer) {
    const bytes = new Uint8Array(buffer);
    if (typeof TextDecoder === 'undefined') { // navegador de TV muito antigo
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
    }
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  function parse(text) {
    const meta = { title: 'Sem título', artist: '', bpm: 0, gap: 0, relative: false, youtube: '', mp3: '', video: '', videogap: 0, start: 0, end: 0, chords: '' };
    const lines = [];
    let cur = { notes: [] };
    let relBase = 0;
    let player = 1; // dueto: só P1

    const rows = String(text).replace(/^\uFEFF/, '').split(/\r?\n/);
    for (const raw of rows) {
      if (!raw.trim()) continue;
      if (raw[0] === '#') {
        const i = raw.indexOf(':');
        if (i < 0) continue;
        const key = raw.slice(1, i).trim().toUpperCase();
        const val = raw.slice(i + 1).trim();
        if (key === 'TITLE') meta.title = val;
        else if (key === 'ARTIST') meta.artist = val;
        else if (key === 'BPM') meta.bpm = num(val);
        else if (key === 'GAP') meta.gap = num(val);
        else if (key === 'RELATIVE') meta.relative = /^y/i.test(val);
        else if (key === 'YOUTUBE') meta.youtube = youtubeId(val);
        else if (key === 'MP3' || key === 'AUDIO') meta.mp3 = val;
        else if (key === 'VIDEO') { meta.video = val; if (!meta.youtube) meta.youtube = youtubeId(val.includes('youtu') ? val : ''); }
        else if (key === 'VIDEOGAP') meta.videogap = num(val);
        else if (key === 'START') meta.start = num(val);
        else if (key === 'END') meta.end = num(val);
        else if (key === 'CHORDS') meta.chords = val; // extensão deste app: "batida:acorde ..."
        continue;
      }
      const t = raw[0];
      if (t === 'E') break;
      if (t === 'P') { player = parseInt(raw.slice(1), 10) || 1; continue; }
      if (player !== 1) continue;
      if (t === '-') {
        const parts = raw.slice(1).trim().split(/\s+/);
        if (cur.notes.length) lines.push(cur);
        cur = { notes: [] };
        if (meta.relative) relBase += parseInt(parts[1] !== undefined ? parts[1] : parts[0], 10) || 0;
        continue;
      }
      if (':*FRG'.includes(t)) {
        const m = raw.slice(1).match(/^\s*(-?\d+)\s+(\d+)\s+(-?\d+)\s?(.*)$/);
        if (!m) continue;
        const type = t === '*' ? 'golden' : t === 'F' ? 'free' : (t === 'R' || t === 'G') ? 'rap' : 'normal';
        cur.notes.push({
          type,
          beat: parseInt(m[1], 10) + relBase,
          len: parseInt(m[2], 10),
          pitch: parseInt(m[3], 10),
          text: m[4].replace(/~/g, '') // "~" só marca continuação da sílaba
        });
      }
    }
    if (cur.notes.length) lines.push(cur);
    if (!meta.bpm) throw new Error('O arquivo não tem #BPM, então não dá para calcular o tempo das notas.');
    if (!lines.length) throw new Error('Não achei notas no arquivo.');

    const secPerBeat = 60 / (meta.bpm * 4);
    const gap = meta.gap / 1000;
    let min = Infinity, max = -Infinity;
    const all = [];
    lines.forEach((ln, li) => {
      ln.notes.forEach((n) => {
        n.t0 = gap + n.beat * secPerBeat;
        n.t1 = gap + (n.beat + n.len) * secPerBeat;
        n.midi = 60 + n.pitch;
        n.line = li;
        if (n.type !== 'free') { min = Math.min(min, n.midi); max = Math.max(max, n.midi); }
        all.push(n);
      });
      ln.t0 = ln.notes[0].t0;
      ln.t1 = ln.notes[ln.notes.length - 1].t1;
      ln.text = ln.notes.map((n) => n.text).join('');
    });
    all.sort((a, b) => a.t0 - b.t0);
    all.forEach((n, i) => { n.idx = i; });
    if (!isFinite(min)) { min = 60; max = 72; }
    return { meta, lines, notes: all, minMidi: min, maxMidi: max, duration: all[all.length - 1].t1, secPerBeat };
  }

  K.UltraStar = { parse, youtubeId, decode };
})(window.K = window.K || {});
