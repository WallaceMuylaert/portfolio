// Trilha · API do app de estudos (Netlify Functions + Netlify Blobs + Netlify Identity).
//   GET    /trilha/api/nome?n=           o nome de usuário está livre?
//   POST   /trilha/api/nome {nome}       reserva o nome de quem entrou (uma vez)
//   GET    /trilha/api/eu                nome, progresso e versão de quem entrou
//   PUT    /trilha/api/progresso         salva o progresso; 409 se outro aparelho salvou antes
//   DELETE /trilha/api/conta             apaga tudo da pessoa
// Quem é a pessoa vem sempre do Identity (cookie conferido no servidor), nunca do corpo do pedido.
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { admin, getUser } from "@netlify/identity";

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

  if (req.method !== "GET" && !mesmaOrigem(req)) return json({ erro: "Origem não permitida." }, 403);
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

export const config: Config = { path: "/trilha/api/*", rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip", "domain"] } };
