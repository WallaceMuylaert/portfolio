import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Check, LoaderCircle } from 'lucide-react';

// Conversa roteirizada: mostra o jeito de trabalhar, sem IA ligada e só com dados inventados.
const PEDIDOS = [
  {
    botao: 'Resuma o processo e veja o prazo',
    pedido: 'Resuma o processo da Dona Lúcia e me diga até quando preciso responder.',
    etapas: ['Encontrei 3 documentos do processo', 'Li o pedido, o laudo e a decisão', 'Contei os dias úteis do prazo', 'Escrevi um rascunho de resposta'],
    resposta: 'A Dona Lúcia pede um remédio para o coração, e a decisão manda entregar em 10 dias. Hoje é o quarto dia, então restam 6. Deixei um rascunho pronto, com a página de onde tirei cada informação.',
    acao: 'Posso salvar o rascunho na pasta do processo?',
    sim: 'Salvo. Marquei como rascunho, porque a versão final precisa da sua assinatura.',
    nao: 'Tudo bem, não salvei nada. Se quiser, diga o que mudar e eu refaço.',
  },
  {
    botao: 'Organize as mensagens de hoje',
    pedido: 'Organize as mensagens que chegaram hoje e me mostre o que é urgente.',
    etapas: ['Abri 24 mensagens novas', 'Separei por assunto', 'Procurei prazos e pedidos de saúde', 'Preparei respostas para as repetidas'],
    resposta: 'Das 24 mensagens, 2 são urgentes: uma fala de internação e a outra vence amanhã. Outras 15 perguntam a mesma coisa, sobre horário de atendimento. As 7 restantes podem esperar.',
    acao: 'Posso responder as 15 mensagens sobre horário?',
    sim: 'Respondidas. As 2 urgentes estão no topo da sua lista, sem resposta, esperando você.',
    nao: 'Certo, não enviei nada. As respostas ficaram guardadas para você revisar.',
  },
  {
    botao: 'Confira esta planilha de gastos',
    pedido: 'Confira a planilha de gastos de março e veja se tem algo estranho.',
    etapas: ['Abri a planilha com 86 linhas', 'Somei os valores de novo', 'Comparei com o mês anterior', 'Procurei linhas repetidas'],
    resposta: 'Achei duas coisas. A nota 1042 aparece duas vezes, no valor de R$ 380,00. E a conta de luz veio 40% maior que a de fevereiro, o que pode estar certo, mas vale olhar.',
    acao: 'Posso apagar a linha repetida e deixar uma cópia da planilha original?',
    sim: 'Feito. A planilha original continua guardada, caso você queira voltar atrás.',
    nao: 'Sem problema, não mexi em nada. Pintei as duas linhas de amarelo na minha cópia.',
  },
];

export default function Agente() {
  const [qual, setQual] = useState<number | null>(null);
  const [passo, setPasso] = useState(0);
  const [escolha, setEscolha] = useState<'sim' | 'nao' | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const naTela = useInView(caixa, { once: true, amount: 0.4 });
  const c = qual === null ? null : PEDIDOS[qual];
  const pronto = c && passo > c.etapas.length;

  // Começa sozinha quando a pessoa chega até aqui.
  useEffect(() => {
    if (naTela) setQual((q) => q ?? 0);
  }, [naTela]);

  useEffect(() => {
    if (!c || pronto) return undefined;
    const t = setTimeout(() => setPasso((p) => p + 1), passo === 0 ? 500 : 850);
    return () => clearTimeout(t);
  }, [c, passo, pronto]);

  useEffect(() => {
    const el = caixa.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [passo, escolha, qual]);

  const comeca = (i: number) => { setQual(i); setPasso(0); setEscolha(null); };
  const surge = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className="demo agente">
      <div className="fichas" role="group" aria-label="Pedidos de exemplo">
        {PEDIDOS.map((p, i) => (
          <button key={p.botao} type="button" aria-pressed={qual === i} onClick={() => comeca(i)}>{p.botao}</button>
        ))}
      </div>
      <div className="conversa" ref={caixa} aria-live="polite" tabIndex={0} role="log" aria-label="Conversa de demonstração">
        {!c && <p className="fala ela">Oi! Escolha um pedido aí em cima e veja como eu trabalho.</p>}
        {c && (
          <React.Fragment key={qual}>
            <motion.p {...surge} className="fala voce">{c.pedido}</motion.p>
            <ul className="etapas">
              {c.etapas.slice(0, Math.max(1, passo)).map((e, i) => {
                const feita = passo > i + 1;
                return (
                  <motion.li key={e} {...surge} className={feita ? 'feita' : ''}>
                    {feita ? <Check size={18} aria-hidden /> : <LoaderCircle size={18} className="gira" aria-hidden />}
                    {feita ? e : 'Trabalhando nisso…'}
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
                    <button type="button" className="btn luz" onClick={() => setEscolha('sim')}>Pode</button>
                    <button type="button" className="btn vazado" onClick={() => setEscolha('nao')}>Agora não</button>
                  </div>
                )}
              </motion.div>
            )}
            {escolha && <motion.p {...surge} className="fala voce">{escolha === 'sim' ? 'Pode.' : 'Agora não.'}</motion.p>}
            {escolha && <motion.p {...surge} className="fala ela">{c[escolha]}</motion.p>}
          </React.Fragment>
        )}
      </div>
      <p className="demo-nota">Esta conversa é uma encenação com pessoas e números inventados, para mostrar a ideia. O importante é a pausa antes de agir: quem decide é você.</p>
    </div>
  );
}
