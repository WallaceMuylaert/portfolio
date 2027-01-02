import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gravar, ler } from './comum';

// Tour de primeira vez, sem biblioteca: um recorte com sombra destaca uma parte da tela por vez
// e um cartão explica. Usa <dialog> nativo: o foco fica no cartão, Esc fecha, as setas navegam,
// e o resto da página fica inerte enquanto o tour está aberto. Mesmo jeito do tour da Trilha.
export interface Passo { alvo?: string; titulo: string; texto: string }

export type QualTour = 'preparo' | 'jogo';
const chave = (q: QualTour) => `porco:tour:${q}`;
export const jaViu = (q: QualTour) => ler(chave(q)) === '1';
const marca = (q: QualTour) => gravar(chave(q), '1');

export const PASSOS: Record<QualTour, Passo[]> = {
  preparo: [
    { titulo: 'Bem-vindo ao Pig Head', texto: 'Um placar para o jogo dos porquinhos, feito para ficar no celular em cima da mesa. Em quatro toques você vê o principal.' },
    { alvo: 'nome', titulo: 'Quem joga', texto: 'Escreva o nome de cada pessoa e toque em Adicionar. São pelo menos dois jogadores.' },
    { alvo: 'comecar', titulo: 'Começar', texto: 'Com todo mundo na lista, é só começar. A partida fica guardada no aparelho, mesmo se você fechar a página.' },
    { alvo: 'ao-vivo', titulo: 'Placar ao vivo', texto: 'Abra uma sala e mande o link ou o QR. Cada um entra com o próprio nome, vê o placar no celular e recebe um aviso quando for a vez dele.' },
    { alvo: 'regras', titulo: 'Regras e ajuda', texto: 'A tabela de pontos fica aqui, e dá para rever este tour quando quiser.' },
  ],
  jogo: [
    { alvo: 'resumo', titulo: 'Placar de todos', texto: 'Aqui em cima fica o total de cada um, com a vez marcada em rosa. Toque num nome para ver o placar completo, lá embaixo.' },
    { alvo: 'vez', titulo: 'De quem é a vez', texto: 'O número grande é o que a pessoa juntou nesta rodada. A barra mostra quanto ela fica se parar agora. Quem chega a 100 vence, mesmo no meio da rodada.' },
    { alvo: 'marcar', titulo: 'Marcar a jogada', texto: 'Toque no desenho de como os porquinhos caíram e os pontos entram na hora. Se pararem de um jeito que não está no manual, use Outra posição. As regras ficam no livro, lá em cima.' },
    { alvo: 'parar', titulo: 'Parar', texto: 'Guarda os pontos da rodada no total e passa a vez para o próximo.' },
    { alvo: 'desfazer', titulo: 'Errou? Desfaz', texto: 'Volta a última jogada, qualquer uma, até a que deu a vitória.' },
    { alvo: 'mais', titulo: 'Mais opções', texto: 'Aqui ficam zerar um jogador, tirar alguém por WO, zerar todos e começar um jogo novo.' },
  ],
};

const MARGEM = 8;
const visivel = (alvo?: string) => {
  if (!alvo) return null;
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${alvo}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
};

export default function Tour({ qual, aoFechar }: { qual: QualTour; aoFechar: () => void }) {
  // Passos cujo alvo não está na tela agora (ex.: o botão Começar já sumiu) ficam de fora.
  const [passos] = useState(() => PASSOS[qual].filter((p) => !p.alvo || visivel(p.alvo)));
  const [i, setI] = useState(0);
  const [caixa, setCaixa] = useState<DOMRect | null>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const cartao = useRef<HTMLDivElement>(null);
  const passo = passos[i];

  const fecha = useCallback(() => { marca(qual); aoFechar(); }, [qual, aoFechar]);

  useEffect(() => { const d = janela.current; if (d && !d.open) d.showModal(); }, []);

  // Leva o alvo para o meio da tela e mede de novo quando a tela rola ou muda de tamanho.
  useLayoutEffect(() => {
    const el = visivel(passo?.alvo);
    if (!el) { setCaixa(null); return undefined; }
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    let quadro = 0;
    const mede = () => { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(() => setCaixa(el.getBoundingClientRect())); };
    mede();
    const t = setTimeout(mede, 450);
    addEventListener('resize', mede);
    addEventListener('scroll', mede, true);
    return () => { clearTimeout(t); cancelAnimationFrame(quadro); removeEventListener('resize', mede); removeEventListener('scroll', mede, true); };
  }, [passo]);

  useEffect(() => { cartao.current?.focus(); }, [i]);

  if (!passo) return null;
  const ultimo = i === passos.length - 1;
  const anda = (d: number) => setI((n) => Math.min(passos.length - 1, Math.max(0, n + d)));

  // O cartão fica embaixo do destaque se couber; senão, em cima.
  const alto = typeof window === 'undefined' ? 800 : window.innerHeight;
  const baixo = caixa ? alto - caixa.bottom : 0;
  const cima = caixa ? caixa.top : 0;
  const embaixo = baixo >= cima;
  const folga = Math.max(160, (embaixo ? baixo : cima) - MARGEM - 18);
  const estiloCartao = caixa
    ? embaixo ? { top: caixa.bottom + MARGEM + 6, maxHeight: folga } : { bottom: alto - caixa.top + MARGEM + 6, maxHeight: folga }
    : { top: '50%', transform: 'translateY(-50%)' };

  return (
    <dialog
      ref={janela}
      className={`porco-tour${caixa ? '' : ' centro'}`}
      aria-labelledby="tour-titulo"
      aria-describedby="tour-texto"
      onCancel={(e) => { e.preventDefault(); fecha(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') anda(1); if (e.key === 'ArrowLeft') anda(-1); }}
    >
      {caixa && (
        <div
          className="porco-tour-buraco"
          style={{ left: caixa.left - MARGEM, top: caixa.top - MARGEM, width: caixa.width + MARGEM * 2, height: caixa.height + MARGEM * 2 }}
          onClick={() => (ultimo ? fecha() : anda(1))}
          aria-hidden
        />
      )}
      <div ref={cartao} key={i} className="porco-tour-cartao" style={estiloCartao} tabIndex={-1}>
        <p className="porco-rotulo">{i + 1} de {passos.length}</p>
        <h2 id="tour-titulo">{passo.titulo}</h2>
        <p id="tour-texto">{passo.texto}</p>
        <div className="porco-tour-pontos" aria-hidden>{passos.map((_, n) => <i key={n} className={n === i ? 'on' : undefined} />)}</div>
        <div className="porco-tour-botoes">
          <button type="button" className="porco-tour-pular" onClick={fecha}>{ultimo ? 'Fechar' : 'Pular'}</button>
          {i > 0 && <button type="button" className="porco-btn porco-fraco" onClick={() => anda(-1)}>Voltar</button>}
          <button type="button" className="porco-btn porco-principal" onClick={() => (ultimo ? fecha() : anda(1))}>{ultimo ? (qual === 'preparo' ? 'Vamos jogar' : 'Entendi') : 'Próximo'}</button>
        </div>
      </div>
    </dialog>
  );
}
