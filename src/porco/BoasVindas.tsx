import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useAberto } from '../lib/carga';
import Porquinho from './Porquinho';

// Boas-vindas do Pig Head: dois porquinhos são jogados, caem girando e param numa pose; o nome do jogo entra logo depois.
// Aparece uma vez por visita (sessão do navegador), some sozinha em menos de 3 segundos e um toque em qualquer lugar pula.
// Quem pediu menos movimento não vê a animação. A classe porco deixa o rosa e o desenho do porquinho iguais aos do jogo.
const CHAVE = 'porco:boas-vindas';
const DURACAO = 2600;

const jaViu = () => { try { return sessionStorage.getItem(CHAVE) === '1'; } catch { return false; } };
const marca = () => { try { sessionStorage.setItem(CHAVE, '1'); } catch { /* aba privada: mostra de novo, sem problema */ } };

export function useBoasVindas() {
  const quieto = useReducedMotion();
  const [mostra, setMostra] = useState(() => !jaViu());
  useEffect(() => { if (quieto) setMostra(false); }, [quieto]);
  const fecha = () => { marca(); setMostra(false); };
  return { mostra: mostra && !quieto, fecha };
}

// Os dois porquinhos: de onde saem, quanto giram e onde param.
const JOGADA = [
  { pose: 'ladoPinta' as const, x: [-150, -30, -58], y: [-260, 10, 0], giro: [-300, 20, 0], atraso: 0.1 },
  { pose: 'snouter' as const, x: [160, 40, 58], y: [-300, 14, 0], giro: [420, -25, 0], atraso: 0.28 },
];

export default function BoasVindas({ aoFechar }: { aoFechar: () => void }) {
  const aberto = useAberto();
  const [sai, setSai] = useState(false);
  // Só começa a contar quando a tela de carregamento já saiu, para ninguém perder a cena.
  useEffect(() => {
    if (!aberto) return undefined;
    const t = setTimeout(() => setSai(true), DURACAO);
    return () => clearTimeout(t);
  }, [aberto]);
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') setSai(true); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);

  return (
    <AnimatePresence onExitComplete={aoFechar}>
      {!sai && (
        <motion.div
          key="boas-vindas"
          className="porco porco-boas-vindas"
          role="dialog"
          aria-modal="true"
          aria-label="Bem-vindo ao Pig Head"
          onClick={() => setSai(true)}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.45, ease: 'easeIn' } }}
        >
          {aberto && (
            <div className="porco-bv-cena">
              <div className="porco-bv-mesa" aria-hidden="true">
                {JOGADA.map((p) => (
                  <motion.div
                    key={p.pose}
                    className="porco-bv-porco"
                    initial={{ x: p.x[0], y: p.y[0], rotate: p.giro[0], opacity: 0 }}
                    animate={{ x: p.x, y: p.y, rotate: p.giro, opacity: 1 }}
                    transition={{ duration: 0.9, delay: p.atraso, times: [0, 0.72, 1], ease: ['easeIn', 'easeOut'] }}
                  >
                    <Porquinho pose={p.pose} className="porco-bv-svg" />
                  </motion.div>
                ))}
                <motion.span
                  className="porco-bv-sombra"
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  transition={{ delay: 0.75, duration: 0.35 }}
                />
              </div>
              <motion.p
                className="porco-bv-oi"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.95, duration: 0.4 }}
              >
                Bem-vindo ao
              </motion.p>
              <motion.h2
                className="porco-bv-nome"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 1.1, type: 'spring', stiffness: 380, damping: 14 }}
              >
                Pig Head
              </motion.h2>
              <motion.p
                className="porco-bv-frase"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.45, duration: 0.5 }}
              >
                Jogue os porquinhos. A conta é comigo.
              </motion.p>
            </div>
          )}
          <button type="button" className="porco-bv-pular" autoFocus onClick={(ev) => { ev.stopPropagation(); setSai(true); }}>Pular</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
