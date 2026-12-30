import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import type { Cena } from '../dados';

// Medidas em % da tela do monitor (cqw e cqh).
type Ponto = [number, number];
const lugar = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: `${x}cqw`, top: `${y}cqh`, width: `${w}cqw`, height: `${h}cqh` });
const SEMANA: Ponto[] = [[0, 0], [1, 1], [2, 0], [3, 1], [4, 0], [2, 1]];
const PRONTO = [1, 0.75, 0.5, 0.3]; // quanto cada pedido já andou na cozinha

// Cada cena diz o tamanho do cartão, para onde ele vai e o que fica desenhado atrás.
const CENAS: Record<Cena, { w: number; h: number; alvo: (i: number) => Ponto; guias?: (textos: string[], feitas: number) => ReactNode }> = {
  colunas: {
    w: 26, h: 20, alvo: (i) => [3.5 + (i % 3) * 31.8, 34 + Math.floor(i / 3) * 26],
    guias: (t) => t.map((c, i) => <span key={i} className="monitor-coluna" style={{ left: `${1.8 + i * 31.8}cqw`, width: '29.4cqw' }}>{c}</span>),
  },
  lista: {
    w: 60, h: 13, alvo: (i) => [4, 19 + i * 15.5],
    guias: (t, feitas) => t.map((c, i) => <span key={i} className={`monitor-prazo${i < feitas ? ' certo' : ''}`} style={lugar(66, 19 + i * 15.5, 30, 13)}>{c}</span>),
  },
  chamada: {
    w: 44, h: 20, alvo: (i) => [4 + (i % 2) * 48, 21 + Math.floor(i / 2) * 25],
    guias: () => Array.from({ length: 6 }, (_, i) => <span key={i} className="monitor-vaga" style={lugar(4 + (i % 2) * 48, 21 + Math.floor(i / 2) * 25, 44, 20)} />),
  },
  semana: {
    w: 16.6, h: 24, alvo: (i) => [2.6 + SEMANA[i][0] * 19.6, 34 + SEMANA[i][1] * 29],
    guias: (t) => t.map((c, i) => <span key={i} className="monitor-coluna" style={{ left: `${1.6 + i * 19.6}cqw`, width: '18.6cqw' }}>{c}</span>),
  },
  andamento: {
    w: 34, h: 15, alvo: (i) => [4, 20 + i * 19.5],
    guias: (_, feitas) => PRONTO.map((p, i) => <span key={i} className="monitor-barra" style={lugar(43, 24.5 + i * 19.5, 53, 6)}><i style={i < feitas ? { transform: `scaleX(${p})` } : undefined} /></span>),
  },
};
// Onde cada cartão começa, jogado na tela: de 0 a 1 dentro do espaço livre, e a inclinação.
const BAGUNCA = [[0.1, 0.15, -8], [0.8, 0.02, 7], [0.42, 0.42, 10], [0.95, 0.55, -10], [0.02, 0.72, 6], [0.5, 0.92, -5]];

// O monitor mostra uma bagunça de cada nicho indo sozinha para o lugar certo.
// "ligada" acompanha o PC; "anda" para tudo quando sai da vista.
export default function Tela({ cena, textos, ligada, anda }: { cena: Cena; textos: { antes: string; depois: string; guias: string[]; itens: string[] }; ligada: boolean; anda: boolean }) {
  const quieto = useReducedMotion();
  const [n, setN] = useState(0);
  const [rodada, setRodada] = useState(0);
  const total = textos.itens.length;
  const fora = total + 1; // depois de tudo no lugar, a tela apaga e a bagunça recomeça
  const feitas = quieto ? total : n;
  const { w, h, alvo, guias } = CENAS[cena];

  // Ao ligar de novo, a bagunça recomeça.
  useEffect(() => { if (!ligada) setN(0); }, [ligada]);
  useEffect(() => {
    if (!ligada || !anda || quieto) return undefined;
    const espera = n === 0 ? 1400 : n < total ? 420 : n === total ? 5000 : 450;
    const e = setTimeout(() => {
      setN(n === fora ? 0 : n + 1);
      if (n === fora) setRodada((r) => r + 1);
    }, espera);
    return () => clearTimeout(e);
  }, [ligada, anda, quieto, n, total, fora]);

  const arrumada = feitas >= total;
  return (
    <div className="monitor" aria-hidden="true">
      <div className="monitor-tela">
        <div key={rodada} className={`monitor-dentro${ligada ? '' : ' apagada'}${feitas === fora ? ' saindo' : ''}${arrumada ? ' arrumada' : ''}`}>
          <p className="monitor-aviso">{arrumada && <Check size={16} strokeWidth={3} />}{arrumada ? textos.depois : textos.antes}</p>
          {guias?.(textos.guias, feitas)}
          {textos.itens.map((texto, i) => {
            const certo = i < feitas;
            const [bx, by, giro] = BAGUNCA[i];
            const [x, y] = certo ? alvo(i) : [2 + bx * (96 - w), 18 + by * (78 - h)];
            return (
              <span key={i} className={certo ? 'recado certo' : 'recado'} style={{ width: `${w}cqw`, height: `${h}cqh`, transform: `translate(${x}cqw, ${y}cqh) rotate(${certo ? 0 : giro}deg)` }}>
                {cena === 'chamada' ? <span className="recado-nome">{texto}{certo && <Check size={14} strokeWidth={3} />}</span> : texto}
              </span>
            );
          })}
        </div>
      </div>
      <div className="monitor-pe" />
    </div>
  );
}
