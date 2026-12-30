import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle } from 'lucide-react';
import Agenda from '../components/Agenda';
import Calculadora from '../components/Calculadora';
import Depoimento from '../components/Depoimento';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import { CASO_DO_PUBLICO, NICHOS, conjunto, topicos, zap } from '../dados';
import { useIdioma } from '../idiomas';
import type { IdPublico } from '../idiomas/pt';
import { useCabeca } from '../lib/cabeca';
import { useRolagem } from '../lib/rolagem';
import { trackSectionView, trackVisit } from '../services/analytics';

// Página para um público: o que pesa no dia, como fica uma landing page e um projeto da mesma área.
export default function Publico({ id }: { id: IdPublico }) {
  const { t, para } = useIdioma();
  const p = t.publicos[id];
  const [topico, lugar] = CASO_DO_PUBLICO[id] ?? [];
  const caso = topicos(t).find((x) => x.id === topico)?.casos[lugar!];
  useRolagem();
  useCabeca(p.seoTitulo, p.seoDescricao);
  // A página usa a mesma cor que o nicho tem no PC.
  useEffect(() => { document.documentElement.style.setProperty('--luz', NICHOS.find((n) => n.publico === id)!.cor); }, [id]);
  useEffect(() => { trackVisit(); trackSectionView(`para-${id}`); }, [id]);
  return (
    <>
      <Topo />
      <main id="conteudo" tabIndex={-1}>
        <section className="publico-capa">
          <div className="miolo">
            <p className="quem">{p.nome}</p>
            <h1>{p.titulo}</h1>
            <p className="grande">{p.texto}</p>
            <div className="botoes">
              <a className="btn luz" href={zap(p.zap)} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden /> {t.entrada.zap}</a>
              <a className="btn vazado" href="#agendar">{t.agenda.chamada}</a>
            </div>
          </div>
        </section>
        <section className="dores">
          <div className="miolo">
            <Surge><h2>{t.areas.dores}</h2></Surge>
            <div className="sol-lista">
              {p.itens.map((x, i) => <Surge key={i} className="sol-item"><h3>{x.dor}</h3><p className="grande">{x.feito}</p></Surge>)}
            </div>
          </div>
        </section>
        <section className="landing">
          <div className="miolo landing-grade">
            <Surge>
              <h2>{t.areas.pagina}</h2>
              <p className="grande">{p.landing}</p>
              <a className="btn luz" href={zap(t.solucoes.itens[1].zap)} target="_blank" rel="noopener noreferrer">{t.solucoes.itens[1].chamada} <ArrowRight size={19} aria-hidden /></a>
            </Surge>
            <Surge atraso={0.12}>
              <figure>
                <div className="mock" aria-hidden="true">
                  <div className="mock-topo"><b>{p.mock.marca}</b><i /><i /><i /></div>
                  <div className="mock-corpo"><strong>{p.mock.titulo}</strong><span>{p.mock.texto}</span><em>{p.mock.botao}</em></div>
                  <div className="mock-pontos">{p.mock.pontos.map((x) => <span key={x}>{x}<i /><i /></span>)}</div>
                </div>
                <figcaption>{t.areas.exemplo}</figcaption>
              </figure>
            </Surge>
          </div>
        </section>
        {caso && <section className="publico-caso">
          <div className="miolo">
            <Surge>
              <h2>{t.areas.caso}</h2>
              <h3>{caso.nome}{caso.selo && <span className="selo">{caso.selo}</span>}</h3>
              <p className="grande">{caso.feito}</p>
              {caso.imagem && <div className="tela"><img src={caso.imagem} srcSet={conjunto(caso)} sizes="(max-width: 900px) 92vw, 720px" alt={caso.alt} loading="lazy" width="1280" height="800" /></div>}
              {caso.depoimento && <Depoimento {...caso.depoimento} />}
              <Link className="sol-link" to={para(`/casos#${topico}`)}>{t.areas.ver} <ArrowRight size={18} aria-hidden /></Link>
            </Surge>
          </div>
        </section>}
        <Calculadora />
        <Agenda sobre={p.nome} />
        <Contato />
      </main>
      <Flutuantes />
    </>
  );
}
