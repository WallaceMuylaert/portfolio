import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, type HTMLMotionProps } from 'framer-motion';
import { Menu, X, MessageCircle } from 'lucide-react';
import FeedbackWidget from './FeedbackWidget';
import CookieBanner from './CookieBanner';
import { EMAIL, NOME, zap } from '../dados';

const LINKS = [
  ['/#ia-na-pratica', 'IA na prática'],
  ['/#solucoes', 'Como posso ajudar'],
  ['/casos', 'Casos de sucesso'],
  ['/#experiencia', 'Minha história'],
];

export function Topo() {
  const { scrollYProgress } = useScroll();
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (!aberto) return undefined;
    const fecha = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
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
      <motion.i className="friso" style={{ scaleX: scrollYProgress }} aria-hidden="true" />
    </header>
  );
}

export function Surge({ children, atraso = 0, ...resto }: HTMLMotionProps<'div'> & { atraso?: number }) {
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

// Fecha as duas páginas com o mesmo convite.
export function Contato() {
  return (
    <section id="contato" className="contato">
      <div className="miolo">
        <Surge>
          <h2>Conta para mim o que anda pesando no seu dia.</h2>
          <p>Pode ser um áudio de um minuto, sem termo técnico. A primeira conversa é só para entender.</p>
          <div className="botoes">
            <a className="btn luz" href={zap()} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden /> Chamar no WhatsApp
            </a>
            <a className="btn vazado" href={`mailto:${EMAIL}`}>Prefiro e-mail</a>
          </div>
        </Surge>
      </div>
      <footer className="rodape">
        <div className="miolo">
          <span className="cafe">
            <svg viewBox="0 0 40 44" aria-hidden="true">
              {[12, 19, 26].map((x, i) => <path key={x} className="fumaca" d={`M${x} 18c-4-5 4-8 0-14`} style={{ animationDelay: `${i * 0.7}s` }} />)}
              <path className="xicara" d="M5 22h27v10q0 9-9 9h-9q-9 0-9-9ZM32 25q7 0 7 6t-8 6" />
            </svg>
            Feito com café por {NOME}, no Rio de Janeiro.
          </span>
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
