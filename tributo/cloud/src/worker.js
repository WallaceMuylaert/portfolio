// Tributo · lista compartilhada das músicas do YouTube cantadas no app.
//
// Guarda só o código do vídeo, o título e o canal (lidos do próprio YouTube pelo oEmbed,
// nunca do texto que o app manda), quantas vezes foi cantada e o recorde. O código do
// vídeo é a chave, então nada se repete. Nenhum áudio, letra ou arquivo passa por aqui.
//
// Rotas:
//   GET  /api/musicas?limite=100&ordem=top|novas   lista
//   POST /api/musicas  { id, pontos? }              registra uma rodada
//   DELETE /api/musicas/:id  (Authorization: Bearer ADMIN_TOKEN)  esconde da lista
import { DurableObject } from 'cloudflare:workers';

const ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_POR_HORA = 40; // rodadas por endereço por hora

export class Acervo extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS musicas (
      id TEXT PRIMARY KEY, titulo TEXT NOT NULL, canal TEXT NOT NULL DEFAULT '',
      vezes INTEGER NOT NULL DEFAULT 0, recorde INTEGER NOT NULL DEFAULT 0,
      primeira INTEGER NOT NULL, ultima INTEGER NOT NULL, oculta INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS por_vezes ON musicas (oculta, vezes DESC, ultima DESC)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS limites (quem TEXT PRIMARY KEY, hora INTEGER NOT NULL, n INTEGER NOT NULL)');
  }

  // true se ainda pode gravar nesta hora
  permitir(quem) {
    const hora = Math.floor(Date.now() / 3600e3);
    const r = this.sql.exec('SELECT hora, n FROM limites WHERE quem = ?', quem).toArray()[0];
    if (!r || r.hora !== hora) {
      this.sql.exec('INSERT OR REPLACE INTO limites (quem, hora, n) VALUES (?, ?, 1)', quem, hora);
      if (Math.random() < 0.02) this.sql.exec('DELETE FROM limites WHERE hora < ?', hora - 1);
      return true;
    }
    if (r.n >= MAX_POR_HORA) return false;
    this.sql.exec('UPDATE limites SET n = n + 1 WHERE quem = ?', quem);
    return true;
  }

  conhece(id) { return this.sql.exec('SELECT 1 FROM musicas WHERE id = ?', id).toArray().length > 0; }

  registrar({ id, titulo, canal, pontos }) {
    const agora = Date.now();
    this.sql.exec(`INSERT INTO musicas (id, titulo, canal, vezes, recorde, primeira, ultima) VALUES (?, ?, ?, 1, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET vezes = vezes + 1, recorde = MAX(recorde, excluded.recorde), ultima = excluded.ultima`,
      id, titulo || '', canal || '', pontos, agora, agora);
    return this.sql.exec('SELECT id, titulo, canal, vezes, recorde FROM musicas WHERE id = ?', id).one();
  }

  listar(limite, ordem) {
    const by = ordem === 'novas' ? 'primeira DESC' : 'vezes DESC, ultima DESC';
    const rows = this.sql.exec(`SELECT id, titulo, canal, vezes, recorde FROM musicas WHERE oculta = 0 ORDER BY ${by} LIMIT ?`, limite).toArray();
    const total = this.sql.exec('SELECT COUNT(*) AS n FROM musicas WHERE oculta = 0').one().n;
    return { total, musicas: rows };
  }

  esconder(id) { this.sql.exec('UPDATE musicas SET oculta = 1 WHERE id = ?', id); return true; }
}

function origemPermitida(origin, env) {
  if (!origin) return false;
  return String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
    if (!p.includes('*')) return p === origin;
    const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+') + '$');
    return re.test(origin);
  });
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, cors) });
}

async function resumoIp(ip) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tributo:' + ip));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// título e canal oficiais; também confirma que o vídeo existe e pode ser incorporado
async function oembed(id, env) {
  if (env.OEMBED === 'off') return { titulo: 'Vídeo ' + id, canal: '' }; // só em testes locais
  const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
  if (!r.ok) return null;
  const d = await r.json();
  return { titulo: String(d.title || '').slice(0, 140), canal: String(d.author_name || '').slice(0, 80) };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    // a Origin manda; sem ela (alguns proxies a tiram), vale a origem do Referer
    let origin = req.headers.get('origin') || '';
    if (!origin) { try { origin = new URL(req.headers.get('referer') || '').origin; } catch (e) { origin = ''; } }
    const cors = origemPermitida(origin, env) ? {
      'access-control-allow-origin': origin, 'vary': 'origin',
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, authorization', 'access-control-max-age': '86400'
    } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: cors['access-control-allow-origin'] ? 204 : 403, headers: cors });
    const stub = env.ACERVO.get(env.ACERVO.idFromName('global'));

    if (url.pathname === '/api/musicas' && req.method === 'GET') {
      const limite = Math.max(1, Math.min(200, parseInt(url.searchParams.get('limite') || '100', 10) || 100));
      const ordem = url.searchParams.get('ordem') === 'novas' ? 'novas' : 'top';
      return json(await stub.listar(limite, ordem), 200, Object.assign({ 'cache-control': 'public, max-age=60' }, cors));
    }

    if (url.pathname === '/api/musicas' && req.method === 'POST') {
      if (!cors['access-control-allow-origin']) return json({ erro: 'Origem não permitida.' }, 403, cors);
      let body;
      try { body = await req.json(); } catch (e) { return json({ erro: 'Corpo inválido.' }, 400, cors); }
      const id = String(body && body.id || '');
      if (!ID.test(id)) return json({ erro: 'Código de vídeo inválido.' }, 400, cors);
      const pontos = Math.max(0, Math.min(10000, Math.round(Number(body.pontos) || 0)));
      const quem = await resumoIp(req.headers.get('cf-connecting-ip') || 'local');
      if (!(await stub.permitir(quem))) return json({ erro: 'Muitas músicas em pouco tempo. Tente daqui a pouco.' }, 429, cors);
      let info = { titulo: '', canal: '' };
      if (!(await stub.conhece(id))) {
        info = await oembed(id, env);
        if (!info) return json({ erro: 'O YouTube não confirmou esse vídeo.' }, 422, cors);
      }
      return json({ ok: true, musica: await stub.registrar({ id, titulo: info.titulo, canal: info.canal, pontos }) }, 200, cors);
    }

    const m = url.pathname.match(/^\/api\/musicas\/([A-Za-z0-9_-]{11})$/);
    if (m && req.method === 'DELETE') {
      const tok = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!env.ADMIN_TOKEN || tok !== env.ADMIN_TOKEN) return json({ erro: 'Sem permissão.' }, 401, cors);
      await stub.esconder(m[1]);
      return json({ ok: true }, 200, cors);
    }

    if (url.pathname === '/' || url.pathname === '/api') return json({ servico: 'Tributo · lista compartilhada', rotas: ['GET /api/musicas', 'POST /api/musicas'] }, 200, cors);
    return json({ erro: 'Não encontrado.' }, 404, cors);
  }
};
