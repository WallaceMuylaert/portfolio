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

// Liga o service worker e manda para ele a lista do que esta página carregou, para abrir offline depois.
export async function preparaOffline() {
  if (!temSw()) return null;
  try {
    const reg = await navigator.serviceWorker.register(SW, { scope: '/porco' });
    const pronto = await navigator.serviceWorker.ready;
    const urls = new Set<string>();
    for (const r of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) urls.add(r.name);
    document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[rel=stylesheet][href], link[rel=modulepreload][href]')
      .forEach((x) => urls.add('src' in x && x.src ? x.src : (x as HTMLLinkElement).href));
    (pronto.active ?? reg.active)?.postMessage({ guardar: [...urls] });
    return reg;
  } catch {
    return null;
  }
}

// O manifesto do Pig Head vale só enquanto a página /porco está aberta: "Adicionar à tela de início" vira o app do placar.
export function usaManifesto() {
  const antigo = document.querySelector<HTMLLinkElement>('link[rel=manifest]');
  const meu = document.createElement('link');
  meu.rel = 'manifest';
  meu.href = MANIFESTO;
  if (antigo) antigo.replaceWith(meu); else document.head.append(meu);
  return () => { if (antigo) meu.replaceWith(antigo); else meu.remove(); };
}

const b64 = (s: string) => {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(r, (c) => c.charCodeAt(0));
};

export class AvisoErro extends Error {}

// Pede a permissão (sempre depois de um toque) e inscreve este aparelho. Devolve a inscrição para mandar a quem marca.
export async function inscreve(): Promise<Inscricao> {
  if (!temPush()) throw new AvisoErro(ios() && !instalado() ? 'No iPhone, o aviso só chega com o Pig Head na tela de início. Toque em Compartilhar e depois em Adicionar à Tela de Início.' : 'Este navegador não mostra notificações.');
  const p = await Notification.requestPermission();
  if (p !== 'granted') throw new AvisoErro(p === 'denied' ? 'As notificações estão bloqueadas para este site. Libere nos ajustes do navegador.' : 'Para o aviso chegar, toque em Permitir quando o celular perguntar.');
  const reg = (await preparaOffline()) ?? (await navigator.serviceWorker.ready);
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch('/porco/api/chave').catch(() => null);
    const d = (await r?.json().catch(() => null)) as { chave?: string; erro?: string } | null;
    if (!r?.ok || !d?.chave) throw new AvisoErro(d?.erro ?? 'Sem internet agora. Tente de novo daqui a pouco.');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(d.chave) });
  }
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
export function avisaVez(sub: Inscricao, sala: string) {
  return fetch('/porco/api/vez', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sub, sala }) }).catch(() => null);
}
