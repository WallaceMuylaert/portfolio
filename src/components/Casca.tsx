import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, useScroll, type HTMLMotionProps } from 'framer-motion';
import { Globe, Menu, MessageCircle, Moon, Sun, X } from 'lucide-react';
import CookieBanner from './CookieBanner';
import { EMAIL, NOME, zap } from '../dados';
import { IDIOMAS, monta, useIdioma } from '../idiomas';
import { mudaTema, useClaro } from '../lib/tema';

const LINKS = [
  ['/#ia-na-pratica', 'ia'],
  ['/#solucoes', 'ajudar'],
  ['/casos', 'casos'],
  ['/#experiencia', 'historia'],
] as const;

// Links de verdade, para o Google achar as outras versões. Trocar mantém a pessoa no mesmo ponto da página.
function Idiomas() {
  const { idioma, caminho, t } = useIdioma();
  const { hash } = useLocation();
  return (
    <div className="idiomas" role="group" aria-label={t.topo.idioma}>
      <Globe size={18} aria-hidden />
      {IDIOMAS.map((i) => (
        <Link key={i.id} to={monta(i.id, caminho + hash)} lang={i.codigo} hrefLang={i.codigo} aria-label={i.nome} title={i.nome} aria-current={i.id === idioma || undefined}>{i.id.toUpperCase()}</Link>
      ))}
    </div>
  );
}

function BotaoTema() {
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
          <Idiomas />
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
  const { t } = useIdioma();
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
            <a className="btn vazado" href={`mailto:${EMAIL}`}>{t.contato.email}</a>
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
            {t.contato.cafe}
          </span>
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
      <a className="whatsapp-float" href={zap(t.zap)} target="_blank" rel="noopener noreferrer" aria-label={t.contato.flutuante}>
        <MessageCircle size={28} aria-hidden />
      </a>
      <CookieBanner />
    </>
  );
}
