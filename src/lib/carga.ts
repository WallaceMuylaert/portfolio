import { useSyncExternalStore } from 'react';
import { separa } from '../idiomas';
import { expande, mostraBoasVindas, TEMPO } from './boasVindas';

// Tela de abertura: o número só sobe quando uma parte do site fica pronta de verdade.
// O desenho dela está no index.html, para aparecer antes de qualquer código.
const LIMITE = 12000; // em internet muito ruim, abre assim mesmo e o resto entra depois
// A abertura só sai com tudo de cima pronto: código, fontes, texto, a foto do PC e o 3D já desenhado.
// O 3D tem teto: em aparelho fraco, depois de PC_MAX a página abre com a foto, e o 3D entra depois com um fade, no mesmo lugar.
const PC_MAX = 4000;
// Quem levou mais que isto para carregar já esperou o bastante: abre sem as boas-vindas.
const PACIENCIA = 5000;
const VISTO = 'boas-vindas'; // marca na sessionStorage: nesta aba, as boas-vindas já passaram
const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const caminho = separa(window.location.pathname).caminho;
const temPC = caminho === '/' && !quieto;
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
  setTimeout(() => tela?.remove(), TEMPO.saida + 50);
  ouvintes.forEach((f) => f());
}

export function pronta(nome: string) {
  if (nome in PESOS) feitas.add(nome);
}

const jaViu = () => {
  try { return sessionStorage.getItem(VISTO) === '1'; } catch { return false; }
};
const marcaVisto = () => {
  try { sessionStorage.setItem(VISTO, '1'); } catch { /* sem armazenamento: mostra de novo na próxima, sem problema */ }
};

// As iniciais <WB /> viram o nome, aparece o "bem-vindo" e a tela abre. Um toque ou uma tecla pula para o fim.
function boasVindas(tela: HTMLElement) {
  marcaVisto();
  const nome = tela.querySelector<HTMLElement>('.c-nome')!;
  const ola = tela.querySelector<HTMLElement>('.c-ola')!;
  ola.textContent = tela.querySelector<HTMLElement>('[data-ola]')?.dataset.ola ?? '';
  const quadros = expande();
  const relogios: number[] = [];
  const depois = (ms: number, f: () => void) => relogios.push(window.setTimeout(f, ms));
  const fim = (e?: Event) => {
    // Atalhos (Ctrl+C, Alt+Tab) e teclas sozinhas como Shift não pulam; a tecla que pula não rola a página por baixo.
    if (e instanceof KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
      e.preventDefault();
    }
    relogios.forEach(clearTimeout);
    // Pulou no meio: mostra o nome inteiro enquanto a tela some, em vez de um pedaço dele.
    nome.textContent = quadros[quadros.length - 1];
    tela.classList.remove('c-tecla');
    tela.classList.add('c-fechou', 'c-recado');
    removeEventListener('pointerdown', fim, true);
    removeEventListener('keydown', fim, true);
    abre();
  };
  addEventListener('pointerdown', fim, true);
  addEventListener('keydown', fim, true);

  tela.classList.add('c-vez', 'c-tecla');
  let t = 0;
  quadros.slice(1).forEach((q) => depois((t += TEMPO.letra), () => { nome.textContent = q; }));
  depois((t += TEMPO.fecha), () => tela.classList.replace('c-tecla', 'c-fechou'));
  depois((t += TEMPO.recado), () => tela.classList.add('c-recado'));
  depois(t + TEMPO.fica, () => fim());
}

export function comeca() {
  (window as Window & { cargaComecou?: boolean }).cargaComecou = true;
  const tela = document.getElementById('carga')!;
  const barra = tela.querySelector<HTMLElement>('.c-barra i')!;
  const numero = tela.querySelector('b')!;
  const inicio = performance.now();
  // Quem toca na tela ainda carregando está com pressa: quando terminar, abre direto.
  let pressa = false;
  const comPressa = () => { pressa = true; };
  addEventListener('pointerdown', comPressa, { once: true, capture: true });
  pronta('codigo');
  if (temPC) setTimeout(() => pronta('pc'), PC_MAX);
  Promise.allSettled([...FONTES.map((f) => document.fonts.load(f)), document.fonts.load("700 1em 'Noto Sans Thai'", 'ใ')]).then(() => pronta('fontes'));
  const passo = () => {
    if (aberto) return;
    const meta = alvo();
    mostrado = meta - mostrado < 0.6 ? meta : mostrado + (meta - mostrado) * 0.2;
    barra.style.transform = `scaleX(${mostrado / 100})`;
    numero.textContent = `${Math.round(mostrado)}%`;
    const passou = performance.now() - inicio;
    if (mostrado >= 100 || passou > LIMITE) {
      removeEventListener('pointerdown', comPressa, true);
      if (mostraBoasVindas({ caminho, jaViu: jaViu() || pressa, quieto, demorou: passou > PACIENCIA })) boasVindas(tela);
      else abre();
    } else requestAnimationFrame(passo);
  };
  passo();
}

// Chamado quando a página já está montada: espera as imagens que aparecem de cara.
export function paginaMontou() {
  pronta('pagina');
  const imagens = [...document.images].filter((i) => i.loading !== 'lazy');
  Promise.allSettled(imagens.map((i) => i.decode())).then(() => pronta('imagens'));
}

// Para quem precisa esperar a abertura sair antes de começar um trabalho pesado (o 3D sem placa de vídeo).
export const quandoAberto = () => new Promise<void>((ok) => {
  if (aberto) return ok();
  const f = () => { ouvintes.delete(f); ok(); };
  ouvintes.add(f);
});

export const useAberto = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => aberto);
