import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, MessageCircle, Plus } from 'lucide-react';
import foto from '../assets/wallace.webp';
import fotoP from '../assets/wallace-420.webp';
import { PedidoDeHorario } from '../components/Agenda';
import Agente from '../components/Agente';
import PC from '../components/PC';
import { useAberto } from '../lib/carga';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import { NOME, conjunto, topicos, zap } from '../dados';
import { useIdioma } from '../idiomas';
import type { Textos } from '../idiomas/pt';
import { useCabeca } from '../lib/cabeca';
import { useRolagem } from '../lib/rolagem';
import { trackSectionView, trackVisit } from '../services/analytics';

function saudacao(t: Textos['entrada'], h = new Date().getHours()) {
  if (h >= 5 && h < 12) return t.manha;
  return h >= 12 && h < 18 ? t.tarde : t.noite;
}

const sobe = (atraso: number, aberto: boolean) => ({
  initial: { y: '105%' },
  animate: { y: aberto ? 0 : '105%' },
  transition: { duration: 0.9, delay: atraso, ease: [0.16, 1, 0.3, 1] },
});

function Entrada() {
  const aberto = useAberto();
  const { t: { entrada, zap: oi }, para } = useIdioma();
  return (
    <section className="entrada">
      <div className="miolo entrada-grade">
        <div className="entrada-texto">
          <motion.p className="quem" initial={{ opacity: 0 }} animate={{ opacity: aberto ? 1 : 0 }} transition={{ duration: 0.7 }}>{NOME}, <b>{entrada.cargo}</b></motion.p>
          <h1>
            <span className="linha-h"><motion.span className="cor" {...sobe(0.05, aberto)}>{saudacao(entrada)}</motion.span></span>
            {entrada.titulo.map((linha, i) => (
              <span key={i} className="linha-h"><motion.span {...sobe(0.15 + i * 0.1, aberto)}>{linha}</motion.span></span>
            ))}
          </h1>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: aberto ? 1 : 0 }} transition={{ delay: 0.75, duration: 0.7 }}>
            <p className="grande">{entrada.texto}</p>
            <div className="botoes">
              <a className="btn luz" href={zap(oi)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden /> {entrada.zap}</a>
              <Link className="btn vazado" to={para('/casos')}>{entrada.casos}</Link>
            </div>
          </motion.div>
        </div>
        <PC />
      </div>
    </section>
  );
}

// Os casos de IA aparecem na página inicial, com uma demonstração que anda sozinha.
function IaNaPratica() {
  const { t: { ia, topicos: { ia: { casos } } }, para } = useIdioma();
  return (
    <section id="ia-na-pratica" className="ia">
      <div className="miolo">
        <Surge><h2>{ia.titulo}</h2></Surge>
        <div className="ia-grade">
          <div className="ia-casos">
            {casos.map((c, i) => (
              <Surge key={i}><h3>{c.nome}</h3><p>{c.feito}</p></Surge>
            ))}
            <Link className="btn luz" to={para('/casos#ia')}>{ia.testar} <ArrowRight size={19} aria-hidden /></Link>
          </div>
          <Agente />
        </div>
      </div>
    </section>
  );
}

function Solucoes() {
  const { solucoes } = useIdioma().t;
  return (
    <section id="solucoes" className="solucoes">
      <div className="miolo">
        <Surge><h2>{solucoes.titulo}</h2></Surge>
        <div className="sol-lista">
          {solucoes.itens.map((s, i) => (
            <Surge key={i} className="sol-item">
              <h3>{s.titulo}</h3>
              <div>
                <p>{s.texto}</p>
                <p className="exemplo">{s.exemplo}</p>
                <a className="sol-link" href={zap(s.zap)} target="_blank" rel="noopener noreferrer">{s.chamada} <ArrowRight size={18} aria-hidden /></a>
              </div>
            </Surge>
          ))}
        </div>
      </div>
    </section>
  );
}

function Caminho() {
  const { passos } = useIdioma().t;
  return (
    <section className="caminho">
      <div className="miolo">
        <Surge><h2>{passos.titulo}</h2></Surge>
        <ol className="passos">
          {passos.itens.map((p, i) => (
            <Surge key={i} como="li" atraso={i * 0.12} className="passo">
              <b aria-hidden="true">{i + 1}</b><h3>{p.titulo}</h3><p>{p.texto}</p>
            </Surge>
          ))}
        </ol>
      </div>
    </section>
  );
}

