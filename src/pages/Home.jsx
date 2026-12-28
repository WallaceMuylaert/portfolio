import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, MessageCircle, Plus } from 'lucide-react';
import foto from '../assets/wallace.webp';
import Computador from '../components/Computador';
import Ventoinha from '../components/Ventoinha';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import { CENAS, DUVIDAS, HISTORIA, PASSOS, SOLUCOES, TOPICOS, zap } from '../dados';
import { useRolagem } from '../lib/rolagem';
import { trackSectionView, trackVisit } from '../services/analytics';

function saudacao(h = new Date().getHours()) {
  if (h >= 5 && h < 12) return 'Bom dia!';
  return h >= 12 && h < 18 ? 'Boa tarde!' : 'Boa noite!';
}

function Entrada() {
  return (
    <section className="entrada">
      <div className="miolo entrada-grade">
        <div className="entrada-texto">
          <h1><span>{saudacao()}</span> Seu trabalho pode rodar mais leve.</h1>
          <p className="grande">
            Eu sou o Wallace. Faço programas que tiram o trabalho repetido das suas costas, e explico tudo sem complicar.
          </p>
          <div className="botoes">
            <a className="btn sol" href={zap()} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden /> Conversar no WhatsApp
            </a>
            <Link className="btn claro" to="/casos">Ver o que já fiz</Link>
          </div>
        </div>
        <Computador />
      </div>
    </section>
  );
}

