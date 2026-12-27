// Meu acervo: músicas UltraStar que a família já tem, guardadas só neste aparelho.
// Aceita arquivos soltos, uma pasta inteira ou um .zip. Lê o .txt de notas, acha o áudio
// e a capa que ele cita (#MP3/#AUDIO, #VIDEO, #COVER) e guarda tudo no IndexedDB, então
// funciona sem internet e nada vai para o site nem para outra pessoa.
// O .zip é aberto no próprio navegador (DecompressionStream, sem biblioteca).
(function (K) {
  'use strict';
  const DB = 'tributo-meu', STORE = 'musicas';
  const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;
  const VIDEO = /\.(mp4|m4v|webm|mov)$/i;
  const IMAGE = /\.(jpe?g|png|webp|gif)$/i;
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('Este navegador não guarda músicas.')); return; }
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: 'id' }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  function done(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
  async function store(mode) { return (await open()).transaction(STORE, mode).objectStore(STORE); }

  // ---------- .zip ----------
  // lê só o índice do fim do arquivo e descompacta cada parte quando for usada
  async function readZip(file) {
    const tailLen = Math.min(file.size, 66000);
    const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Esse .zip não abriu (arquivo incompleto?).');
    const count = tail.getUint16(eocd + 10, true);
    const cdSize = tail.getUint32(eocd + 12, true);
    const cdOff = tail.getUint32(eocd + 16, true);
    const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
    const utf8 = new TextDecoder('utf-8'), latin = new TextDecoder('windows-1252');
    const out = [];
    let p = 0;
    for (let n = 0; n < count && p + 46 <= cd.byteLength; n++) {
      if (cd.getUint32(p, true) !== 0x02014b50) break;
      const flags = cd.getUint16(p + 8, true), method = cd.getUint16(p + 10, true);
      const csize = cd.getUint32(p + 20, true), nlen = cd.getUint16(p + 28, true);
      const xlen = cd.getUint16(p + 30, true), clen = cd.getUint16(p + 32, true);
      const local = cd.getUint32(p + 42, true);
      const raw = new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nlen);
      const path = (flags & 0x800 ? utf8 : latin).decode(raw);
      p += 46 + nlen + xlen + clen;
      if (path.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(path)) continue;
      if (method !== 0 && method !== 8) continue;
      out.push({
        path,
        blob: async () => {
          const h = new DataView(await file.slice(local, local + 30).arrayBuffer());
          const start = local + 30 + h.getUint16(26, true) + h.getUint16(28, true);
          const part = file.slice(start, start + csize);
          if (method === 0) return part;
          if (typeof DecompressionStream !== 'function') throw new Error('Este navegador não abre .zip. Descompacte e escolha a pasta.');
          return new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
        }
      });
    }
    return out;
  }

  // ---------- montar as músicas ----------
  const base = (p) => p.split('/').pop();
  const dir = (p) => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); };
  const stem = (p) => base(p).replace(/\.[^.]+$/, '').toLowerCase();
  function hashId(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function tag(text, key) {
    const m = text.match(new RegExp('^#' + key + ':(.*)$', 'mi'));
    return m ? m[1].trim() : '';
  }

  async function smallCover(blob) {
    try {
      const bmp = await createImageBitmap(blob);
      const s = 240 / Math.max(bmp.width, bmp.height);
      const w = Math.max(1, Math.round(bmp.width * Math.min(1, s))), h = Math.max(1, Math.round(bmp.height * Math.min(1, s)));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      return await new Promise((res) => c.toBlob((b) => res(b || blob), 'image/webp', 0.8));
    } catch (e) { return blob.size < 600000 ? blob : null; }
  }

  // entries: [{ path, blob: () => Promise<Blob> }]
  async function importEntries(entries, onStep) {
    const byDir = new Map();
    entries.forEach((e) => { const d = dir(e.path); if (!byDir.has(d)) byDir.set(d, []); byDir.get(d).push(e); });
    const txts = entries.filter((e) => /\.txt$/i.test(e.path));
    const result = { added: [], skipped: [] };
    let i = 0;
    for (const t of txts) {
      i++;
      if (onStep) onStep(i, txts.length);
      let text;
      try { text = K.UltraStar.decode(await (await t.blob()).arrayBuffer()); } catch (e) { result.skipped.push(base(t.path) + ': não abriu'); continue; }
      if (!/^#BPM:/mi.test(text) || !/^[:*FRG]\s/m.test(text)) { if (/^#TITLE:/mi.test(text)) result.skipped.push(base(t.path) + ': não tem notas'); continue; }
      let song;
      try { song = K.UltraStar.parse(text); } catch (e) { result.skipped.push(base(t.path) + ': ' + e.message); continue; }
      const here = byDir.get(dir(t.path)) || [];
      const find = (name) => { if (!name) return null; const n = base(name.replace(/\\/g, '/')).toLowerCase(); return here.find((e) => base(e.path).toLowerCase() === n) || null; };
      const alone = txts.filter((x) => dir(x.path) === dir(t.path)).length === 1;
      const pick = (re) => here.find((e) => re.test(e.path) && stem(e.path) === stem(t.path)) || (alone ? here.find((e) => re.test(e.path)) : null);
      let media = find(tag(text, 'MP3')) || find(tag(text, 'AUDIO'));
      if (media && !(AUDIO.test(media.path) || VIDEO.test(media.path))) media = null;
      if (!media) media = find(tag(text, 'VIDEO'));
      if (media && !(AUDIO.test(media.path) || VIDEO.test(media.path))) media = null;
      if (!media) media = pick(AUDIO) || pick(VIDEO);
      const cover = find(tag(text, 'COVER')) || pick(IMAGE);
      const title = song.meta.title, artist = song.meta.artist;
      const rec = {
        id: hashId((artist + '|' + title).toLowerCase()), title, artist,
        lang: tag(text, 'LANGUAGE'), text, added: Date.now(),
        media: null, mediaName: '', cover: null, notes: song.notes.length, youtube: song.meta.youtube || ''
      };
      try {
        if (media) { rec.media = await media.blob(); rec.mediaName = base(media.path); }
        if (cover && IMAGE.test(cover.path)) rec.cover = await smallCover(await cover.blob());
        await done((await store('readwrite')).put(rec));
        result.added.push(rec);
      } catch (e) {
        if (e && e.name === 'QuotaExceededError') { result.skipped.push('Acabou o espaço deste aparelho em "' + title + '"'); break; }
        result.skipped.push(title + ': ' + (e.message || 'não salvou'));
      }
    }
    if (!txts.length) result.skipped.push('Nenhum arquivo .txt de notas foi escolhido.');
    return result;
  }

  // files: FileList de um <input> (arquivos soltos, pasta ou .zip)
  async function importFiles(files, onStep) {
    const entries = [];
    for (const f of Array.from(files)) {
      if (/\.zip$/i.test(f.name)) {
        const z = await readZip(f);
        const root = (f.webkitRelativePath || f.name).replace(/\.zip$/i, '');
        z.forEach((e) => entries.push({ path: root + '/' + e.path, blob: e.blob }));
      } else entries.push({ path: f.webkitRelativePath || f.name, blob: async () => f });
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    return importEntries(entries, onStep);
  }

  async function list() {
    try {
      const rows = await done((await store('readonly')).getAll());
      return rows.sort((a, b) => (a.artist + a.title).localeCompare(b.artist + b.title, 'pt'));
    } catch (e) { return []; }
  }
  async function get(id) { try { return await done((await store('readonly')).get(id)); } catch (e) { return null; } }
  async function remove(id) { await done((await store('readwrite')).delete(id)); }
  async function usage() {
    try { const e = await navigator.storage.estimate(); return e; } catch (e) { return null; }
  }

  K.MeuAcervo = { importFiles, importEntries, readZip, list, get, remove, usage };
})(window.K = window.K || {});
