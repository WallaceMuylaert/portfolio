import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, Construction, FileText, HeartPulse, IdCard, Pause, Play, Receipt, UserRound } from 'lucide-react';
import { ASSUNTOS, classifica, palavras, treina } from '../lib/classificador';

// Mensagens inventadas para a demonstração.
const FILA = [
  'Minha mãe está internada e o hospital não tem o remédio que o médico receitou.',
  'Vendi meu carro ano passado e continuo recebendo cobrança de IPVA com multa.',
  'Tem um poste caído na minha rua e a gente está sem luz desde domingo.',
  'A empresa contratada fez um buraco na rua e abandonou a obra.',
  'Sou professora aposentada e meu pagamento veio com desconto errado.',
  'O fornecedor atrasou a entrega dos computadores da licitação.',
];
const ICONES = { saude: HeartPulse, tributos: Receipt, servidor: IdCard, cidade: Construction, contratos: FileText, pessoa: UserRound };
const DESTINOS = [...Object.entries(ASSUNTOS), ['pessoa', 'Uma pessoa confere']];
const POR_PALAVRA = 70;
const VIAGEM = 650;
const LEITURA = 3200;

const porcento = (p) => (p > 0.99 ? 'mais de 99%' : `${Math.round(p * 100)}%`);

// As palavras acendem na ordem da leitura; as que pesaram na escolha ficam marcadas.
function Mensagem({ texto, pistas, lendo }) {
  const raizes = new Set(pistas.map((p) => p.raiz));
  let n = 0;
  return texto.split(/(\s+)/).map((t, i) => {
    if (!t.trim()) return t;
    const forte = palavras(t).some((p) => raizes.has(p.raiz));
    const estilo = lendo ? { animationDelay: `${n++ * POR_PALAVRA}ms` } : undefined;
    return forte ? <mark key={i} style={estilo}>{t}</mark> : <span key={i} style={estilo}>{t}</span>;
  });
}

export default function Classificador() {
  const modelo = useMemo(() => treina(), []);
  const quieto = useReducedMotion();
  const caixa = useRef(null);
  const visivel = useInView(caixa, { amount: 0.15 });
  const [vez, setVez] = useState(0);
  const [proprio, setProprio] = useState('');
  const [chegou, setChegou] = useState(false);
  const [sozinho, setSozinho] = useState(true);
  const [contagem, setContagem] = useState({});

  const escreveu = proprio.trim() !== '';
  const texto = escreveu ? proprio : FILA[vez % FILA.length];
  const r = useMemo(() => classifica(texto, modelo), [texto, modelo]);
  const destino = !r || r.duvida ? 'pessoa' : r.ordem[0].id;
  const anda = sozinho && !quieto && !escreveu;
  const mostra = escreveu || quieto || chegou;

  // Lê, manda para a gaveta e, no modo automático, chama a próxima.
  useEffect(() => {
    if (escreveu || !visivel) return undefined;
    setChegou(false);
    const t = setTimeout(() => {
      setChegou(true);
      setContagem((c) => ({ ...c, [destino]: (c[destino] ?? 0) + 1 }));
    }, quieto ? 0 : FILA[vez % FILA.length].split(' ').length * POR_PALAVRA + VIAGEM);
    return () => clearTimeout(t);
  }, [vez, escreveu, visivel, quieto, destino]);
  useEffect(() => {
    if (!anda || !chegou || !visivel) return undefined;
    const t = setTimeout(() => setVez((v) => v + 1), LEITURA);
    return () => clearTimeout(t);
  }, [anda, chegou, visivel]);

  const lugar = DESTINOS.findIndex(([id]) => id === destino);
  const meio = ((lugar + 0.5) / DESTINOS.length) * 100;
  const espera = escreveu ? 0 : (texto.split(' ').length * POR_PALAVRA) / 1000;
  const linhas = (caminhos) => (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">{caminhos.map((d) => <path key={d} d={d} />)}</svg>
  );
  const fio = (d, classe, todos) => (
    <div className={`fios ${classe}`} aria-hidden="true">
      {linhas(todos)}
      {visivel && <div className="aceso" key={escreveu ? `p${destino}` : vez} style={{ animationDelay: `${espera}s` }}>{linhas([d])}</div>}
    </div>
  );
  const alturas = DESTINOS.map((_, i) => ((i + 0.5) / DESTINOS.length) * 100);
  const curva = (y) => `M0 50C55 50 45 ${y} 100 ${y}`;
  const desce = (y) => `M30 0V${y}H100`;

  let resultado = <>Vai para <b>{ASSUNTOS[destino]}</b>, com {porcento(r?.ordem[0].p ?? 0)} de certeza.</>;
  if (!r) resultado = 'Não reconheci nenhuma palavra. Melhor uma pessoa ler.';
  else if (r.duvida) resultado = <>Parece <b>{ASSUNTOS[r.ordem[0].id]}</b>, mas estou em dúvida. Uma pessoa confere.</>;

  return (
    <div className="demo triagem">
      <div className="triagem-palco" ref={caixa}>
        <div className="mensagem">
          <p className={escreveu ? 'mensagem-texto' : 'mensagem-texto lendo'} key={escreveu ? 'proprio' : vez}>
            <Mensagem texto={texto} pistas={r?.pistas ?? []} lendo={!escreveu} />
          </p>
          <p className="veredito" aria-live={anda || escreveu ? 'off' : 'polite'}>
            {mostra ? resultado : <span className="lendo-aviso">Lendo...</span>}
          </p>
        </div>
        {fio(curva(meio), 'deitado', alturas.map(curva))}
        <div className="gavetas-area">
          {fio(desce(meio), 'em-pe', alturas.map(desce))}
          <ul className="gavetas">
            {DESTINOS.map(([id, nome]) => {
              const Icone = ICONES[id];
              return (
                <li key={id} className={mostra && id === destino ? 'recebeu' : ''}>
                  <Icone size={24} strokeWidth={1.8} aria-hidden />
                  <span>{nome}</span>
                  {contagem[id] > 0 && <motion.b key={contagem[id]} initial={{ scale: 1.7 }} animate={{ scale: 1 }} aria-label={`${contagem[id]} recebidas`}>{contagem[id]}</motion.b>}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="botoes">
        <button type="button" className="btn vazado" onClick={() => { setProprio(''); setSozinho(false); setVez(vez + 1); }}>Próxima mensagem <ArrowRight size={19} aria-hidden /></button>
        {!quieto && (
          <button type="button" className="pausa" onClick={() => setSozinho(!sozinho)}>
            {sozinho ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}{sozinho ? 'Pausar' : 'Continuar sozinho'}
          </button>
        )}
      </div>
      <div className="triagem-sua">
        <label htmlFor="cl-texto">Agora tente você</label>
        <textarea id="cl-texto" rows={2} maxLength={400} value={proprio} placeholder="Escreva um pedido ou reclamação" onChange={(e) => setProprio(e.target.value)} />
        <p className="sua-resposta" aria-live="polite">{escreveu && resultado}</p>
      </div>
      <p className="demo-nota">Funciona de verdade e não envia o que você escreve. É um modelo pequeno, que aprendeu com 60 frases inventadas, então ele também erra.</p>
    </div>
  );
}
