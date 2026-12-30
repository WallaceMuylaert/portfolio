import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { useIdioma } from '../idiomas';

export default function Cuidado() {
  const { grupo, etapas } = useIdioma().t.cuidado;
  const [i, setI] = useState(0);
  const [escolheu, setEscolheu] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const visivel = useInView(caixa, { amount: 0.5 });
  const quieto = useReducedMotion();

  // As etapas passam sozinhas, com tempo para ler cada uma, até a pessoa tocar em alguma.
  const passa = visivel && !escolheu && !quieto;
  useEffect(() => {
    if (!passa) return undefined;
    const t = setTimeout(() => setI((i + 1) % etapas.length), 1800 + etapas[i][1].length * 38);
    return () => clearTimeout(t);
  }, [passa, i, etapas]);

  return (
    <div className="demo cuidado" ref={caixa}>
      <div className="trilho" role="group" aria-label={grupo}>
        <span className="fio" aria-hidden="true"><motion.i initial={false} animate={{ scaleX: i / (etapas.length - 1) }} transition={{ type: 'spring', stiffness: 140, damping: 22 }} /></span>
        {etapas.map(([nome], n) => (
          <button key={n} type="button" aria-pressed={n === i} className={n <= i ? 'passou' : ''} onClick={() => { setI(n); setEscolheu(true); }}>
            <i aria-hidden="true">{n + 1}</i>{nome}
          </button>
        ))}
      </div>
      <div className="cuidado-texto" aria-live={passa ? 'off' : 'polite'}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>{etapas[i][1]}</motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}
