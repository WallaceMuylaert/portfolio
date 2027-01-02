import { useEffect, useRef, useState } from 'react';
import { useInView, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle, Plus } from 'lucide-react';
import foto from '../assets/wallace.webp';
import fotoP from '../assets/wallace-420.webp';
import { PedidoDeHorario } from '../components/Agenda';
import Agente from '../components/Agente';
import PC from '../components/PC';
import TituloDigitado, { useTituloPronto } from '../components/TituloDigitado';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import { NOME, conjunto, topicos, zap } from '../dados';
import { useIdioma } from '../idiomas';
import { useCabeca } from '../lib/cabeca';
import { useRolagem } from '../lib/rolagem';
import { trackSectionView, trackVisit } from '../services/analytics';

// O topo já está pronto por baixo da tela de abertura; quando ela sai, só o título entra digitando.
function Entrada() {
  const { t: { entrada, zap: oi }, para } = useIdioma();
  return (
    <section className="entrada">
      <div className="miolo entrada-grade">
        <div className="entrada-texto">
          <p className="quem">{NOME}, <b>{entrada.cargo}</b></p>
          <TituloDigitado entrada={entrada} />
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
// Um terminal que digita, tecla por tecla, o que eu resolvo para o cliente, e termina no convite para conversar.
// O texto que falta já ocupa o lugar, invisível, para nada pular; o leitor de tela recebe tudo de uma vez.
const pausa = (c: string) => ('.?!'.includes(c) ? 320 : c === ',' ? 170 : 10 + Math.random() * 22);
const FIM_DA_LINHA = 380;

function Terminal() {
  const { t: { terminal: t, zap: oi } } = useIdioma();
  const caixa = useRef<HTMLDivElement>(null);
  // Só começa depois que o título do topo terminou de digitar: uma digitação por vez na tela.
  const visto = useInView(caixa, { once: true, amount: 0.4 });
  const naTela = useTituloPronto() && visto;
  const quieto = useReducedMotion();
  const linhas = [t.pergunta, ...t.linhas, t.convite];
  const total = linhas.reduce((s, l) => s + l.length, 0);
  const [n, setN] = useState(0);
  const digitadas = quieto ? total : n;
  const acabou = digitadas >= total;

  useEffect(() => {
    if (!naTela || acabou) return undefined;
    let resto = n, l = 0;
    while (resto >= linhas[l].length) resto -= linhas[l++].length;
    const espera = n === 0 ? 400 : resto === 0 ? FIM_DA_LINHA : pausa(linhas[l][resto - 1]);
    const id = setTimeout(() => setN(n + 1), espera);
    return () => clearTimeout(id);
  }, [naTela, acabou, n]); // eslint-disable-line react-hooks/exhaustive-deps

  let antes = 0;
  // Cada linha traz o seu sinal (> ou ✓), que só aparece quando ela começa a ser digitada.
  const parte = (linha: string, sinal: string) => {
    const comecou = digitadas > antes || (digitadas === antes && (n > 0 || quieto || antes === 0));
    const k = Math.max(0, Math.min(linha.length, digitadas - antes));
    const aqui = !acabou && digitadas >= antes && digitadas < antes + linha.length + (antes + linha.length === total ? 1 : 0);
    antes += linha.length;
    return (
      <>
        <b className={comecou ? undefined : 'falta'}>{sinal}</b>
        {linha.slice(0, k)}
        {(aqui || (acabou && antes === total)) && <span className="ponta"><i className={acabou ? 'cursor' : 'cursor teclando'} /></span>}
        <span className="falta">{linha.slice(k)}</span>
      </>
    );
  };

  return (
    <section id="atendimento" className="terminal-sec" aria-labelledby="terminal-titulo">
      <div className="miolo">
        <Surge><h2 id="terminal-titulo">{t.titulo}</h2></Surge>
        <div ref={caixa} className="terminal">
          <div className="terminal-barra" aria-hidden="true"><i /><i /><i /><span>{t.janela}</span></div>
          <div className="terminal-corpo">
            <p className="so-leitor">{t.pergunta}</p>
            <ul className="so-leitor">{t.linhas.map((l) => <li key={l}>{l}</li>)}</ul>
            <div aria-hidden="true">
              <p className="pede">{parte(t.pergunta, '>')}</p>
              {t.linhas.map((l) => <p key={l} className="feito">{parte(l, '✓')}</p>)}
            </div>
            <a className="terminal-convite" href={zap(oi)} target="_blank" rel="noopener noreferrer" aria-label={t.convite}>
              <span aria-hidden="true">{parte(t.convite, '>')}</span>
            </a>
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
  // Em três colunas, 4 ou 7 casos deixariam um sozinho na última linha: aí a vitrine usa duas colunas.
  const duas = comTela.length > 3 && comTela.length % 3 === 1;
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
        <div className={duas ? 'vitrine duas' : 'vitrine'}>
          {comTela.map((c) => (
            <Surge key={c.nome} className="vitrine-item">
              {imagem(c, `(max-width: 760px) 92vw, (max-width: 1100px) 46vw, ${duas ? 560 : 360}px`)}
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
        <Terminal />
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
