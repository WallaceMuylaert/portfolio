// Entrada do painel admin.
//   GET    /api/admin                     quem está logado?
//   POST   /api/admin { usuario, senha }  entra
//   DELETE /api/admin                     sai
import type { Config } from "@netlify/functions";
import { configurado, confereSenha, cookieNovo, cookieVazio, logado } from "../lib/sessao.mts";

const json = (corpo: unknown, status = 200, cookie?: string) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(cookie && { "set-cookie": cookie }) } });

export default async (req: Request) => {
  if (req.method === "DELETE") return json({ ok: true }, 200, cookieVazio());
  if (!configurado()) return json({ erro: "O painel ainda não tem senha. Defina ADMIN_USUARIO e ADMIN_SENHA no Netlify." }, 503);
  if (req.method === "GET") return logado(req) ? json({ usuario: process.env.ADMIN_USUARIO }) : json({ erro: "Entre para continuar." }, 401);
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);

  const corpo = await req.json().catch(() => null);
  if (typeof corpo?.usuario !== "string" || typeof corpo?.senha !== "string") return json({ erro: "Pedido inválido." }, 400);
  if (!confereSenha(corpo.usuario, corpo.senha)) return json({ erro: "Usuário ou senha incorretos." }, 401);
  return json({ usuario: corpo.usuario }, 200, cookieNovo());
};

// Limite por endereço, contra quem tenta adivinhar a senha.
export const config: Config = { path: "/api/admin", rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] } };
