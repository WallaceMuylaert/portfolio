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

export default async (req: Request, context?: Context) => {
  const rota = new URL(req.url).pathname.replace(/^\/porco\/api\/?/, "").replace(/\/$/, "");
  if (rota === "chave" && req.method === "GET") {
    const v = vapid();
    return v ? json({ chave: v.pub }) : json({ erro: "O aviso por notificação ainda não foi ligado neste site." }, 503);
  }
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

  const r = await enviar(d.sub, { titulo: "Sua vez no Pig Head!", texto: `Sala ${d.sala}: é a sua vez de jogar os porquinhos.`, url: `/porco?sala=${d.sala}` }, { TTL: 90, urgency: "high", topic: "porco-vez" });
  if (r === "sumiu") { await st.delete(chave); return json({ erro: "Esta inscrição não existe mais." }, 410); }
  return json({ ok: true });
};

export const config: Config = { path: "/porco/api/*" };
