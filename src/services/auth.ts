// Entrada do painel admin. Quem confere a senha é o servidor (netlify/functions/admin.mts);
// a sessão fica em um cookie que o JavaScript da página não consegue ler.
type Resposta = { success: true } | { success: false; error: string };

export async function login(usuario: string, senha: string): Promise<Resposta> {
  const r = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario, senha }) });
  if (r.ok) return { success: true };
  const corpo = await r.json().catch(() => null);
  return { success: false, error: corpo?.erro ?? (r.status === 429 ? 'Muitas tentativas. Espere um minuto.' : 'O servidor não respondeu. Tente de novo.') };
}

/** Nome de quem está logado, ou null. */
export async function quemEntrou(): Promise<string | null> {
  try {
    const r = await fetch('/api/admin');
    return r.ok ? (await r.json()).usuario ?? null : null;
  } catch {
    return null;
  }
}

export async function logout() {
  await fetch('/api/admin', { method: 'DELETE' });
}
