import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, MessageCircle, Plus } from 'lucide-react';
import foto from '../assets/wallace.webp';
import Agenda from '../components/Agenda';
import Agente from '../components/Agente';
import Calculadora from '../components/Calculadora';
import PC from '../components/PC';
import { useAberto } from '../lib/carga';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import { NOME, PUBLICOS, topicos, zap } from '../dados';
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

// Digita tecla por tecla, no ritmo irregular de uma pessoa: pausa maior no fim das frases.
function pausa(tecla: string) {
  if ('.!?'.includes(tecla)) return 320;
  if (tecla === ',') return 170;
  return 16 + Math.random() * 38;
}

function Digitado({ texto }: { texto: string }) {
  const linha = useRef<HTMLParagraphElement>(null);
  const naTela = useInView(linha, { once: true, amount: 0.3 });
  const quieto = useReducedMotion();
  const [n, setN] = useState(0);
  const digitadas = quieto ? texto.length : n;
  const acabou = digitadas >= texto.length;

  useEffect(() => {
    if (!naTela || acabou) return undefined;
    const t = setTimeout(() => setN(n + 1), n === 0 ? 350 : pausa(texto[n - 1]));
    return () => clearTimeout(t);
  }, [naTela, acabou, n, texto]);

  // O que falta já ocupa o lugar, invisível, para as linhas não pularem. O leitor de tela recebe a frase inteira de uma vez.
  return (
    <motion.p ref={linha} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <span className="so-leitor">{texto}</span>
      <span aria-hidden="true">
        {texto.slice(0, digitadas)}
        <span className="ponta"><i className={acabou ? 'cursor' : 'cursor teclando'} /></span>
        <span className="falta">{texto.slice(digitadas)}</span>
      </span>
    </motion.p>
  );
}

function Cenas() {
  const { cenas } = useIdioma().t;
  const [id, setId] = useState(0);
  const [depois, setDepois] = useState(false);
  const painel = useRef<HTMLDivElement>(null);
  const cena = cenas.itens[id];
  const escolhe = (novo: number) => {
    setId(novo);
    setDepois(false);
    // No celular o painel fica abaixo da lista.
    if (window.matchMedia('(max-width: 800px)').matches) painel.current?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <section id="cenas" className="cenas">
      <div className="miolo">
        <Surge><h2>{cenas.titulo}</h2></Surge>
        <div className="cenas-grade">
          <div className="cenas-lista" role="group" aria-label={cenas.grupo}>
            {cenas.itens.map((c, i) => (
              <button key={i} type="button" aria-pressed={i === id} onClick={() => escolhe(i)}>
                {i === id && <motion.span layoutId="cena" className="cena-luz" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
                {c.fala}
              </button>
            ))}
          </div>
          <div ref={painel} className={depois ? 'terminal depois' : 'terminal'}>
            <div className="chave" role="group" aria-label={cenas.comparar}>
              {([[cenas.hoje, false], [cenas.depois, true]] as const).map(([nome, v]) => (
                <button key={nome} type="button" aria-pressed={depois === v} onClick={() => setDepois(v)}>{nome}</button>
              ))}
            </div>
            <span className="carga" aria-hidden="true"><i key={`${id}${depois}`} /></span>
            <div className="terminal-texto" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}><Digitado key={`${id}${depois}`} texto={depois ? cena.depois : cena.hoje} /></AnimatePresence>
            </div>
            {depois ? (
              <a className="btn luz" href={zap(cena.zap)} target="_blank" rel="noopener noreferrer">{cenas.falar} <ArrowRight size={19} aria-hidden /></a>
            ) : (
              <button className="btn luz" type="button" onClick={() => setDepois(true)}>{cenas.ver} <ArrowRight size={19} aria-hidden /></button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// Os casos de IA aparecem cedo na página, com uma demonstração que anda sozinha.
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
  const { solucoes, passos } = useIdioma().t;
  return (
    <>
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
    <section className="caminho">
      <div className="miolo">
        <Surge><h2>{passos.titulo}</h2></Surge>
        <ol className="passos">
          {passos.itens.map((p, i) => (
            <Surge key={i} atraso={i * 0.12} className="passo">
              <li><b aria-hidden="true">{i + 1}</b><h3>{p.titulo}</h3><p>{p.texto}</p></li>
            </Surge>
          ))}
        </ol>
      </div>
    </section>
    </>
  );
}

// Uma página para cada público, com o que mais ajuda em cada área.
function Areas() {
  const { t, para } = useIdioma();
  return (
    <section id="areas" className="areas">
      <div className="miolo">
        <Surge className="resumo-topo"><h2>{t.areas.titulo}</h2><p>{t.areas.texto}</p></Surge>
        <ul className="indice">
          {PUBLICOS.map((id) => (
            <li key={id}>
              <Link to={para(`/para-${id}`)}><strong>{t.publicos[id].nome}</strong><span>{t.publicos[id].resumo}</span><ArrowRight size={22} aria-hidden /></Link>
            </li>
          ))}
        </ul>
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
                <span className="tela"><img src={c.imagem} alt={c.alt} loading="lazy" width="1280" height="800" /></span>
                <strong>{c.nome}</strong><span>{frase}</span>
              </Link>
            </Surge>
          ))}
        </div>
        <ul className="indice">
          {lista.map((x) => (
            <li key={x.id}>
              <Link to={para(`/casos#${x.id}`)}>
                <strong>{x.nome}</strong>
                <span>{x.casos.map((c) => c.nome).join(', ')}</span>
                <ArrowRight size={22} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <Link className="btn luz" to={para('/casos')}>{t.resumo.todos}</Link>
      </div>
    </section>
  );
}

// "Jai su" (ใจสู้) é usado sozinho, como expressão do muay thai: jai é coração, su é lutar.
function Garra() {
  const { garra } = useIdioma().t;
  return (
    <section id="garra" className="garra">
      <div className="miolo">
        <Surge>
          <p className="tailandes" lang="th">ใจสู้</p>
          <h2>{garra.titulo}</h2>
          <p className="grande"><b>Jai su</b>{garra.texto}</p>
        </Surge>
      </div>
    </section>
  );
}

function Historia() {
  const { historia } = useIdioma().t;
  return (
    <section id="experiencia" className="historia">
      <div className="miolo historia-grade">
        <Surge><h2>{historia.titulo}</h2><p className="grande">{historia.texto}</p><img className="retrato" src={foto} alt={historia.foto} loading="lazy" width="840" height="1118" /></Surge>
        <div className="historia-partes">
          {historia.partes.map((parte, i) => (
            <div key={i}>
              <h3 className="historia-titulo">{parte.titulo}</h3>
              <div className="linha">
                {parte.marcos.map((h, n) => (
                  <Surge key={n} className="linha-item">
                    {h.quando && <span className="quando">{h.quando}</span>}
                    <h4>{h.papel}</h4>
                    <p className="onde">{h.onde}</p>
                    {h.texto && <p>{h.texto}</p>}
                  </Surge>
                ))}
              </div>
            </div>
          ))}
        </div>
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
      <main id="conteudo">
        <Entrada />
        <Cenas />
        <Calculadora />
        <IaNaPratica />
        <Solucoes />
        <Areas />
        <CasosResumo />
        <Garra />
        <Historia />
        <Duvidas />
        <Agenda />
        <Contato />
      </main>
      <Flutuantes />
    </>
  );
}
