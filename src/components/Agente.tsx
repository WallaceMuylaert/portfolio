import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Check, LoaderCircle } from 'lucide-react';
import { useIdioma } from '../idiomas';

// Conversa roteirizada: mostra o jeito de trabalhar, sem IA ligada e só com dados inventados.
export default function Agente() {
  const { agente: t } = useIdioma().t;
  const [qual, setQual] = useState<number | null>(null);
  const [passo, setPasso] = useState(0);
  const [escolha, setEscolha] = useState<'sim' | 'nao' | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const naTela = useInView(caixa, { once: true, amount: 0.4 });
  const c = qual === null ? null : t.pedidos[qual];
  const pronto = c && passo > c.etapas.length;

  // Começa sozinha quando a pessoa chega até aqui.
  useEffect(() => {
    if (naTela) setQual((q) => q ?? 0);
  }, [naTela]);

  useEffect(() => {
    if (!c || pronto) return undefined;
    const espera = setTimeout(() => setPasso((p) => p + 1), passo === 0 ? 500 : 850);
    return () => clearTimeout(espera);
  }, [qual, passo, pronto]);

  useEffect(() => {
    const el = caixa.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [passo, escolha, qual]);

  const comeca = (i: number) => { setQual(i); setPasso(0); setEscolha(null); };
  const surge = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className="demo agente">
      <div className="fichas" role="group" aria-label={t.grupo}>
        {t.pedidos.map((p, i) => (
          <button key={i} type="button" aria-pressed={qual === i} onClick={() => comeca(i)}>{p.botao}</button>
        ))}
      </div>
      <div className="conversa" ref={caixa} aria-live="polite" tabIndex={0} role="log" aria-label={t.conversa}>
        {!c && <p className="fala ela">{t.oi}</p>}
        {c && (
          <React.Fragment key={qual}>
            <motion.p {...surge} className="fala voce">{c.pedido}</motion.p>
            <ul className="etapas">
              {c.etapas.slice(0, Math.max(1, passo)).map((e, i) => {
                const feita = passo > i + 1;
                return (
                  <motion.li key={i} {...surge} className={feita ? 'feita' : ''}>
                    {feita ? <Check size={18} aria-hidden /> : <LoaderCircle size={18} className="gira" aria-hidden />}
                    {feita ? e : t.trabalhando}
                  </motion.li>
                );
              })}
            </ul>
            {pronto && <motion.p {...surge} className="fala ela">{c.resposta}</motion.p>}
            {pronto && (
              <motion.div {...surge} transition={{ delay: 0.35 }} className="aprova">
                <p>{c.acao}</p>
                {escolha === null && (
                  <div>
                    <button type="button" className="btn luz" onClick={() => setEscolha('sim')}>{t.pode}</button>
                    <button type="button" className="btn vazado" onClick={() => setEscolha('nao')}>{t.naoAgora}</button>
                  </div>
                )}
              </motion.div>
            )}
            {escolha && <motion.p {...surge} className="fala voce">{escolha === 'sim' ? t.pode : t.naoAgora}.</motion.p>}
            {escolha && <motion.p {...surge} className="fala ela">{c[escolha]}</motion.p>}
          </React.Fragment>
        )}
      </div>
      <p className="demo-nota">{t.nota}</p>
    </div>
  );
}
