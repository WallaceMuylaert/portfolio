import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useIdioma } from '../idiomas';

// Onde cada mensagem começa, jogada na tela: posição (em % da tela) e inclinação.
const BAGUNCA = [[8, 27, -9], [57, 21, 7], [31, 45, 11], [66, 53, -12], [5, 64, 6], [40, 73, -5]];
const TOTAL = BAGUNCA.length;
const COLUNA = [3.5, 35.3, 67.1];
const FORA = TOTAL + 1; // depois de tudo no lugar, a tela apaga e chegam mensagens novas

const espera = (n: number) => (n === 0 ? 1700 : n < TOTAL ? 480 : n === TOTAL ? 4200 : 450);

// O monitor mostra o que o site promete: mensagens misturadas vão sozinhas para o lugar certo.
// "ligada" acompanha o PC; "anda" para tudo quando sai da vista.
export default function Tela({ ligada, anda }: { ligada: boolean; anda: boolean }) {
  const { tela: t } = useIdioma().t.pc;
  const quieto = useReducedMotion();
  const [n, setN] = useState(0);
  const [rodada, setRodada] = useState(0);
  const feitas = quieto ? TOTAL : n;

  // Ao ligar de novo, a bagunça recomeça.
  useEffect(() => { if (!ligada) setN(0); }, [ligada]);
  useEffect(() => {
    if (!ligada || !anda || quieto) return undefined;
    const e = setTimeout(() => {
      setN(n === FORA ? 0 : n + 1);
      if (n === FORA) setRodada((r) => r + 1);
    }, espera(n));
    return () => clearTimeout(e);
  }, [ligada, anda, quieto, n]);

  const arrumada = feitas >= TOTAL;
  return (
    <div className="monitor" aria-hidden="true">
      <div className="monitor-tela">
        <div key={rodada} className={`monitor-dentro${ligada ? '' : ' apagada'}${feitas === FORA ? ' saindo' : ''}${arrumada ? ' arrumada' : ''}`}>
          <p className="monitor-aviso">{arrumada && <Check size={16} strokeWidth={3} />}{arrumada ? t.pronto : t.bagunca}</p>
          {t.colunas.map((c, i) => <span key={i} className="monitor-coluna" style={{ left: `${COLUNA[i] - 1.7}cqw` }}>{c}</span>)}
          {t.mensagens.map((m, i) => {
            const certo = i < feitas;
            const [x, y, giro] = certo ? [COLUNA[i % 3], 35 + Math.floor(i / 3) * 26, 0] : BAGUNCA[i];
            return <span key={i} className={certo ? 'recado certo' : 'recado'} style={{ transform: `translate(${x}cqw, ${y}cqh) rotate(${giro}deg)` }}>{m}</span>;
          })}
        </div>
      </div>
      <div className="monitor-pe" />
    </div>
  );
}
