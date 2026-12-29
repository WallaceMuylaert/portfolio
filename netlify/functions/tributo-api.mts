// Tributo · API no próprio Netlify do portfólio (Netlify Functions + Netlify Blobs).
// Fica em /tributo/api/* e funciona sem conta nova nem servidor à parte:
//   GET  /tributo/api/info                     o que está disponível
//   GET  /tributo/api/yt-search?q=             busca no YouTube: primeiro a busca interna (sem chave),
//                                              depois a oficial, se o site tiver a chave (YT_API_KEY)
//   GET  /tributo/api/yt-trending?region=BR    músicas em alta (mesma chave)
//   GET  /tributo/api/musicas                  lista compartilhada (mais cantadas)
//   POST /tributo/api/musicas { id, pontos }   registra uma rodada de um vídeo do YouTube
// A lista guarda só o código do vídeo, o título e o canal (do oEmbed do YouTube, nunca do
// texto que o app manda), quantas vezes foi cantada e o recorde. Sem áudio, letra ou arquivo.
// Cópia de netlify/functions/tributo-api.mts do portfólio.
import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";

interface Texto { simpleText?: string; runs?: { text: string }[] }
interface Video { videoId: string; upcomingEventData?: unknown; title?: Texto; ownerText?: Texto; longBylineText?: Texto; thumbnail?: { thumbnails?: { url: string }[] } }
interface Musica { titulo: string; canal: string; vezes: number; recorde: number; primeira: number; ultima: number; oculta?: boolean }
interface Lista { v: number; musicas: Record<string, Musica> }
type Store = ReturnType<typeof getStore>;

const ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_POR_HORA = 40;
const MAX_MUSICAS = 3000;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });

function store() { return getStore({ name: "tributo-musicas", consistency: "strong" }); }

async function hash(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tributo:" + s));
  return [...new Uint8Array(d).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// mesma origem (o próprio site ou a prévia dele) pode gravar
function mesmaOrigem(req: Request) {
  const host = new URL(req.url).host;
  const from = req.headers.get("origin") || req.headers.get("referer") || "";
  try { return new URL(from).host === host; } catch { return false; }
}

async function youtube(path: string, params: Record<string, string>) {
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

// Busca interna do YouTube (InnerTube, a mesma que o site deles usa). Não precisa de chave,
// mas não é uma API pública: vai contra os termos do YouTube e pode mudar ou ser bloqueada
// sem aviso. Por isso a resposta é lida procurando "videoRenderer" em qualquer lugar do JSON,
// e qualquer falha cai na busca oficial. Escolha do dono do site, em 2026-12-27.
function acharVideos(no: any, out: Video[]): Video[] {
  if (!no || typeof no !== "object" || out.length >= 40) return out;
  if (Array.isArray(no)) { for (const x of no) acharVideos(x, out); return out; }
  if (no.videoRenderer && no.videoRenderer.videoId) { out.push(no.videoRenderer); return out; }
  for (const k in no) acharVideos(no[k], out);
  return out;
}
const texto = (t?: Texto) => (t && (t.simpleText || (t.runs || []).map((r) => r.text).join(""))) || "";
async function buscaInterna(q: string) {
  const r = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
    method: "POST",
    headers: { "content-type": "application/json", "accept-language": "pt-BR,pt;q=0.9" },
    body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20251201.00.00", hl: "pt", gl: "BR" } }, query: q, params: "EgIQAQ%3D%3D" }),
    signal: AbortSignal.timeout(6000)
  });
  if (!r.ok) throw new Error("busca interna " + r.status);
  const vids = acharVideos(await r.json(), []).filter((v) => /^[A-Za-z0-9_-]{11}$/.test(v.videoId) && !v.upcomingEventData);
  if (!vids.length) throw new Error("busca interna sem resultados");
  // só os que deixam tocar fora do YouTube: o oEmbed oficial recusa os que não podem ser incorporados
  const ok = await Promise.all(vids.slice(0, 20).map((v) => fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + v.videoId), { signal: AbortSignal.timeout(4000) }).then((x) => x.ok).catch(() => true)));
  return vids.slice(0, 20).filter((_, i) => ok[i]).map((v) => {
    const thumb = ((v.thumbnail && v.thumbnail.thumbnails) || [])[0];
    return { id: { videoId: v.videoId }, snippet: { title: texto(v.title), channelTitle: texto(v.ownerText || v.longBylineText), thumbnails: { default: { url: thumb && /^https:\/\/i\.ytimg\.com\//.test(thumb.url) ? thumb.url.split("?")[0] : "https://i.ytimg.com/vi/" + v.videoId + "/default.jpg" } } } };
  });
}

async function oembed(id: string) {
  const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id));
  if (!r.ok) return null;
  const d = await r.json();
  return { titulo: String(d.title || "").slice(0, 140), canal: String(d.author_name || "").slice(0, 80) };
}

async function lerLista(st: Store): Promise<Lista> { return (await st.get("lista", { type: "json" })) || { v: 1, musicas: {} }; }

export default async (req: Request) => {
  const url = new URL(req.url);
  const rota = (url.pathname.match(/\/api\/([a-z-]+)\/?$/) || [])[1] || "";

  if (rota === "info" && req.method === "GET") return json({ ytSearch: true, ytChave: !!process.env.YT_API_KEY, musicas: true });

  if (rota === "yt-search" && req.method === "GET") {
    const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    if (!q) return json({ items: [] });
    // cada busca gasta 100 das 10 mil unidades diárias da chave; a mesma busca fica guardada 7 dias
    const chave = "busca/" + (await hash(q.toLowerCase().replace(/\s+/g, " ")));
    const cache = getStore({ name: "tributo-busca" });
    const salvo = await cache.get(chave, { type: "json" }).catch(() => null);
    if (salvo && Date.now() - salvo.t < 7 * 864e5) return json({ items: salvo.items, cache: true }, 200, { "cache-control": "public, max-age=600" });
    let items = null, fonte = "interna";
    try { items = await buscaInterna(q); } catch (e) { console.warn("Tributo: " + (e as Error).message); }
    if (!items) {
      fonte = "oficial";
      const r = await youtube("search", { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "20", q });
      if (r.status !== 200) return process.env.YT_API_KEY ? r : json({ error: "A busca do YouTube não respondeu agora. Tente de novo em instantes; colar o link continua funcionando." }, 502);
      items = (await r.json()).items;
    }
    await cache.setJSON(chave, { t: Date.now(), items }).catch(() => {});
    return json({ items, fonte }, 200, { "cache-control": "public, max-age=600" });
  }

  if (rota === "yt-trending" && req.method === "GET") {
    const pedida = url.searchParams.get("region") || "";
    const region = /^[A-Z]{2}$/.test(pedida) ? pedida : "BR";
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

export const config: Config = { path: "/tributo/api/*" };
