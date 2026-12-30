import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle, Plus } from 'lucide-react';
import foto from '../assets/wallace.webp';
import fotoP from '../assets/wallace-420.webp';
import { PedidoDeHorario } from '../components/Agenda';
import Agente from '../components/Agente';
import PC from '../components/PC';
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

// O topo já está pronto por baixo da tela de abertura: quando ela sai, nada mais entra depois.
function Entrada() {
  const { t: { entrada, zap: oi }, para } = useIdioma();
  return (
    <section className="entrada">
      <div className="miolo entrada-grade">
        <div className="entrada-texto">
          <p className="quem">{NOME}, <b>{entrada.cargo}</b></p>
          <h1>
            <span className="linha-h"><span className="cor">{saudacao(entrada)}</span></span>
            {entrada.titulo.map((linha, i) => (
              <span key={i} className="linha-h"><span>{linha}</span></span>
            ))}
          </h1>
          <div>
            <p className="grande">{entrada.texto}</p>
            <div className="botoes">
              <a className="btn luz" href={zap(oi)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden /> {entrada.zap}</a>
              <Link className="btn vazado" to={para('/casos')}>{entrada.casos}</Link>
            </div>
          </div>
        </div>
        <PC />
      </div>
    </section>
  );
}

// Os casos de IA aparecem na página inicial, com uma demonstração que anda sozinha.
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

// Todos os casos na página inicial, inteiros. O que tem depoimento de cliente abre a lista, em destaque.
function CasosResumo() {
  const { t, para } = useIdioma();
  const lista = topicos(t).flatMap((tp) => tp.casos.map((c) => ({ ...c, topico: tp.id, assunto: tp.curto ?? tp.nome })));
  const comVoz = lista.filter((c) => c.depoimento);
  const comTela = lista.filter((c) => !c.depoimento && c.imagem);
  const outros = lista.filter((c) => !c.depoimento && !c.imagem);
  const imagem = (c: (typeof lista)[number], sizes: string) => (
    <span className="tela"><img src={c.imagem} srcSet={conjunto(c)} sizes={sizes} alt={c.alt} loading="lazy" width="1280" height="800" /></span>
  );
  return (
    <section id="projetos" className="resumo">
      <div className="miolo">
        <Surge className="resumo-topo">
          <h2>{t.casos.titulo}</h2>
          <p>{t.resumo.texto}</p>
        </Surge>
        {comVoz.map((c) => (
          <Surge key={c.nome} className="voz">
            {c.imagem && imagem(c, '(max-width: 900px) 92vw, 520px')}
            <div className="voz-texto">
              <p className="assunto">{t.resumo.voz}</p>
              <figure>
                <blockquote>{c.depoimento!.texto}</blockquote>
                <figcaption><b>{c.depoimento!.nome}</b>{c.depoimento!.papel}</figcaption>
              </figure>
              <h3><Link className="cartao-link" to={para(`/casos#${c.topico}`)}>{c.nome}</Link></h3>
              <p>{c.feito}</p>
            </div>
          </Surge>
        ))}
        <div className="vitrine">
          {comTela.map((c) => (
            <Surge key={c.nome} className="vitrine-item">
              {imagem(c, '(max-width: 760px) 92vw, (max-width: 1100px) 46vw, 360px')}
              <p className="assunto">{c.assunto}</p>
              <h3><Link className="cartao-link" to={para(`/casos#${c.topico}`)}>{c.nome}</Link></h3>
              <p>{c.feito}</p>
            </Surge>
          ))}
        </div>
        <ul className="mais-casos">
          {outros.map((c) => (
            <Surge key={c.nome} como="li">
              <p className="assunto">{c.assunto}</p>
              <h3><Link className="cartao-link" to={para(`/casos#${c.topico}`)}>{c.nome}</Link>{c.selo && <span className="selo">{c.selo}</span>}</h3>
              <p>{c.feito}</p>
              {c.demo && <p className="testar">{t.resumo.testar} <ArrowRight size={17} aria-hidden /></p>}
            </Surge>
          ))}
        </ul>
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
        <Cenas />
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
