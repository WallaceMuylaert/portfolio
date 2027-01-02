// O Pig Head no celular: funcionar sem internet, virar app na tela de início e receber o aviso
// da vez com a tela apagada (Web Push, com as mesmas chaves da Trilha). Tudo só no /porco:
// o service worker tem escopo /porco e não toca no resto do portfólio.
import type { Inscricao } from './sala';

const SW = '/porco-sw.js';
const MANIFESTO = '/porco.webmanifest';

export const temSw = () => 'serviceWorker' in navigator;
export const temPush = () => temSw() && 'PushManager' in window && 'Notification' in window;
export const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// Espera o service worker ficar ativo. Não usa navigator.serviceWorker.ready: quem chega ao /porco vindo
// de outra página do portfólio (sem recarregar) está numa página que nasceu fora do escopo, e o ready
// nunca responderia.
function ativo(reg: ServiceWorkerRegistration, limite = 10000): Promise<ServiceWorker | null> {
  if (reg.active) return Promise.resolve(reg.active);
  const w = reg.installing ?? reg.waiting;
  if (!w) return Promise.resolve(null);
  return new Promise((ok) => {
    const t = setTimeout(() => ok(reg.active), limite);
    w.addEventListener('statechange', () => { if (w.state === 'activated') { clearTimeout(t); ok(w); } });
  });
}

// Liga o service worker e manda para ele a lista do que esta página carregou, para abrir offline depois.
export async function preparaOffline() {
  if (!temSw()) return null;
  try {
    const reg = await navigator.serviceWorker.register(SW, { scope: '/porco' });
    const sw = await ativo(reg);
    const urls = new Set<string>();
    for (const r of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) urls.add(r.name);
    document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[rel=stylesheet][href], link[rel=modulepreload][href]')
      .forEach((x) => urls.add('src' in x && x.src ? x.src : (x as HTMLLinkElement).href));
    sw?.postMessage({ guardar: [...urls] });
    return reg;
  } catch {
    return null;
  }
}

// O manifesto do Pig Head vale só enquanto a página /porco está aberta: "Adicionar à tela de início" vira o app do placar.
// Para quem está numa sala, o app instalado abre direto nela e como o mesmo aparelho: no iPhone, o app da tela de
// início tem memória separada do Safari, e é só nele que o aviso por notificação funciona.
export function usaManifesto(sala?: string, aparelho?: string) {
  const antigo = document.querySelector<HTMLLinkElement>('link[rel=manifest]');
  const meu = document.createElement('link');
  meu.rel = 'manifest';
  meu.href = sala && aparelho ? `/porco/api/manifesto?sala=${encodeURIComponent(sala)}&aparelho=${encodeURIComponent(aparelho)}` : MANIFESTO;
  if (antigo) antigo.replaceWith(meu); else document.head.append(meu);
  return () => { if (antigo) meu.replaceWith(antigo); else meu.remove(); };
}

const b64 = (s: string) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(r, (c) => c.charCodeAt(0));
};

export class AvisoErro extends Error {}
const iguais = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

// Pede a permissão (sempre depois de um toque) e inscreve este aparelho. Devolve a inscrição para mandar a quem marca.
export async function inscreve(): Promise<Inscricao> {
  if (!temPush()) throw new AvisoErro(ios() && !instalado() ? 'No iPhone, o aviso só chega com o Pig Head na tela de início. Toque em Compartilhar e depois em Adicionar à Tela de Início.' : 'Este navegador não mostra notificações.');
  const p = await Notification.requestPermission();
  if (p !== 'granted') throw new AvisoErro(p === 'denied' ? 'As notificações estão bloqueadas para este site. Libere nos ajustes do navegador.' : 'Para o aviso chegar, toque em Permitir quando o celular perguntar.');
  const reg = await preparaOffline();
  if (!reg || !(await ativo(reg))) throw new AvisoErro('Não deu para preparar o aviso neste navegador. Recarregue a página e tente de novo.');
  const r = await fetch('/porco/api/chave').catch(() => null);
  const d = (await r?.json().catch(() => null)) as { chave?: string; erro?: string } | null;
  if (!r?.ok || !d?.chave) throw new AvisoErro(d?.erro ?? 'Sem internet agora. Tente de novo daqui a pouco.');
  const chave = b64(d.chave);
  let sub = await reg.pushManager.getSubscription();
  // Uma inscrição feita com uma chave antiga não recebe mais nada: troca por uma nova.
  const antiga = sub?.options.applicationServerKey;
  if (sub && (!antiga || !iguais(new Uint8Array(antiga), chave))) { await sub.unsubscribe().catch(() => null); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave });
  return sub.toJSON() as Inscricao;
}

// A inscrição que já existe neste aparelho, sem pedir nada à pessoa.
export async function inscricaoAtual(): Promise<Inscricao | null> {
  if (!temPush() || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.getRegistration('/porco').catch(() => undefined);
  const sub = await reg?.pushManager.getSubscription().catch(() => null);
  return sub ? (sub.toJSON() as Inscricao) : null;
}

// Quem marca pede ao servidor o aviso para o celular de quem tem a vez.
// Devolve false quando a inscrição não serve mais, para quem marca parar de tentar com ela.
export async function avisaVez(sub: Inscricao, sala: string) {
  const r = await fetch('/porco/api/vez', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sub, sala }) }).catch(() => null);
  return r?.status !== 410;
}
