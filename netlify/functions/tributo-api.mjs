// Tributo · API no próprio Netlify do portfólio (Netlify Functions + Netlify Blobs).
// Fica em /tributo/api/* e funciona sem conta nova nem servidor à parte:
//   GET  /tributo/api/info                     o que está disponível
//   GET  /tributo/api/yt-search?q=             busca no YouTube com a chave do site (YT_API_KEY)
//   GET  /tributo/api/yt-trending?region=BR    músicas em alta (mesma chave)
//   GET  /tributo/api/musicas                  lista compartilhada (mais cantadas)
//   POST /tributo/api/musicas { id, pontos }   registra uma rodada de um vídeo do YouTube
// A lista guarda só o código do vídeo, o título e o canal (do oEmbed do YouTube, nunca do
// texto que o app manda), quantas vezes foi cantada e o recorde. Sem áudio, letra ou arquivo.
// Fonte: tributo/netlify/tributo-api.mjs (cópia em netlify/functions/).
import { getStore } from "@netlify/blobs";

const ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_POR_HORA = 40;
const MAX_MUSICAS = 3000;

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });

function store() { return getStore({ name: "tributo-musicas", consistency: "strong" }); }

async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tributo:" + s));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// mesma origem (o próprio site ou a prévia dele) pode gravar
function mesmaOrigem(req) {
  const host = new URL(req.url).host;
  const from = req.headers.get("origin") || req.headers.get("referer") || "";
  try { return new URL(from).host === host; } catch { return false; }
}

async function youtube(path, params) {
  const key = process.env.YT_API_KEY;
  if (!key) return json({ error: "O site ainda não tem a chave do YouTube." }, 503);
  const qs = new URLSearchParams({ ...params, key });
  const r = await fetch("https://www.googleapis.com/youtube/v3/" + path + "?" + qs);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const reason = d && d.error && d.error.errors && d.error.errors[0] && d.error.errors[0].reason;
    return json({ error: reason === "quotaExceeded" ? "A cota diária da chave do YouTube acabou. Volta amanhã; colar o link continua funcionando." : "A busca do YouTube falhou (" + r.status + ")." }, 502);
  }
  return json({ items: d.items || [] }, 200, { "cache-control": "public, max-age=" + (path === "videos" ? 3600 : 600) });
}

async function oembed(id) {
  const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id));
  if (!r.ok) return null;
  const d = await r.json();
  return { titulo: String(d.title || "").slice(0, 140), canal: String(d.author_name || "").slice(0, 80) };
}

async function lerLista(st) { return (await st.get("lista", { type: "json" })) || { v: 1, musicas: {} }; }

export default async (req) => {
  const url = new URL(req.url);
  const rota = (url.pathname.match(/\/api\/([a-z-]+)\/?$/) || [])[1] || "";

  if (rota === "info" && req.method === "GET") return json({ ytSearch: !!process.env.YT_API_KEY, musicas: true });

  if (rota === "yt-search" && req.method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) return json({ items: [] });
    // cada busca gasta 100 das 10 mil unidades diárias da chave; a mesma busca fica guardada 7 dias
    const chave = "busca/" + (await hash(q.toLowerCase().replace(/\s+/g, " ")));
    const cache = getStore({ name: "tributo-busca" });
    const salvo = await cache.get(chave, { type: "json" }).catch(() => null);
    if (salvo && Date.now() - salvo.t < 7 * 864e5) return json({ items: salvo.items, cache: true }, 200, { "cache-control": "public, max-age=600" });
    const r = await youtube("search", { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "20", q });
    if (r.status === 200) {
      const d = await r.clone().json();
      await cache.setJSON(chave, { t: Date.now(), items: d.items }).catch(() => {});
    }
    return r;
  }

  if (rota === "yt-trending" && req.method === "GET") {
    const region = /^[A-Z]{2}$/.test(url.searchParams.get("region") || "") ? url.searchParams.get("region") : "BR";
    return youtube("videos", { part: "snippet", chart: "mostPopular", videoCategoryId: "10", maxResults: "30", regionCode: region });
  }

  if (rota === "musicas" && req.method === "GET") {
    const ordem = url.searchParams.get("ordem") === "novas" ? "novas" : "top";
    const limite = Math.max(1, Math.min(200, parseInt(url.searchParams.get("limite") || "100", 10) || 100));
    const lista = await lerLista(store());
    const todas = Object.entries(lista.musicas).filter(([, m]) => !m.oculta).map(([id, m]) => ({ id, ...m }));
    todas.sort(ordem === "novas" ? (a, b) => b.primeira - a.primeira : (a, b) => b.vezes - a.vezes || b.ultima - a.ultima);
    return json({ total: todas.length, musicas: todas.slice(0, limite).map(({ id, titulo, canal, vezes, recorde }) => ({ id, titulo, canal, vezes, recorde })) }, 200, { "cache-control": "public, max-age=60" });
  }

  if (rota === "musicas" && req.method === "POST") {
    if (!mesmaOrigem(req)) return json({ erro: "Origem não permitida." }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ erro: "Corpo inválido." }, 400); }
    const id = String((body && body.id) || "");
    if (!ID.test(id)) return json({ erro: "Código de vídeo inválido." }, 400);
    const pontos = Math.max(0, Math.min(10000, Math.round(Number(body.pontos) || 0)));
    const st = store();
    const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "local";
    const chaveLim = "lim/" + (await hash(ip)) + "/" + Math.floor(Date.now() / 3600e3);
    const n = (await st.get(chaveLim, { type: "json" })) || 0;
    if (n >= MAX_POR_HORA) return json({ erro: "Muitas músicas em pouco tempo. Tente daqui a pouco." }, 429);
    await st.setJSON(chaveLim, n + 1);
    const lista = await lerLista(st);
    const agora = Date.now();
    let m = lista.musicas[id];
    if (!m) {
      if (Object.keys(lista.musicas).length >= MAX_MUSICAS) return json({ erro: "A lista está cheia." }, 507);
      const info = await oembed(id);
      if (!info) return json({ erro: "O YouTube não confirmou esse vídeo." }, 422);
      m = lista.musicas[id] = { ...info, vezes: 0, recorde: 0, primeira: agora, ultima: agora };
    }
    m.vezes += 1;
    m.recorde = Math.max(m.recorde || 0, pontos);
    m.ultima = agora;
    await st.setJSON("lista", lista);
    return json({ ok: true, musica: { id, titulo: m.titulo, canal: m.canal, vezes: m.vezes, recorde: m.recorde } });
  }

  return json({ erro: "Não encontrado." }, 404);
};

export const config = { path: "/tributo/api/*" };
