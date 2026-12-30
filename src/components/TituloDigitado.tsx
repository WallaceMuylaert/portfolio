import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useAberto } from '../lib/carga';
import { ANTES, periodo, roteiro } from '../lib/digitacao';
import type { Textos } from '../idiomas/pt';

// O título do topo entra digitando quando a tela de abertura sai, com a saudação pela hora de quem visita.
// Cada linha tem duas camadas no mesmo lugar: a frase final invisível, que segura o espaço (nada pula),
// e o que já foi digitado por cima. O leitor de tela recebe a frase inteira desde o começo.

const ESPERA_ABERTURA = 520; // a tela de abertura some em 0,45 s
const CURSOR_FICA = 2600; // depois de terminar, o cursor ainda pisca um pouco e some devagar

// O terminal mais abaixo espera o título terminar, para nunca ter duas coisas digitando ao mesmo tempo.
let terminou = false;
const ouvintes = new Set<() => void>();
const avisaFim = () => { if (!terminou) { terminou = true; ouvintes.forEach((f) => f()); } };
export const useTituloPronto = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => terminou);

export default function TituloDigitado({ entrada }: { entrada: Textos['entrada'] }) {
  const aberto = useAberto();
  const quieto = useReducedMotion();
  const [hora] = useState(() => new Date().getHours());
  const quando = periodo(hora);
  const certa = entrada[quando];
  const anterior = ANTES[quando];
  const engano = anterior ? entrada[anterior] : null;
  const linhas = [certa, ...entrada.titulo];
  const passos = useMemo(() => roteiro(engano, certa, entrada.titulo), [engano, certa, entrada]);
  const [i, setI] = useState(-1); // -1: ainda não começou
  const [cursor, setCursor] = useState(true);
  // Se o idioma muda no meio, não recomeça: mostra a frase pronta no idioma novo.
  // E quem volta para a página inicial depois de já ter visto a digitação recebe o título pronto.
  const primeiro = useRef(entrada);
  const [jaViu] = useState(() => terminou);
  const pulou = quieto || jaViu || primeiro.current !== entrada;
  const fim = pulou || i >= passos.length - 1;

  useEffect(() => { if (fim) avisaFim(); }, [fim]);

  useEffect(() => {
    if (!aberto || fim) return undefined;
    const id = setTimeout(() => setI(i + 1), i < 0 ? ESPERA_ABERTURA : passos[i].espera);
    return () => clearTimeout(id);
  }, [aberto, fim, i, passos]);

  useEffect(() => {
    if (!fim) return undefined;
    const id = setTimeout(() => setCursor(false), CURSOR_FICA);
    return () => clearTimeout(id);
  }, [fim]);

  const agora = pulou ? linhas : i < 0 ? linhas.map(() => '') : passos[i].linhas;
  const ativa = pulou ? -1 : fim ? linhas.length - 1 : Math.max(0, i < 0 ? 0 : passos[i].ativa);
  const teclando = i >= 0 && !fim;

  return (
    <h1 className="titulo-digitado">
      <span className="so-leitor">{linhas.join(' ')}</span>
      {linhas.map((final, n) => (
        <span key={n} className="linha-h" aria-hidden="true">
          <span className={`pilha${n === 0 ? ' cor' : ''}`}>
            <span className="falta">{final}</span>
            <span>
              {agora[n]}
              {n === ativa && <span className="ponta"><i className={teclando ? 'cursor teclando' : cursor ? 'cursor' : 'cursor apaga'} /></span>}
            </span>
          </span>
        </span>
      ))}
    </h1>
  );
}
