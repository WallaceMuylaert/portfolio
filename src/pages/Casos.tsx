import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import Agente from '../components/Agente';
import Classificador from '../components/Classificador';
import Depoimento from '../components/Depoimento';
import Cuidado from '../components/Cuidado';
import perto from '../assets/pc-perto.webp';
import pertoClaro from '../assets/pc-perto-claro.webp';
import { conjunto, topicos, type Caso as TipoCaso, type Topico } from '../dados';
import { useIdioma } from '../idiomas';
import { useCabeca } from '../lib/cabeca';
import { useRolagem } from '../lib/rolagem';
import { useClaro } from '../lib/tema';
import { trackSectionView, trackVisit } from '../services/analytics';

const DEMOS = { classificador: Classificador, agente: Agente, manutencao: Cuidado };

function Caso({ caso }: { caso: TipoCaso }) {
  const t = useIdioma().t.casos;
  const Demo = caso.demo && DEMOS[caso.demo];
  return (
    <Surge className={`caso${caso.imagem ? ' com-imagem' : ''}${Demo ? ' com-demo' : ''}`}>
      <div className="caso-texto">
        <h3>{caso.nome}{caso.selo && <span className="selo">{caso.selo}</span>}</h3>
        <dl>
          <div><dt>{t.problema}</dt><dd>{caso.dor}</dd></div>
          <div><dt>{t.feito}</dt><dd>{caso.feito}</dd></div>
        </dl>
        {caso.depoimento && <Depoimento {...caso.depoimento} />}
        {caso.tecnico && <details className="tecnico"><summary>{t.tecnico}</summary><p>{caso.tecnico}</p></details>}
        {caso.links && (
          <p className="caso-links">
            {caso.links.map((l) => (
              <a key={l.url} href={l.url} target={l.url.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer">
                {l.texto} <ArrowUpRight size={18} aria-hidden />
              </a>
            ))}
          </p>
        )}
      </div>
      {caso.imagem && <div className="tela"><img src={caso.imagem} srcSet={conjunto(caso)} sizes="(max-width: 900px) 92vw, 720px" alt={caso.alt} loading="lazy" width="1280" height="800" /></div>}
      {Demo && <Demo />}
      {caso.telas && (
        <div className="telas">
          <h4>{t.telas}</h4>
          {caso.telas.map((x) => (
            <figure key={x.imagem}>
              <img src={x.imagem} alt={x.alt} loading="lazy" width={x.largura} height={x.altura} />
              <figcaption>{x.legenda}</figcaption>
            </figure>
          ))}
          <p>{t.telasNota}</p>
        </div>
      )}
    </Surge>
  );
}

export default function Casos() {
  const [filtro, setFiltro] = useState('todos');
  const { t: textos } = useIdioma();
  const { casos } = textos;
  const claro = useClaro();
  useRolagem();
  useCabeca(textos.seo.casosTitulo, textos.seo.casosDescricao);
  useEffect(() => {
    trackVisit();
    trackSectionView('casos');
  }, []);
  const lista = topicos(textos);
  const vistos = lista.filter((t) => filtro === 'todos' || t.id === filtro);
  return (
    <>
      <Topo />
      <main id="conteudo" tabIndex={-1} className="casos">
        <section className="casos-capa">
          <img src={claro ? pertoClaro : perto} alt="" width="1600" height="800" />
          <div className="miolo">
            <h1>{casos.titulo}</h1>
            <p className="grande">{casos.texto}</p>
          </div>
        </section>
        <div className="filtro">
          <div className="miolo fichas" role="group" aria-label={casos.filtrar}>
            {([{ id: 'todos', nome: casos.todos }, ...lista] as Pick<Topico, 'id' | 'nome' | 'curto'>[]).map((t) => (
              <button key={t.id} type="button" aria-pressed={filtro === t.id} onClick={() => {
                setFiltro(t.id);
                // A barra é fixa: a posição certa é o fim da capa, menos a altura do topo.
                const capa = document.querySelector<HTMLElement>('.casos-capa')!;
                window.scrollTo({ top: capa.offsetTop + capa.offsetHeight - document.querySelector<HTMLElement>('.topo')!.offsetHeight + 1, behavior: 'instant' });
              }}>{t.curto ?? t.nome}</button>
            ))}
          </div>
        </div>
        {vistos.map((t) => (
          <section key={t.id} id={t.id} className={`topico t-${t.id}`}>
            <div className="miolo">
              <Surge className="topico-topo">
                <h2>{t.nome}</h2>
                <p className="grande">{t.chamada}</p>
                {t.texto && <p>{t.texto}</p>}
              </Surge>
              <div className={t.casos.every((c) => !c.imagem && !c.demo) && t.casos.length > 1 ? 'casos-lista par' : 'casos-lista'}>
                {t.casos.map((c, i) => <Caso key={i} caso={c} />)}
              </div>
            </div>
          </section>
        ))}
        <Contato />
      </main>
      <Flutuantes />
    </>
  );
}
