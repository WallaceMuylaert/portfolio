// Trilha · API do app de estudos (Netlify Functions + Netlify Blobs + Netlify Identity).
//   GET    /trilha/api/nome?n=           o nome de usuário está livre?
//   POST   /trilha/api/nome {nome}       reserva o nome de quem entrou (uma vez)
//   GET    /trilha/api/eu                nome, progresso e versão de quem entrou
//   PUT    /trilha/api/progresso         salva o progresso; 409 se outro aparelho salvou antes
//   DELETE /trilha/api/conta             apaga tudo da pessoa
//   GET    /trilha/api/lembrete/chave    chave pública VAPID, para o aparelho se inscrever
//   PUT    /trilha/api/lembrete          liga ou muda o lembrete deste aparelho (visitante também)
//   DELETE /trilha/api/lembrete          desliga o lembrete deste aparelho
//   POST   /trilha/api/lembrete/teste    manda um aviso de teste agora
// Quem é a pessoa vem sempre do Identity (cookie conferido no servidor), nunca do corpo do pedido.
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { admin, getUser } from "@netlify/identity";
import { DIA, HORA, apagar, enviar, fusoValido, guardar, idDe, inscricaoValida, vapid, type Aviso } from "../lib/lembrete.mts";

const NOME = /^[A-Za-z0-9](?:[A-Za-z0-9_.]{1,18})[A-Za-z0-9]$/;
const RESERVADOS = new Set(["admin", "administrador", "suporte", "moderador", "trilha", "pge", "pge.rj", "pgerj", "pge_rj", "visitante", "netlify"]);
const MAX_BYTES = 400_000;
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" } });
// O nome de usuário é livre para escolher, menos os que poderiam se passar pelo site.
export const nomeValido = (n: string) => NOME.test(n) && !RESERVADOS.has(n.toLowerCase());

// Em @netlify/blobs 10.7 o setJSON ignora onlyIfNew e onlyIfMatch; o set respeita. Sem etag, a gravação não aconteceu.
async function gravarSe(st: ReturnType<typeof getStore>, chave: string, dado: unknown, condicao: { onlyIfNew: true } | { onlyIfMatch: string }) {
  const r = await st.set(chave, JSON.stringify(dado), condicao);
  if (r.modified && !r.etag) throw new Error("Blobs não confirmou a gravação de " + chave.split("/")[0]);
  return r;
}

function mesmaOrigem(req: Request) {
  try { return new URL(req.headers.get("origin") ?? "").host === new URL(req.url).host; } catch { return false; }
}

export default async (req: Request, context?: Context) => {
  const url = new URL(req.url);
  const rota = url.pathname.replace(/^\/trilha\/api\/?/, "").replace(/\/$/, "");
  // as prévias do Netlify usam outra gaveta, para um teste não mexer nos dados de verdade
  const st = getStore({ name: context?.deploy?.context === "production" ? "trilha" : "trilha-teste", consistency: "strong" });

  if (rota === "nome" && req.method === "GET") {
    const n = url.searchParams.get("n") || "";
    if (!nomeValido(n)) return json({ livre: false });
    return json({ livre: !(await st.get("nome/" + n.toLowerCase())) });
  }

  if (rota === "lembrete/chave" && req.method === "GET") {
    const v = vapid();
    return v ? json({ chave: v.pub }) : json({ erro: "O lembrete ainda não foi ligado neste site." }, 503);
  }

  if (req.method !== "GET" && !mesmaOrigem(req)) return json({ erro: "Origem não permitida." }, 403);
  if (rota === "lembrete" || rota === "lembrete/teste") return lembrete(req, rota, st);
  const user = await getUser();
  if (!user?.id) return json({ erro: "Entre na sua conta para continuar." }, 401);
  const kP = "perfil/" + user.id, kE = "estado/" + user.id;

  if (rota === "eu" && req.method === "GET") {
    const [p, e] = await Promise.all([st.get(kP, { type: "json" }), st.getWithMetadata(kE, { type: "json" })]);
    return json({ nome: p?.nome || null, estado: e?.data ?? null, v: e?.etag ?? null });
  }

  if (rota === "conta" && req.method === "DELETE") {
    const p = await st.get(kP, { type: "json" });
    await Promise.all([st.delete(kE), st.delete(kP), p?.nome && st.delete("nome/" + p.nome.toLowerCase())]);
    await admin.deleteUser(user.id);
    return json({ ok: true });
  }

  const texto = await req.text();
  if (texto.length > MAX_BYTES) return json({ erro: "Progresso grande demais." }, 413);
  let corpo;
  try { corpo = JSON.parse(texto); } catch { corpo = null; }
  if (!corpo || typeof corpo !== "object") return json({ erro: "Pedido inválido." }, 400);

  if (rota === "nome" && req.method === "POST") {
    const nome = String(corpo.nome || ""), chave = "nome/" + nome.toLowerCase();
    if (!nomeValido(nome)) return json({ erro: "Este nome de usuário não pode ser usado." }, 409);
    const p = await st.get(kP, { type: "json" });
    if (p?.nome) return p.nome === nome ? json({ nome }) : json({ erro: "Sua conta já tem um nome de usuário." }, 409);
    const { modified } = await gravarSe(st, chave, { id: user.id }, { onlyIfNew: true });
    if (!modified && (await st.get(chave, { type: "json" }))?.id !== user.id) return json({ erro: "Este nome de usuário já tem dono. Tente outro." }, 409);
    await st.setJSON(kP, { nome });
    return json({ nome });
  }

  if (rota === "progresso" && req.method === "PUT") {
    const e = corpo.estado;
    if (!e || typeof e !== "object" || e.v !== 1 || typeof e.ans !== "object") return json({ erro: "Progresso inválido." }, 400);
    const r = await gravarSe(st, kE, e, typeof corpo.v === "string" && corpo.v ? { onlyIfMatch: corpo.v } : { onlyIfNew: true });
    if (!r.modified) {
      const a = await st.getWithMetadata(kE, { type: "json" });
      return json({ erro: "Outro aparelho salvou antes.", estado: a?.data ?? null, v: a?.etag ?? null }, 409);
    }
    return json({ v: r.etag });
  }

  return json({ erro: "Não encontrado." }, 404);
};

