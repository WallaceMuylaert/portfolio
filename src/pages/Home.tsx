import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight, MessageCircle, Plus } from 'lucide-react';
import foto from '../assets/wallace.webp';
import Agente from '../components/Agente';
import PC from '../components/PC';
import { useAberto } from '../lib/carga';
import { Contato, Flutuantes, Surge, Topo } from '../components/Casca';
import { CENAS, DUVIDAS, HISTORIA, PASSOS, SOLUCOES, TOPICOS, zap } from '../dados';
import { useRolagem } from '../lib/rolagem';
import { trackSectionView, trackVisit } from '../services/analytics';

function saudacao(h = new Date().getHours()) {
  if (h >= 5 && h < 12) return 'Bom dia!';
  return h >= 12 && h < 18 ? 'Boa tarde!' : 'Boa noite!';
}

const sobe = (atraso: number, aberto: boolean) => ({
  initial: { y: '105%' },
  animate: { y: aberto ? 0 : '105%' },
  transition: { duration: 0.9, delay: atraso, ease: [0.16, 1, 0.3, 1] },
});

function Entrada() {
  const aberto = useAberto();
  return (
    <section className="entrada">
      <div className="miolo entrada-grade">
        <div className="entrada-texto">
          <motion.p className="quem" initial={{ opacity: 0 }} animate={{ opacity: aberto ? 1 : 0 }} transition={{ duration: 0.7 }}>Wallace Barbosa, <b>analista de sistemas</b></motion.p>
          <h1>
            <span className="linha-h"><motion.span className="cor" {...sobe(0.05, aberto)}>{saudacao()}</motion.span></span>
            <span className="linha-h"><motion.span {...sobe(0.15, aberto)}>Seu trabalho</motion.span></span>
            <span className="linha-h"><motion.span {...sobe(0.25, aberto)}>pode ser</motion.span></span>
            <span className="linha-h"><motion.span {...sobe(0.35, aberto)}>mais leve.</motion.span></span>
          </h1>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: aberto ? 1 : 0 }} transition={{ delay: 0.75, duration: 0.7 }}>
            <p className="grande">Crio sistemas, facilito a sua rotina e dou mentoria para o seu sistema aproveitar as novas tecnologias.</p>
            <div className="botoes">
              <a className="btn luz" href={zap()} target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden /> Conversar no WhatsApp</a>
              <Link className="btn vazado" to="/casos">Ver o que já fiz</Link>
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
  const [id, setId] = useState(CENAS[0].id);
  const [depois, setDepois] = useState(false);
  const painel = useRef<HTMLDivElement>(null);
  const cena = CENAS.find((c) => c.id === id)!;
  const escolhe = (novo: string) => {
    setId(novo);
    setDepois(false);
    // No celular o painel fica abaixo da lista.
    if (window.matchMedia('(max-width: 800px)').matches) painel.current?.scrollIntoView({ block: 'nearest' });
  };
  return (
    <section id="cenas" className="cenas">
      <div className="miolo">
        <Surge><h2>Alguma destas cenas é a sua?</h2></Surge>
        <div className="cenas-grade">
          <div className="cenas-lista" role="group" aria-label="Situações do dia a dia">
            {CENAS.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === id} onClick={() => escolhe(c.id)}>
                {c.id === id && <motion.span layoutId="cena" className="cena-luz" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
                {c.fala}
              </button>
            ))}
          </div>
          <div ref={painel} className={depois ? 'terminal depois' : 'terminal'}>
            <div className="chave" role="group" aria-label="Comparar">
              {([['Hoje', false], ['Depois', true]] as const).map(([nome, v]) => (
                <button key={nome} type="button" aria-pressed={depois === v} onClick={() => setDepois(v)}>{nome}</button>
              ))}
            </div>
            <span className="carga" aria-hidden="true"><i key={id + depois} /></span>
            <div className="terminal-texto" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}><Digitado key={id + depois} texto={depois ? cena.depois : cena.hoje} /></AnimatePresence>
            </div>
            {depois ? (
              <a className="btn luz" href={zap(cena.zap)} target="_blank" rel="noopener noreferrer">Quero falar sobre isso <ArrowRight size={19} aria-hidden /></a>
            ) : (
              <button className="btn luz" type="button" onClick={() => setDepois(true)}>Ver como pode ficar <ArrowRight size={19} aria-hidden /></button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// Os casos de IA aparecem cedo na página, com uma demonstração que anda sozinha.
function IaNaPratica() {
  const { casos } = TOPICOS.find((t) => t.id === 'ia')!;
  return (
    <section id="ia-na-pratica" className="ia">
      <div className="miolo">
        <Surge><h2>Veja a inteligência artificial trabalhando</h2></Surge>
        <div className="ia-grade">
          <div className="ia-casos">
            {casos.map((c) => (
              <Surge key={c.nome}><h3>{c.nome}</h3><p>{c.feito}</p></Surge>
            ))}
            <Link className="btn luz" to="/casos#ia">Testar com as suas palavras <ArrowRight size={19} aria-hidden /></Link>
          </div>
          <Agente />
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
  const u2 = TOPICOS.find((t) => t.id === 'ferramentas')!.casos[0];
  const trilha = TOPICOS.find((t) => t.id === 'educacao')!.casos[0];
  return (
    <section id="projetos" className="resumo">
      <div className="miolo">
        <Surge className="resumo-topo">
          <h2>Casos de sucesso</h2>
          <p>Separei por assunto. Em alguns você pode mexer ali mesmo.</p>
        </Surge>
        <div className="vitrine">
          {([[u2, 'ferramentas', 'Uma planilha completa que abre dentro de qualquer site.'], [trilha, 'educacao', 'Um jogo para estudar para concurso, cada um no seu ritmo.']] as const).map(([c, id, frase]) => (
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
        <Link className="btn luz" to="/casos">Abrir todos os casos</Link>
      </div>
    </section>
  );
}

// "Jai su" (ใจสู้) é usado sozinho, como expressão do muay thai: jai é coração, su é lutar.
function Garra() {
  return (
    <section id="garra" className="garra">
      <div className="miolo">
        <Surge>
          <p className="tailandes" lang="th">ใจสู้</p>
          <h2>Eu fico até resolver.</h2>
          <p className="grande"><b>Jai su</b>, coração que luta. É uma expressão tailandesa, e é assim que eu encaro um problema difícil: respiro, estudo e volto para o próximo round.</p>
        </Surge>
      </div>
    </section>
  );
}

function Historia() {
  return (
    <section id="experiencia" className="historia">
      <div className="miolo historia-grade">
        <Surge><h2>Minha história</h2><p className="grande">Comecei como estagiário, na PGE-RJ. Continuo lá, agora ajudando a mudar como o trabalho é feito.</p><img className="retrato" src={foto} alt="Wallace Barbosa sorrindo" loading="lazy" width="840" height="1118" /></Surge>
        <div className="historia-partes">
          {HISTORIA.map((parte) => (
            <div key={parte.titulo}>
              <h3 className="historia-titulo">{parte.titulo}</h3>
              <div className="linha">
                {parte.marcos.map((h) => (
                  <Surge key={h.papel} className="linha-item">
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
    document.title = 'Wallace Barbosa | Analista de Sistemas & IA';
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
        <IaNaPratica />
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
