import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, type HTMLMotionProps } from 'framer-motion';
import { Clock, Menu, MessageCircle, Moon, Sun, X } from 'lucide-react';
import Apoiar from './Apoiar';
import CookieBanner from './CookieBanner';
import Idiomas from './Idiomas';
import { EMAIL, NOME, PUBLICOS, zap } from '../dados';
import { IDIOMAS, useIdioma } from '../idiomas';
import { descreveExpediente } from '../lib/agenda';
import { mudaTema, useClaro } from '../lib/tema';

const LINKS = [
  ['/#solucoes', 'ajudar'],
  ['/#ia-na-pratica', 'ia'],
  ['/casos', 'casos'],
  ['/#experiencia', 'historia'],
] as const;

export function BotaoTema() {
  const { t } = useIdioma();
  const claro = useClaro();
  const nome = claro ? t.topo.escuro : t.topo.claro;
  return (
    <button type="button" className="tema" onClick={mudaTema} aria-label={nome} title={nome}>
      {claro ? <Moon size={21} aria-hidden /> : <Sun size={21} aria-hidden />}
    </button>
  );
}

export function Topo() {
  const { t, para } = useIdioma();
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
      <a className="pular" href="#conteudo">{t.topo.pular}</a>
      <div className="miolo topo-linha">
        <Link to={para('/')} className="marca" onClick={() => setAberto(false)}>{NOME}</Link>
        <BotaoTema />
        <button className="menu-btn" type="button" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-controls="menu">
          {aberto ? <X size={24} aria-hidden /> : <Menu size={24} aria-hidden />}
          <span>{aberto ? t.topo.fechar : t.topo.menu}</span>
        </button>
        <nav id="menu" className={aberto ? 'menu aberto' : 'menu'} aria-label={t.topo.principal}>
          {LINKS.map(([url, nome]) => (
            <Link key={url} to={para(url)} onClick={() => setAberto(false)}>{t.topo[nome]}</Link>
          ))}
          <a className="menu-zap" href={zap(t.zap)} target="_blank" rel="noopener noreferrer">{t.topo.conversar}</a>
          <Idiomas aoTrocar={() => setAberto(false)} />
        </nav>
      </div>
      <motion.i className="friso" style={{ scaleX: scrollYProgress }} aria-hidden="true" />
    </header>
  );
}

// "como" troca a tag quando o elemento precisa ser outro, como um item de lista dentro de <ol>.
export function Surge({ children, atraso = 0, como = 'div', ...resto }: HTMLMotionProps<'div'> & { atraso?: number; como?: 'div' | 'li' }) {
  const Tag = (como === 'li' ? motion.li : motion.div) as typeof motion.div;
  return (
    <Tag
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -60px' }}
      transition={{ duration: 0.55, delay: atraso, ease: [0.2, 0.8, 0.2, 1] }}
      {...resto}
    >
      {children}
    </Tag>
  );
}

// Fecha todas as páginas com o mesmo convite. Na inicial recebe o pedido de horário, que abre ao tocar no botão.
export function Contato({ children }: { children?: ReactNode }) {
  const { t, para, idioma } = useIdioma();
  const [agendando, setAgendando] = useState(false);
  const codigo = IDIOMAS.find((i) => i.id === idioma)!.codigo;
  return (
    <section id="contato" className="contato">
      <div className="miolo">
        <Surge>
          <h2>{t.contato.titulo}</h2>
          <p>{t.contato.texto}</p>
          <div className="botoes">
            <a className="btn luz" href={zap(t.zap)} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden /> {t.contato.zap}
            </a>
            {children && <button type="button" className="btn vazado" aria-expanded={agendando} aria-controls="agendar" onClick={() => setAgendando(!agendando)}>{t.agenda.chamada}</button>}
            <a className="btn vazado" href={`mailto:${EMAIL}`}>{t.contato.email}</a>
          </div>
          <div className="expediente">
            <h3><Clock size={18} aria-hidden /> {t.contato.horario.titulo} <small>{t.agenda.fuso}</small></h3>
            <ul>{descreveExpediente(codigo, t.contato.horario).map((linha) => <li key={linha}>{linha}</li>)}</ul>
          </div>
        </Surge>
        {children && <div id="agendar" className="contato-agenda" hidden={!agendando}>{children}</div>}
      </div>
      <footer className="rodape">
        <nav className="miolo rodape-areas" aria-label={t.areas.titulo}>
          <b aria-hidden="true">{t.areas.titulo}</b>
          {PUBLICOS.map((id) => <Link key={id} to={para(`/para-${id}`)}>{t.publicos[id].nome}</Link>)}
        </nav>
        <div className="miolo">
          <span className="cafe">
            <svg viewBox="0 0 40 44" aria-hidden="true">
              {[12, 19, 26].map((x, i) => <path key={x} className="fumaca" d={`M${x} 18c-4-5 4-8 0-14`} style={{ animationDelay: `${i * 0.7}s` }} />)}
              <path className="xicara" d="M5 22h27v10q0 9-9 9h-9q-9 0-9-9ZM32 25q7 0 7 6t-8 6" />
            </svg>
            {t.contato.cafe}
          </span>
          <Apoiar />
          <Idiomas />
          <span>© {new Date().getFullYear()}</span>
        </div>
      </footer>
    </section>
  );
}

// O botão de feedback (FeedbackWidget) está fora do site por enquanto, a pedido do Wallace.
export function Flutuantes() {
  const { t } = useIdioma();
  return (
    <>
      <aside aria-label={t.contato.flutuante}>
        <a className="whatsapp-float" href={zap(t.zap)} target="_blank" rel="noopener noreferrer" aria-label={t.contato.flutuante}>
          <MessageCircle size={28} aria-hidden />
        </a>
      </aside>
      <CookieBanner />
    </>
  );
}