// O lembrete é do aparelho, não da conta: visitante também pode ligar. Com conta, o aviso usa o progresso salvo nela.
async function lembrete(req: Request, rota: string, st: ReturnType<typeof getStore>) {
  const texto = await req.text();
  if (texto.length > 4000) return json({ erro: "Pedido grande demais." }, 413);
  let c;
  try { c = JSON.parse(texto); } catch { c = null; }
  const endpoint = c?.sub?.endpoint ?? c?.endpoint;
  if (typeof endpoint !== "string" || !endpoint) return json({ erro: "Pedido inválido." }, 400);
  const id = await idDe(endpoint);

  if (req.method === "DELETE" && rota === "lembrete") { await apagar(st, id); return json({ ok: true }); }

  if (req.method === "POST" && rota === "lembrete/teste") {
    const p = (await st.get("insc/" + id, { type: "json" })) as { k?: string } | null;
    const a = p?.k ? ((await st.get(p.k, { type: "json" })) as Aviso | null) : null;
    if (!a) return json({ erro: "Ligue o lembrete antes de testar." }, 404);
    const h = `${String(Math.floor(a.min / 60)).padStart(2, "0")}:${String(a.min % 60).padStart(2, "0")}`;
    const r = await enviar(a.sub, { titulo: "Lembrete ligado", texto: `É assim que o aviso chega. O próximo vem às ${h}.`, url: "/trilha/#hoje" }).catch(() => "falhou" as const);
    if (r === "sumiu") { await apagar(st, id); return json({ erro: "Este aparelho não aceita mais avisos. Ligue o lembrete de novo." }, 410); }
    return r === "ok" ? json({ ok: true }) : json({ erro: "O aviso não saiu agora. Tente de novo em instantes." }, 502);
  }

  if (req.method === "PUT" && rota === "lembrete") {
    if (!vapid()) return json({ erro: "O lembrete ainda não foi ligado neste site." }, 503);
    const dias = Array.isArray(c.dias) ? [...new Set(c.dias.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))] as number[] : [];
    if (!inscricaoValida(c.sub) || !HORA.test(c.hora ?? "") || !dias.length || !fusoValido(c.fuso)) return json({ erro: "Confira o horário e os dias." }, 400);
    const [hh, mm] = c.hora.split(":").map(Number);
    const user = await getUser().catch(() => null);
    const a: Aviso = { sub: { endpoint: c.sub.endpoint, keys: { p256dh: c.sub.keys.p256dh, auth: c.sub.keys.auth } }, min: hh * 60 + mm, dias, fuso: c.fuso, so: c.so !== false };
    if (user?.id) a.uid = user.id;
    if (DIA.test(c.ult ?? "")) a.ult = c.ult;
    if (Number.isInteger(c.seq) && c.seq >= 0 && c.seq < 100000) a.seq = c.seq;
    await guardar(st, id, a);
    return json({ ok: true });
  }
  return json({ erro: "Não encontrado." }, 404);
}

export const config: Config = { path: "/trilha/api/*", rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] } };
