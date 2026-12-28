import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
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

// Fim de tarde: fecha as duas páginas com o mesmo convite.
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
      <svg className="morros" viewBox="0 0 1440 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <circle cx="770" cy="140" r="58" fill="#ffd45c" />
        <path d="M0 250C130 190 210 210 320 170C400 140 430 80 490 78C560 80 570 180 680 200C800 220 850 160 960 170C1120 184 1240 130 1440 190V320H0Z" fill="#a8557f" />
        <path d="M0 290C160 230 260 260 420 250C560 240 620 270 760 240C820 226 850 130 910 126C975 128 990 236 1070 252C1200 276 1300 230 1440 240V320H0Z" fill="#5b3a77" />
        <path d="M0 300C240 270 420 296 640 288C900 278 1160 300 1440 280V320H0Z" fill="#38265a" />
        <g className="luzes" fill="#ffd45c">
          {[70, 130, 212, 300, 388, 470, 560, 668, 742, 830, 1010, 1120, 1205, 1310, 1388].map((x, i) => (
            <rect key={x} x={x} y={296 + (i % 3) * 5} width="5" height="6" style={{ animationDelay: `${i * 0.37}s` }} />
          ))}
        </g>
      </svg>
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
