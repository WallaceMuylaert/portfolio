// Pig Head · aviso de vez por notificação (Web Push), com as mesmas chaves VAPID da Trilha.
//   GET  /porco/api/chave            chave pública, para o celular de quem assiste se inscrever
//   POST /porco/api/vez {sub, sala}  o celular de quem marca avisa que chegou a vez do dono desta inscrição
// O texto do aviso é sempre o mesmo, montado aqui: quem chama não escolhe o que aparece no celular dos outros.
// Cada inscrição recebe no máximo um aviso a cada 8 segundos e 150 por dia.
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { enviar, idDe, inscricaoValida, vapid } from "../lib/lembrete.mts";

const SALA = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
const INTERVALO = 8_000;
const POR_DIA = 150;
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
function mesmaOrigem(req: Request) {
  try { return new URL(req.headers.get("origin") ?? "").host === new URL(req.url).host; } catch { return false; }
}

// A conta de limite fica à parte, para testar sem servidor.
export function podeAvisar(antes: { t: number; dia: string; n: number } | null, agora: number) {
  const dia = new Date(agora).toISOString().slice(0, 10);
  if (antes && agora - antes.t < INTERVALO) return null;
  const n = antes?.dia === dia ? antes.n + 1 : 1;
  return n > POR_DIA ? null : { t: agora, dia, n };
}

// Manifesto do app para quem está numa sala: o ícone na tela de início abre direto nela, como o mesmo aparelho.
const APARELHO = /^[\w-]{6,40}$/;
export function manifesto(q: URLSearchParams) {
  const sala = q.get("sala") ?? "", aparelho = q.get("aparelho") ?? "";
  if (!SALA.test(sala) || !APARELHO.test(aparelho)) return json({ erro: "Pedido inválido." }, 400);
  const inicio = `/porco?sala=${sala}&aparelho=${encodeURIComponent(aparelho)}`;
  return new Response(JSON.stringify({
    id: `/porco?sala=${sala}`,
    name: `Pig Head · sala ${sala}`,
    short_name: "Pig Head",
    lang: "pt-BR",
    start_url: inicio,
    scope: "/porco",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0d12",
    theme_color: "#0a0d12",
    icons: [
      { src: "/porco-icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/porco-icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/porco-icone-mascara-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }), { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

export default async (req: Request, context?: Context) => {
  const rota = new URL(req.url).pathname.replace(/^\/porco\/api\/?/, "").replace(/\/$/, "");
  if (rota === "chave" && req.method === "GET") {
    const v = vapid();
    return v ? json({ chave: v.pub }) : json({ erro: "O aviso por notificação ainda não foi ligado neste site." }, 503);
  }
  if (rota === "manifesto" && req.method === "GET") return manifesto(new URL(req.url).searchParams);
  if (rota !== "vez" || req.method !== "POST") return json({ erro: "Não encontrado." }, 404);
  if (!mesmaOrigem(req)) return json({ erro: "Origem não permitida." }, 403);
  if (!vapid()) return json({ erro: "O aviso por notificação ainda não foi ligado neste site." }, 503);
  const d = await req.json().catch(() => null) as { sub?: unknown; sala?: unknown } | null;
  if (!d || !inscricaoValida(d.sub) || typeof d.sala !== "string" || !SALA.test(d.sala)) return json({ erro: "Pedido inválido." }, 400);

  const st = getStore({ name: context?.deploy?.context === "production" ? "porco-avisos" : "porco-avisos-teste", consistency: "strong" });
  const chave = "vez/" + (await idDe(d.sub.endpoint));
  const novo = podeAvisar((await st.get(chave, { type: "json" })) as { t: number; dia: string; n: number } | null, Date.now());
  if (!novo) return json({ erro: "Calma: este celular acabou de ser avisado." }, 429);
  await st.setJSON(chave, novo);

  try {
    const r = await enviar(d.sub, { titulo: "Sua vez no Pig Head!", texto: `Sala ${d.sala}: é a sua vez de jogar os porquinhos.`, url: `/porco?sala=${d.sala}` }, { TTL: 90, urgency: "high", topic: "porco-vez" });
    if (r === "sumiu") { await st.delete(chave); return json({ erro: "Esta inscrição não existe mais." }, 410); }
    return json({ ok: true });
  } catch (e) {
    // 400 ou 403 do serviço de push: a inscrição foi feita com outra chave ou está estragada. Quem assiste precisa ligar de novo.
    const s = (e as { statusCode?: number }).statusCode;
    if (s === 400 || s === 403) { await st.delete(chave); return json({ erro: "Esta inscrição precisa ser feita de novo." }, 410); }
    return json({ erro: "O serviço de notificação não respondeu." }, 502);
  }
};

export const config: Config = { path: "/porco/api/*" };
