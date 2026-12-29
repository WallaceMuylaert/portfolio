import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';

const ETAPAS = [
  ['Ouvir', 'Primeiro eu converso com quem usa o sistema. Quem sente o problema todo dia sabe onde dói.'],
  ['Repetir o erro', 'Faço o problema acontecer de novo, em uma cópia separada. Assim ninguém fica sem trabalhar enquanto eu procuro a causa.'],
  ['Consertar', 'Corrijo a causa, e não só o sintoma. A mudança é a menor possível, para não mexer no que já funciona.'],
  ['Testar', 'Confiro o conserto e também o que está em volta dele, antes de chegar até as pessoas.'],
  ['Melhorar', 'Deixo anotado o que mudou e aproveito para tirar do caminho o próximo problema.'],
];

export default function Cuidado() {
  const [i, setI] = useState(0);
  const [escolheu, setEscolheu] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const visivel = useInView(caixa, { amount: 0.5 });
  const quieto = useReducedMotion();

  // As etapas passam sozinhas, com tempo para ler cada uma, até a pessoa tocar em alguma.
  const passa = visivel && !escolheu && !quieto;
  useEffect(() => {
    if (!passa) return undefined;
    const t = setTimeout(() => setI((i + 1) % ETAPAS.length), 1800 + ETAPAS[i][1].length * 38);
    return () => clearTimeout(t);
  }, [passa, i]);

  return (
    <div className="demo cuidado" ref={caixa}>
      <div className="trilho" role="group" aria-label="Etapas da manutenção">
        <span className="fio" aria-hidden="true"><motion.i initial={false} animate={{ scaleX: i / (ETAPAS.length - 1) }} transition={{ type: 'spring', stiffness: 140, damping: 22 }} /></span>
        {ETAPAS.map(([nome], n) => (
          <button key={nome} type="button" aria-pressed={n === i} className={n <= i ? 'passou' : ''} onClick={() => { setI(n); setEscolheu(true); }}>
            <i aria-hidden="true">{n + 1}</i>{nome}
          </button>
        ))}
      </div>
      <div className="cuidado-texto" aria-live={passa ? 'off' : 'polite'}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>{ETAPAS[i][1]}</motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
