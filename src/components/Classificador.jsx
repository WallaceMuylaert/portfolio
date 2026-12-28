import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ASSUNTOS, classifica, palavras, treina } from '../lib/classificador';

const TESTES = [
  ['Remédio', 'Minha mãe está internada e o hospital não tem o remédio que o médico receitou.'],
  ['Carro vendido', 'Vendi meu carro ano passado e continuo recebendo cobrança de IPVA com multa.'],
  ['Aposentadoria', 'Sou professora aposentada e meu pagamento veio com desconto errado.'],
  ['Um difícil', 'A empresa contratada fez um buraco na rua e abandonou a obra.'],
];

function Marcado({ texto, pistas }) {
  const raizes = new Map(pistas.map((p) => [p.raiz, p]));
  return texto.split(/([\p{L}\d]+)/u).map((t, i) => {
    const p = palavras(t)[0];
    return p && raizes.has(p.raiz) ? <mark key={i}>{t}</mark> : t;
  });
}

export default function Classificador() {
  const modelo = useMemo(() => treina(), []);
  const [texto, setTexto] = useState(TESTES[0][1]);
  const r = useMemo(() => classifica(texto, modelo), [texto, modelo]);
  const vazio = !texto.trim();
  return (
    <div className="demo">
      <div className="demo-entrada">
        <label htmlFor="cl-texto">Escreva como se fosse um pedido, ou escolha um exemplo</label>
        <div className="fichas">
          {TESTES.map(([nome, t]) => (
            <button key={nome} type="button" aria-pressed={texto === t} onClick={() => setTexto(t)}>{nome}</button>
          ))}
        </div>
        <textarea id="cl-texto" rows={4} maxLength={600} value={texto} onChange={(e) => setTexto(e.target.value)} />
        {r && r.pistas.length > 0 && (
          <p className="lido"><b>Palavras que pesaram:</b> <Marcado texto={texto} pistas={r.pistas} /></p>
        )}
      </div>
      <div className="demo-saida">
        <p className="veredito" aria-live="polite">
          {vazio && 'Escreva algo e eu leio na hora.'}
          {!vazio && !r && 'Não reconheci nenhuma palavra. Este texto iria para uma pessoa.'}
          {!vazio && r && r.duvida && <>Parece <b>{ASSUNTOS[r.ordem[0].id]}</b>, mas estou em dúvida. Mandaria para uma pessoa conferir.</>}
          {!vazio && r && !r.duvida && <>Eu mandaria para <b>{ASSUNTOS[r.ordem[0].id]}</b>.</>}
        </p>
        <ul className="barras">
          {Object.entries(ASSUNTOS).map(([id, nome]) => {
            const p = r && !vazio ? r.ordem.find((o) => o.id === id).p : 0;
            return (
              <li key={id} className={r && !vazio && r.ordem[0].id === id ? 'venceu' : ''}>
                <span>{nome}</span><span>{p > 0.99 ? 'mais de 99' : Math.round(p * 100)}%</span>
                <i><motion.i initial={false} animate={{ scaleX: p }} transition={{ type: 'spring', stiffness: 160, damping: 24 }} /></i>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="demo-nota">
        Funciona de verdade, dentro do seu navegador. O que você escreve não é enviado para nenhum lugar.
        É um modelo pequeno, que aprendeu com 60 frases inventadas, então ele também erra.
      </p>
    </div>
  );
}
