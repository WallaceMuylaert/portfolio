import { useSyncExternalStore } from 'react';
import { separa } from '../idiomas';

// Tela de abertura: o número só sobe quando uma parte do site fica pronta de verdade.
// O desenho dela está no index.html, para aparecer antes de qualquer código.
const LIMITE = 12000; // em internet muito ruim, abre assim mesmo e o resto entra depois
// A abertura só sai com tudo de cima pronto: código, fontes, texto, a foto do PC e o 3D já desenhado.
// O 3D tem teto: em aparelho fraco, depois de PC_MAX a página abre com a foto, e o 3D entra depois com um fade, no mesmo lugar.
const PC_MAX = 4000;
const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const temPC = separa(window.location.pathname).caminho === '/' && !quieto;
const PESOS: Record<string, number> = { codigo: 30, fontes: 25, pagina: 10, imagens: 15, ...(temPC && { pc: 30 }) };
const TOTAL = Object.values(PESOS).reduce((a, b) => a + b, 0);
const FONTES = ['600 1em Saira', '700 1em Saira', '400 1em Barlow', '500 1em Barlow', '600 1em Barlow', '700 1em Barlow', "400 1em 'JetBrains Mono'"];

const feitas = new Set<string>();
const ouvintes = new Set<() => void>();
let aberto = false;
let mostrado = 0;

const alvo = () => ([...feitas].reduce((s, n) => s + PESOS[n], 0) / TOTAL) * 100;

function abre() {
  if (aberto) return;
  aberto = true;
  const tela = document.getElementById('carga');
  tela?.classList.add('pronta');
  setTimeout(() => tela?.remove(), 500);
  ouvintes.forEach((f) => f());
}

export function pronta(nome: string) {
  if (nome in PESOS) feitas.add(nome);
}

export function comeca() {
  (window as Window & { cargaComecou?: boolean }).cargaComecou = true;
  const tela = document.getElementById('carga')!;
  const anel = tela.querySelector<SVGCircleElement>('.anel')!;
  const numero = tela.querySelector('b')!;
  const inicio = performance.now();
  pronta('codigo');
  if (temPC) setTimeout(() => pronta('pc'), PC_MAX);
  Promise.allSettled([...FONTES.map((f) => document.fonts.load(f)), document.fonts.load("700 1em 'Noto Sans Thai'", 'ใ')]).then(() => pronta('fontes'));
  const passo = () => {
    if (aberto) return;
    const meta = alvo();
    mostrado = meta - mostrado < 0.6 ? meta : mostrado + (meta - mostrado) * 0.2;
    anel.style.strokeDashoffset = String(100 - mostrado);
    numero.textContent = `${Math.round(mostrado)}%`;
    if (mostrado >= 100 || performance.now() - inicio > LIMITE) abre();
    else requestAnimationFrame(passo);
  };
  passo();
}

// Chamado quando a página já está montada: espera as imagens que aparecem de cara.
export function paginaMontou() {
  pronta('pagina');
  const imagens = [...document.images].filter((i) => i.loading !== 'lazy');
  Promise.allSettled(imagens.map((i) => i.decode())).then(() => pronta('imagens'));
}

export const useAberto = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => aberto);