function CasosResumo() {
  const { t, para } = useIdioma();
  const lista = topicos(t);
  const u2 = lista.find((x) => x.id === 'ferramentas')!.casos[0];
  const trilha = lista.find((x) => x.id === 'educacao')!.casos[0];
  return (
    <section id="projetos" className="resumo">
      <div className="miolo">
        <Surge className="resumo-topo">
          <h2>{t.casos.titulo}</h2>
          <p>{t.resumo.texto}</p>
        </Surge>
        <div className="vitrine">
          {([[u2, 'ferramentas', t.resumo.planilha], [trilha, 'educacao', t.resumo.trilha]] as const).map(([c, id, frase]) => (
            <Surge key={c.nome}>
              <Link to={para(`/casos#${id}`)} className="vitrine-item">
                <span className="tela"><img src={c.imagem} srcSet={conjunto(c)} sizes="(max-width: 900px) 92vw, 560px" alt={c.alt} loading="lazy" width="1280" height="800" /></span>
                <strong>{c.nome}</strong><span>{frase}</span>
              </Link>
            </Surge>
          ))}
        </div>
        <Link className="btn luz" to={para('/casos')}>{t.resumo.todos}</Link>
      </div>
    </section>
  );
}

// "Jai su" (ใจสู้) é usado sozinho, como expressão do muay thai: jai é coração, su é lutar. Fecha a história, em vez de ter uma seção só dele.
function Historia() {
  const { historia, garra } = useIdioma().t;
  return (
    <section id="experiencia" className="historia">
      <div className="miolo historia-grade">
        <Surge><img className="retrato" src={foto} srcSet={`${fotoP} 420w, ${foto} 840w`} sizes="(max-width: 700px) 180px, 320px" alt={historia.foto} loading="lazy" width="840" height="1118" /></Surge>
        <Surge>
          <h2>{historia.titulo}</h2>
          <p className="grande">{historia.texto}</p>
          {historia.carreira.map((c) => (
            <Surge key={c.onde} className="emprego">
              <h3>{c.onde}</h3>
              <p className="cargo"><b>{c.papel}</b> <span>{c.quando}</span></p>
              <p>{c.texto}</p>
              <ul>{c.itens.map((x) => <li key={x.nome}><b>{x.nome} <small>({x.comum})</small></b><span>{x.texto}</span></li>)}</ul>
            </Surge>
          ))}
          <details className="curriculo">
            <summary>{historia.curriculo}<Plus size={22} aria-hidden /></summary>
            <div className="linha">
              {historia.formacao.map((h) => (
                <div key={h.papel} className="linha-item">
                  {h.quando && <span className="quando">{h.quando}</span>}
                  <h4>{h.papel}</h4>
                  <p className="onde">{h.onde}</p>
                  {h.texto && <p>{h.texto}</p>}
                </div>
              ))}
            </div>
          </details>
          <div className="garra">
            <span className="tailandes" lang="th" aria-hidden="true">ใจสู้</span>
            <div><h3>{garra.titulo}</h3><p><b>Jai su</b>{garra.texto}</p></div>
          </div>
        </Surge>
      </div>
    </section>
  );
}

function Duvidas() {
  const { duvidas } = useIdioma().t;
  return (
    <section id="faq" className="duvidas">
      <div className="miolo estreito">
        <Surge><h2>{duvidas.titulo}</h2></Surge>
        {duvidas.itens.map((d, i) => (
          <details key={i} name="duvidas">
            <summary>{d.q}<Plus size={22} aria-hidden /></summary>
            <p>{d.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const { seo } = useIdioma().t;
  useRolagem();
  useCabeca(seo.titulo, seo.descricao);
  useEffect(() => {
    trackVisit();
    const observador = new IntersectionObserver(
      (itens) => itens.forEach((i) => i.isIntersecting && trackSectionView(i.target.id)),
      { threshold: 0.15 },
    );
    document.querySelectorAll('section[id]').forEach((s) => observador.observe(s));
    return () => observador.disconnect();
  }, []);
  return (
    <>
      <Topo />
      <main id="conteudo" tabIndex={-1}>
        <Entrada />
        <Solucoes />
        <IaNaPratica />
        <CasosResumo />
        <Historia />
        <Duvidas />
        <Caminho />
        <Contato><PedidoDeHorario /></Contato>
      </main>
      <Flutuantes />
    </>
  );
}
