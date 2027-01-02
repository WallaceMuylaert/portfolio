// Regras da sala, sem nada do Cloudflare, para testar com node --test (tests/porco-nuvem.test.mjs).
export const CODIGO = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;
export const ID = /^[\w-]{6,40}$/;
export const MAX_PESSOAS = 24;
export const MAX_BYTES = 16_000;

// Confere o pedido de entrada; devolve o papel e o id, ou o motivo da recusa.
export function entrada(url, origem, permitidas) {
  const u = new URL(url);
  const m = u.pathname.match(/^\/sala\/([A-Z0-9]{4})$/);
  if (!m || !CODIGO.test(m[1])) return { erro: 404 };
  if (!origemOk(origem, permitidas)) return { erro: 403 };
  const papel = u.searchParams.get('papel');
  const segredo = u.searchParams.get('segredo') || '';
  if (papel === 'dono' && ID.test(segredo)) return { codigo: m[1], papel, segredo };
  const id = u.searchParams.get('id') || '';
  if (papel === 'ver' && ID.test(id)) return { codigo: m[1], papel, id };
  return { erro: 400 };
}

export function origemOk(origem, permitidas) {
  if (!origem) return false;
  return String(permitidas || '').split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
    if (!p.includes('*')) return p === origem;
    const [ini, fim] = p.split('*');
    return origem.startsWith(ini) && origem.endsWith(fim) && /^[a-z0-9-]+$/.test(origem.slice(ini.length, origem.length - fim.length));
  });
}

// O que fazer com uma mensagem: a quem ela vai e com qual corpo.
export function roteia(papel, id, texto) {
  if (typeof texto !== 'string' || texto.length > MAX_BYTES) return null;
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  if (papel === 'dono') return { para: typeof d.para === 'string' ? d.para : '*', corpo: { m: d.m } };
  return { para: 'dono', corpo: { de: id, m: d } };
}


// Quem pode ser o dono da sala: o primeiro que abriu (pelo segredo) ou, depois de 12 horas
// sem ninguém marcando, quem chegar. Assim um código esquecido pode ser usado de novo.
export const DONO_EXPIRA = 12 * 3600 * 1000;
export function donoAceito(guardado, segredo, agora) {
  if (!guardado || agora - guardado.quando > DONO_EXPIRA) return true;
  return guardado.segredo === segredo;
}
