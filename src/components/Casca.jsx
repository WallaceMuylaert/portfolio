import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useInView } from 'framer-motion';
import { Menu, X, MessageCircle } from 'lucide-react';
import FeedbackWidget from './FeedbackWidget';
import CookieBanner from './CookieBanner';
import { EMAIL, NOME, zap } from '../dados';

const LINKS = [
  ['/#solucoes', 'Como posso ajudar'],
  ['/casos', 'Casos de sucesso'],
  ['/#experiencia', 'Minha história'],
];

export function Topo() {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (!aberto) return undefined;
    const fecha = (e) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('keydown', fecha);
    return () => window.removeEventListener('keydown', fecha);
  }, [aberto]);
  return (
    <header className="topo">
      <a className="pular" href="#conteudo">Ir para o conteúdo</a>
      <div className="miolo topo-linha">
        <Link to="/" className="marca" onClick={() => setAberto(false)}>{NOME}</Link>
        <button className="menu-btn" type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-controls="menu">
          {aberto ? <X size={24} aria-hidden /> : <Menu size={24} aria-hidden />}
          <span>{aberto ? 'Fechar' : 'Menu'}</span>
        </button>
        <nav id="menu" className={aberto ? 'menu aberto' : 'menu'} aria-label="Principal">
          {LINKS.map(([para, nome]) => (
            <Link key={para} to={para} onClick={() => setAberto(false)}>{nome}</Link>
          ))}
          <a className="menu-zap" href={zap()} target="_blank" rel="noopener noreferrer">Conversar</a>
        </nav>
      </div>
    </header>
  );
}

export function Surge({ children, atraso = 0, ...resto }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -60px' }}
      transition={{ duration: 0.55, delay: atraso, ease: [0.2, 0.8, 0.2, 1] }}
      {...resto}
    >
      {children}
    </motion.div>
  );
}

// O cabo encaixa na porta quando a pessoa chega aqui, e o servidor acende.
function Conexao() {
  const alvo = useRef(null);
  const perto = useInView(alvo, { once: true, amount: 0.5 });
  return (
    <svg ref={alvo} className={perto ? 'conexao ligada' : 'conexao'} viewBox="0 0 1200 230" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <rect x="732" y="25" width="468" height="180" rx="12" fill="#2b3945" />
      {[0, 1].map((l) => (
        <g key={l} transform={`translate(0 ${l * 82})`}>
          <rect x="750" y="42" width="432" height="64" rx="7" fill="#141c24" />
          {[0, 1, 2, 3, 4, 5].map((n) => <circle key={n} className="led-srv" cx={866 + n * 20} cy="74" r="5" style={{ transitionDelay: `${0.75 + n * 0.09 + l * 0.2}s`, animationDelay: `${n * 0.31 + l * 0.5}s` }} />)}
          {Array.from({ length: 9 }, (_, n) => <path key={n} d={`M${1010 + n * 18} 58v32`} stroke="#3a4a58" strokeWidth="6" strokeLinecap="round" />)}
        </g>
      ))}
      <rect x="750" y="94" width="66" height="42" rx="5" fill="#070b0f" stroke="#5d7183" strokeWidth="4" />
      <g className="cabo">
        <path d="M-900 150C-200 150 120 40 420 118C520 144 590 115 660 115" fill="none" stroke="#ffb52e" strokeWidth="13" />
        <path d="M655 97h52v36h-52z" fill="#c9d4dd" /><path d="M707 101h26v28h-26z" fill="#e9eef2" /><path d="M712 106h16M712 112h16M712 118h16M712 124h16" stroke="#c98a12" strokeWidth="2.5" /><path d="M668 90h26v8h-26z" fill="#93a5b4" />
      </g>
    </svg>
  );
}

// Fecha as duas páginas com o mesmo convite.
export function Contato() {
  return (
    <section id="contato" className="contato">
      <div className="miolo">
        <Surge>
          <h2>Conta para mim o que anda pesando no seu dia.</h2>
          <p>Pode ser um áudio de um minuto, sem termo técnico. A primeira conversa é só para entender.</p>
          <div className="botoes">
            <a className="btn sol" href={zap()} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden /> Chamar no WhatsApp
            </a>
            <a className="btn claro" href={`mailto:${EMAIL}`}>Prefiro e-mail</a>
          </div>
        </Surge>
      </div>
      <Conexao />
      <footer className="rodape">
        <div className="miolo">
          <span>Feito com café e carinho por {NOME}, no Rio de Janeiro.</span>
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>
    </section>
  );
}

export function Flutuantes() {
  return (
    <>
      <a className="whatsapp-float" href={zap()} target="_blank" rel="noopener noreferrer" aria-label="Falar no WhatsApp">
        <MessageCircle size={28} aria-hidden />
      </a>
      <FeedbackWidget />
      <CookieBanner />
    </>
  );
}
