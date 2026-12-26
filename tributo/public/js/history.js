// Histórico dos cantores, guardado só neste aparelho (IndexedDB).
// Cada rodada vira um registro { nome, música, pontos, nível, data }; dá para ver o
// recorde de cada um e se melhorou desde a última vez.
(function (K) {
  'use strict';
  const DB = 'tributo', STORE = 'rodadas';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('sem IndexedDB')); return; }
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const st = req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        st.createIndex('quem', ['nome', 'musica']);
        st.createIndex('data', 'data');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  function tx(mode) { return open().then((db) => db.transaction(STORE, mode).objectStore(STORE)); }
  function all(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
  const norm = (s) => String(s || '').trim().toLowerCase();

  // recorde e última rodada de alguém nesta música (antes de gravar a nova)
  async function lookup(nome, musica) {
    try {
      const st = await tx('readonly');
      const rows = await all(st.index('quem').getAll([norm(nome), norm(musica)]));
      if (!rows.length) return null;
      rows.sort((a, b) => a.data - b.data);
      return { best: Math.max(...rows.map((r) => r.pontos)), last: rows[rows.length - 1].pontos, times: rows.length };
    } catch (e) { return null; }
  }

  async function add(r) {
    try {
      const st = await tx('readwrite');
      await all(st.add({
        nome: norm(r.nome), nomeTela: String(r.nome || '').slice(0, 16),
        musica: norm(r.musica), musicaTela: String(r.musica || '').slice(0, 80),
        pontos: Math.round(r.pontos) || 0, nivel: r.nivel || '', livre: !!r.livre, data: Date.now()
      }));
      return true;
    } catch (e) { return false; }
  }

  // resumo por cantor: recorde, média das últimas 5 e se está subindo
  async function summary() {
    try {
      const st = await tx('readonly');
      const rows = (await all(st.getAll())).filter((r) => !r.livre);
      const by = new Map();
      rows.sort((a, b) => a.data - b.data).forEach((r) => {
        const s = by.get(r.nome) || { nome: r.nomeTela, rodadas: 0, best: 0, bestMusica: '', ult: [] };
        s.rodadas++;
        if (r.pontos > s.best) { s.best = r.pontos; s.bestMusica = r.musicaTela; }
        s.ult.push(r.pontos); if (s.ult.length > 10) s.ult.shift();
        by.set(r.nome, s);
      });
      return Array.from(by.values()).map((s) => {
        const half = Math.floor(s.ult.length / 2);
        const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
        const trend = s.ult.length >= 4 ? Math.round(avg(s.ult.slice(half)) - avg(s.ult.slice(0, half))) : null;
        return { nome: s.nome, rodadas: s.rodadas, best: s.best, bestMusica: s.bestMusica, media: Math.round(avg(s.ult.slice(-5))), trend };
      }).sort((a, b) => b.best - a.best);
    } catch (e) { return []; }
  }

  async function clear() { try { const st = await tx('readwrite'); await all(st.clear()); return true; } catch (e) { return false; } }

  K.History = { lookup, add, summary, clear };
})(window.K = window.K || {});
