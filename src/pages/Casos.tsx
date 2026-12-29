import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import Agente from '../components/Agente';
import Classificador from '../components/Classificador';
import Cuidado from '../components/Cuidado';
import perto from '../assets/pc-perto.webp';
import { TOPICOS, type Caso as TipoCaso, type Topico } from '../dados';
import { useRolagem } from '../lib/rolagem';
import { trackSectionView, trackVisit } from '../services/analytics';

const DEMOS = { classificador: Classificador, agente: Agente, manutencao: Cuidado };

function Caso({ caso }: { caso: TipoCaso }) {
  const Demo = caso.demo && DEMOS[caso.demo];
  return (
    <Surge className={`caso${caso.imagem ? ' com-imagem' : ''}${Demo ? ' com-demo' : ''}`}>
      <div className="caso-texto">
        <h3>{caso.nome}{caso.selo && <span className="selo">{caso.selo}</span>}</h3>
        <dl>
          <div><dt>O problema</dt><dd>{caso.dor}</dd></div>
          <div><dt>O que eu fiz</dt><dd>{caso.feito}</dd></div>
        </dl>
        {caso.tecnico && <details className="tecnico"><summary>Para quem é da área</summary><p>{caso.tecnico}</p></details>}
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
      {caso.imagem && <div className="tela"><img src={caso.imagem} alt={caso.alt} loading="lazy" width="1280" height="800" /></div>}
      {Demo && <Demo />}
      {caso.telas && (
        <div className="telas">
          <h4>O sistema de verdade</h4>
          {caso.telas.map((t) => (
            <figure key={t.imagem}>
              <img src={t.imagem} alt={t.alt} loading="lazy" width={t.largura} height={t.altura} />
              <figcaption>{t.legenda}</figcaption>
            </figure>
          ))}
          <p>Telas do meu assistente, com dados e respostas de exemplo.</p>
        </div>
      )}
    </Surge>
  );
}

export default function Casos() {
  const [filtro, setFiltro] = useState('todos');
  useRolagem();
  useEffect(() => {
    document.title = 'Casos de sucesso | Wallace Barbosa';
    trackVisit();
    trackSectionView('casos');
  }, []);
  const vistos = TOPICOS.filter((t) => filtro === 'todos' || t.id === filtro);
  return (
    <>
      <Topo />
      <main id="conteudo" className="casos">
        <section className="casos-capa">
          <img src={perto} alt="" width="1600" height="800" />
          <div className="miolo">
            <h1>Casos de sucesso</h1>
            <p className="grande">Cada projeto começou com um incômodo de alguém. Escolha um assunto e, quando puder, mexa à vontade.</p>
          </div>
        </section>
        <div className="filtro">
          <div className="miolo fichas" role="group" aria-label="Filtrar por assunto">
            {([{ id: 'todos', nome: 'Todos' }, ...TOPICOS] as Pick<Topico, 'id' | 'nome' | 'curto'>[]).map((t) => (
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
                {t.casos.map((c) => <Caso key={c.nome} caso={c} />)}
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
