// Sessão do painel admin: conferida sempre no servidor, em um cookie assinado que o JavaScript da página não lê.
// ADMIN_USUARIO e ADMIN_SENHA vêm do .env (na sua máquina) ou das variáveis do Netlify (no site).
import { createHash, createHmac, scryptSync, timingSafeEqual } from "node:crypto";

export const DURACAO = 2 * 60 * 60; // segundos
const COOKIE = "portfolio_admin";

const conta = () => {
  const usuario = process.env.ADMIN_USUARIO, senha = process.env.ADMIN_SENHA;
  return usuario && senha ? { usuario, senha } : null;
};
export const configurado = () => conta() !== null;

const resumo = (s: string) => createHash("sha256").update(s).digest();
const igual = (a: string, b: string) => timingSafeEqual(resumo(a), resumo(b));

// A chave nasce da conta: trocar a senha derruba as sessões abertas. O scrypt é lento de propósito.
let guardada: { de: string; chave: Buffer } | null = null;
function assina(texto: string) {
  const c = conta();
  if (!c) return null;
  const de = JSON.stringify([c.usuario, c.senha]);
  if (guardada?.de !== de) guardada = { de, chave: scryptSync(de, "portfolio-painel", 32) };
  return createHmac("sha256", guardada.chave).update(texto).digest("base64url");
}

export function confereSenha(usuario: string, senha: string) {
  const c = conta();
  if (!c) return false;
  const u = igual(usuario, c.usuario), s = igual(senha, c.senha);
  return u && s;
}

const cookie = (valor: string, segundos: number) => `${COOKIE}=${valor}; Path=/api; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Strict`;
export function cookieNovo(agora = Date.now()) {
  const vence = String(agora + DURACAO * 1000);
  return cookie(`${vence}.${assina(vence)}`, DURACAO);
}
export const cookieVazio = () => cookie("", 0);

export function logado(req: Request, agora = Date.now()) {
  const valor = (req.headers.get("cookie") ?? "").split("; ").find((c) => c.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) ?? "";
  const [vence = "", marca = ""] = valor.split(".");
  const certa = assina(vence);
  return certa !== null && /^\d+$/.test(vence) && igual(marca, certa) && Number(vence) > agora;
}