function Cenas() {
  const [id, setId] = useState(CENAS[0].id);
  const [depois, setDepois] = useState(false);
  const painel = useRef(null);
  const cena = CENAS.find((c) => c.id === id);
  const escolhe = (novo) => {
    setId(novo);
    setDepois(false);
    // No celular o painel fica abaixo da lista.
    if (window.matchMedia('(max-width: 800px)').matches) painel.current.scrollIntoView({ block: 'nearest' });
  };
  return (
    <section id="cenas" className="cenas">
      <div className="miolo">
        <Surge><h2>Alguma destas cenas é a sua?</h2></Surge>
        <div className="cenas-grade">
          <div className="cenas-lista" role="group" aria-label="Situações do dia a dia">
            {CENAS.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === id} onClick={() => escolhe(c.id)}>
                {c.fala}
              </button>
            ))}
          </div>
          <div ref={painel} className={depois ? 'cena-painel depois' : 'cena-painel'}>
            <div className="estado" aria-hidden="true">
              <Ventoinha ritmo={depois ? 0.35 : 3} />
              <span><i />{depois ? 'Rodando tranquilo' : 'No limite'}</span>
            </div>
            <div className="chave" role="group" aria-label="Comparar">
              {[['Hoje', false], ['Depois', true]].map(([nome, v]) => (
                <button key={nome} type="button" aria-pressed={depois === v} onClick={() => setDepois(v)}>
                  {depois === v && <motion.span layoutId="chave" className="chave-fundo" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <b>{nome}</b>
                </button>
              ))}
            </div>
            <div className="cena-texto" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p key={id + depois} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.22 }}>
                  {depois ? cena.depois : cena.hoje}
                </motion.p>
              </AnimatePresence>
            </div>
            {depois ? (
              <a className="btn tinta" href={zap(cena.zap)} target="_blank" rel="noopener noreferrer">Quero falar sobre isso <ArrowRight size={19} aria-hidden /></a>
            ) : (
              <button className="btn tinta" type="button" onClick={() => setDepois(true)}>Ver como pode ficar <ArrowRight size={19} aria-hidden /></button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Solucoes() {
  return (
    <>
    <section id="solucoes" className="solucoes">
      <div className="miolo">
        <Surge><h2>Como posso ajudar</h2></Surge>
        <div className="sol-lista">
          {SOLUCOES.map((s) => (
            <Surge key={s.titulo} className="sol-item">
              <span className="leds" aria-hidden="true"><i /><i /><i /></span>
              <h3>{s.titulo}</h3>
              <div><p>{s.texto}</p><p className="exemplo">{s.exemplo}</p></div>
            </Surge>
          ))}
        </div>
        </div>
      </section>
    <section className="caminho">
      <div className="miolo">
        <Surge><h2>Da conversa ao sistema pronto</h2></Surge>
        <ol className="passos">
          {PASSOS.map((p, i) => (
            <Surge key={p.titulo} atraso={i * 0.12} className="passo">
              <li><b aria-hidden="true">{i + 1}</b><h3>{p.titulo}</h3><p>{p.texto}</p></li>
            </Surge>
          ))}
        </ol>
      </div>
    </section>
    </>
  );
}

function CasosResumo() {
  const u2 = TOPICOS.find((t) => t.id === 'ferramentas').casos[0];
  const trilha = TOPICOS.find((t) => t.id === 'educacao').casos[0];
  return (
    <section id="projetos" className="resumo">
      <div className="miolo">
        <Surge className="resumo-topo">
          <h2>Casos de sucesso</h2>
          <p>Separei por assunto. Em alguns você pode mexer ali mesmo.</p>
        </Surge>
        <div className="vitrine">
          {[[u2, 'ferramentas', 'Uma planilha completa que abre dentro de qualquer site.'], [trilha, 'educacao', 'Um jogo para estudar para concurso, cada um no seu ritmo.']].map(([c, id, frase]) => (
            <Surge key={c.nome}>
              <Link to={`/casos#${id}`} className="vitrine-item">
                <span className="tela"><img src={c.imagem} alt={c.alt} loading="lazy" width="1280" height="800" /></span>
                <strong>{c.nome}</strong><span>{frase}</span>
              </Link>
            </Surge>
          ))}
        </div>
        <ul className="indice">
          {TOPICOS.map((t) => (
            <li key={t.id}>
              <Link to={`/casos#${t.id}`}>
                <strong>{t.nome}</strong>
                <span>{t.casos.map((c) => c.nome).join(', ')}</span>
                <ArrowRight size={22} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <Link className="btn tinta" to="/casos">Abrir todos os casos</Link>
      </div>
    </section>
  );
}

// "Jai su" vem do muay thai: coração que luta.
function Garra() {
  return (
    <section id="garra" className="garra">
      <div className="miolo">
        <Surge>
          <p className="tailandes" lang="th">ใจสู้</p>
          <h2>O sistema pode cair. Quem tem jai su levanta.</h2>
          <p className="grande"><b>Jai su</b> quer dizer “coração que luta”, em tailandês. É assim que eu encaro um problema difícil: respiro, estudo e volto para o próximo round.</p>
        </Surge>
      </div>
      <svg className="pulso" viewBox="0 0 1200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M0 70H210l14-18 14 18h22l12 14 22-78 22 104 16-40h26l18-22 18 22H610l14-18 14 18h22l12 14 22-78 22 104 16-40h26l18-22 18 22H1200" />
        <path className="onda" d="M0 70H210l14-18 14 18h22l12 14 22-78 22 104 16-40h26l18-22 18 22H610l14-18 14 18h22l12 14 22-78 22 104 16-40h26l18-22 18 22H1200" />
      </svg>
    </section>
  );
}

function Historia() {
  return (
    <section id="experiencia" className="historia">
      <div className="miolo historia-grade">
        <Surge><h2>Minha história</h2><p className="grande">Comecei como estagiário, na PGE-RJ. Continuo lá, agora ajudando a mudar como o trabalho é feito.</p><img className="retrato" src={foto} alt="Wallace Barbosa sorrindo" loading="lazy" width="840" height="1118" /></Surge>
        <div className="linha">
          {HISTORIA.map((h) => (
            <Surge key={h.onde} className="linha-item">
              <span className="quando">{h.quando}</span>
              <h3>{h.papel}</h3>
              <p className="onde">{h.onde}</p>
              <p>{h.texto}</p>
            </Surge>
          ))}
        </div>
      </div>
    </section>
  );
}

function Duvidas() {
  return (
    <section id="faq" className="duvidas">
      <div className="miolo estreito">
        <Surge><h2>Pode perguntar</h2></Surge>
        {DUVIDAS.map((d) => (
          <details key={d.q} name="duvidas">
            <summary>{d.q}<Plus size={22} aria-hidden /></summary>
            <p>{d.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  useRolagem();
  useEffect(() => {
    document.title = 'Wallace Barbosa | Soluções Digitais & IA';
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
        <Solucoes />
        <CasosResumo />
        <Garra />
        <Historia />
        <Duvidas />
        <Contato />
      </main>
      <Flutuantes />
    </>
  );
}
