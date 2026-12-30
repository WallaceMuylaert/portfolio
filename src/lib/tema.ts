import { useSyncExternalStore } from 'react';

// O tema escolhido fica guardado no navegador. Quem aplica antes de a página aparecer é o index.html.
const ouvintes = new Set<() => void>();
const claro = () => document.documentElement.dataset.tema === 'claro';

export function mudaTema() {
  const novo = claro() ? 'escuro' : 'claro';
  document.documentElement.dataset.tema = novo;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', novo === 'claro' ? '#f5f7fa' : '#0a0d12');
  try { localStorage.setItem('tema', novo); } catch { /* navegação privada: vale só nesta visita */ }
  ouvintes.forEach((f) => f());
}

export const useClaro = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, claro);
