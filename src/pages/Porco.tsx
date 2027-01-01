import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, BookOpen, Check, Hand, Pencil, Play, Plus, RotateCcw, Trash2, Undo2, UserMinus, X } from 'lucide-react';
import { BotaoTema } from '../components/Casca';
import Porquinho from '../porco/Porquinho';
import {
  META, POSES, POSICOES, acaoDoLance, carrega, daVez, joga, podeIniciar, pontua, possivel, salva,
  type Acao, type Estado, type Pose,
} from '../porco/motor';
import '../porco/porco.css';

const CHAVE = 'porco:partida';
const CHAVE_MODO = 'porco:modo';
const ler = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* navegação privada: vale só nesta visita */ } };
const vibra = (ms: number | number[]) => navigator.vibrate?.(ms);

// Tela acesa durante a partida: o celular fica na mesa e não apaga no meio da rodada.
function useTelaAcesa(ligada: boolean) {
  useEffect(() => {
    if (!ligada || !('wakeLock' in navigator)) return undefined;
    let trava: WakeLockSentinel | null = null;
    let vivo = true;
    const pede = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((t) => { if (vivo) trava = t; else t.release(); }).catch(() => {});
    };
    pede();
    document.addEventListener('visibilitychange', pede);
    return () => { vivo = false; document.removeEventListener('visibilitychange', pede); trava?.release().catch(() => {}); };
  }, [ligada]);
}

// Janela nativa (<dialog>): prende o foco, fecha no Esc e no voltar do Android, sem biblioteca.
function Janela({ aberta, aoFechar, titulo, children, className = '' }: { aberta: boolean; aoFechar: () => void; titulo: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);
  return (
    <dialog ref={ref} className={`porco-janela ${className}`} aria-label={titulo} onClose={aoFechar} onClick={(e) => e.target === ref.current && aoFechar()}>
      <div className="porco-janela-corpo">{children}</div>
    </dialog>
  );
}

interface Aviso { id: number; texto: string; desfaz?: boolean }

function Preparo({ e, faz }: { e: Estado; faz: (a: Acao) => void }) {
  const [nome, setNome] = useState('');
  const [editando, setEditando] = useState<number | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const adiciona = () => { if (nome.trim()) { faz({ tipo: 'adicionar', nome }); setNome(''); campo.current?.focus(); } };
  return (
    <section className="porco-cartao porco-preparo" aria-labelledby="quem-joga">
      <h2 id="quem-joga">Quem vai jogar?</h2>
      <form className="porco-novo" onSubmit={(ev) => { ev.preventDefault(); adiciona(); }}>
        <input ref={campo} value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Nome do jogador" aria-label="Nome do jogador" maxLength={24} autoComplete="off" enterKeyHint="done" />
        <button type="submit" className="porco-btn" disabled={!nome.trim()}><Plus size={20} aria-hidden />Adicionar</button>
      </form>
      {e.jogadores.length > 0 && (
        <ol className="porco-lista">
          <AnimatePresence initial={false}>
            {e.jogadores.map((j, i) => (
              <motion.li key={`${i}-${j.nome}`} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}>
                <span className="porco-num">{i + 1}</span>
                {editando === i ? (
                  <form className="porco-edita" onSubmit={(ev) => { ev.preventDefault(); faz({ tipo: 'renomear', indice: i, nome: new FormData(ev.currentTarget).get('nome') as string }); setEditando(null); }}>
                    <input name="nome" defaultValue={j.nome} aria-label={`Novo nome de ${j.nome}`} maxLength={24} autoFocus onBlur={(ev) => ev.currentTarget.form?.requestSubmit()} />
                    <button type="submit" className="porco-icone" aria-label="Salvar nome"><Check size={20} aria-hidden /></button>
                  </form>
                ) : (
                  <>
                    <span className="porco-nome">{j.nome}</span>
                    <button type="button" className="porco-icone" onClick={() => setEditando(i)} aria-label={`Editar ${j.nome}`}><Pencil size={18} aria-hidden /></button>
                    <button type="button" className="porco-icone" onClick={() => faz({ tipo: 'retirar', indice: i })} aria-label={`Tirar ${j.nome}`}><X size={20} aria-hidden /></button>
                  </>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
      <button type="button" className="porco-btn porco-principal porco-largo" disabled={!podeIniciar(e)} onClick={() => faz({ tipo: 'iniciar' })}>
        <Play size={20} aria-hidden />{podeIniciar(e) ? 'Começar a partida' : `Falta${e.jogadores.length === 1 ? '' : 'm'} ${2 - e.jogadores.length} jogador${e.jogadores.length === 1 ? '' : 'es'}`}
      </button>
    </section>
  );
}

// Escolher como cada porquinho caiu. O placar mostra o resultado antes de marcar.
function Quedas({ faz, ativo }: { faz: (a: Acao, aviso?: string) => void; ativo: boolean }) {
  const [a, setA] = useState<Pose | null>(null);
  const [b, setB] = useState<Pose | null>(null);
  const lance = a && b ? pontua(a, b) : null;
  const marca = (encostados = false) => {
    const l = encostados ? pontua('trotter', 'trotter', true) : lance;
    if (!l) return;
    faz(acaoDoLance(l), l.tipo === 'pontos' ? `${l.nome}: +${l.pontos}` : l.tipo === 'pigOut' ? 'Pig Out: a rodada foi perdida' : "Makin' Bacon: o total voltou a zero");
    setA(null); setB(null);
  };
  const escolha = (qual: 1 | 2, valor: Pose | null, muda: (p: Pose) => void) => (
    <fieldset className="porco-poses" disabled={!ativo}>
      <legend>{qual === 1 ? 'Primeiro porquinho' : 'Segundo porquinho'}</legend>
      {POSES.map((p) => (
        <label key={p.id} className={valor === p.id ? 'marcada' : undefined} title={p.dica}>
          <input type="radio" name={`porco-${qual}`} value={p.id} checked={valor === p.id} onChange={() => { muda(p.id); vibra(6); }} />
          <Porquinho pose={p.id} />
          <span>{p.id === 'ladoPinta' ? 'Lado, com pinta' : p.id === 'ladoLiso' ? 'Lado, sem pinta' : p.nome}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <div className="porco-quedas">
      {escolha(1, a, setA)}
      {escolha(2, b, setB)}
      <div className="porco-lance" aria-live="polite">
        <button
          type="button"
          className={`porco-btn porco-largo ${lance?.tipo === 'pigOut' ? 'porco-perigo' : 'porco-principal'}`}
          disabled={!lance || !ativo}
          onClick={() => marca()}
        >
          {!lance ? 'Escolha como os dois caíram' : lance.tipo === 'pigOut' ? 'Pig Out: perder a rodada' : `${lance.nome}: marcar +${lance.tipo === 'pontos' ? lance.pontos : 0}`}
        </button>
        <button type="button" className="porco-btn porco-fraco porco-largo" disabled={!ativo} onClick={() => marca(true)}>
          Caíram encostados (Makin' Bacon)
        </button>
      </div>
    </div>
  );
}

function PontosRapidos({ faz, ativo }: { faz: (a: Acao, aviso?: string) => void; ativo: boolean }) {
  return (
    <div className="porco-pontos">
      {POSICOES.map((p) => (
        <button key={p.pontos} type="button" className="porco-ponto" disabled={!ativo} onClick={() => faz({ tipo: 'somar', pontos: p.pontos })}>
          <b>+{p.pontos}</b>
          <span>{p.nome}</span>
        </button>
      ))}
      <button type="button" className="porco-ponto porco-ponto-perigo" disabled={!ativo} onClick={() => faz({ tipo: 'pigOut' }, 'Pig Out: a rodada foi perdida')}>
        <b>0</b>
        <span>Pig Out</span>
      </button>
    </div>
  );
}

function Jogo({ e, faz, modo, setModo, pedeNovo, verFim }: { e: Estado; faz: (a: Acao, aviso?: string) => void; modo: 'quedas' | 'pontos'; setModo: (m: 'quedas' | 'pontos') => void; pedeNovo: () => void; verFim: () => void }) {
  const j = daVez(e);
  const total = possivel(e);
  const acumulado = j?.total ?? 0;
  // No celular, quando o cartão da vez sai da tela, uma barra fixa embaixo mantém o "Parar" à mão.
  const cartao = useRef<HTMLElement>(null);
  const [foraDaTela, setForaDaTela] = useState(false);
  useEffect(() => {
    const el = cartao.current;
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const o = new IntersectionObserver(([x]) => setForaDaTela(!x.isIntersecting), { rootMargin: '-72px 0px 0px 0px' });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const parar = () => faz({ tipo: 'parar' }, e.rodada ? `${j?.nome} guardou ${e.rodada}` : undefined);
  return (
    <>
      <AnimatePresence>
        {foraDaTela && e.ativo && (
          <motion.div className="porco-barra-fixa" initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
            <p><span>{j?.nome}</span><b>{e.rodada}</b><small>{total} / {META}</small></p>
            <button type="button" className="porco-btn porco-principal" onClick={parar}><Hand size={20} aria-hidden />{e.rodada ? 'Parar' : 'Passar'}</button>
            <button type="button" className="porco-btn porco-icone-btn" disabled={e.historico.length === 0} onClick={() => faz({ tipo: 'desfazer' }, 'Última jogada desfeita')} aria-label="Desfazer a última jogada"><Undo2 size={22} aria-hidden /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <section ref={cartao} className="porco-cartao porco-vez" aria-labelledby="vez">
        <p className="porco-rotulo">{e.ativo ? 'Vez de' : 'Partida encerrada'}</p>
        <h2 id="vez">{e.fim ? `${e.fim.vencedor} venceu` : j?.nome ?? '—'}</h2>
        {e.fim && <button type="button" className="porco-btn porco-principal porco-largo" onClick={verFim}>Revanche ou novo jogo</button>}
        <div className="porco-rodada" aria-live="polite" aria-atomic="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.b key={e.fim ? 'fim' : e.rodada} initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}>
              {e.fim ? e.fim.pontos : e.rodada}
            </motion.b>
          </AnimatePresence>
          <span>{e.fim ? 'pontos no total' : 'pontos nesta rodada'}</span>
        </div>
        <div className="porco-barra" role="meter" aria-valuemin={0} aria-valuemax={META} aria-valuenow={Math.min(total, META)} aria-label={`Total se parar agora: ${total} de ${META}`}>
          <i className="feito" style={{ width: `${Math.min(acumulado, META)}%` }} />
          <i className="rodada" style={{ width: `${Math.max(0, Math.min(total, META) - Math.min(acumulado, META))}%` }} />
        </div>
        {!e.fim && <p className="porco-meta"><span>Tem {acumulado}</span><span>Se parar: <b>{total}</b> / {META}</span></p>}
        {!e.fim && <div className="porco-acoes">
          <button type="button" className="porco-btn porco-principal" disabled={!e.ativo} onClick={parar}>
            <Hand size={20} aria-hidden />{e.rodada ? `Parar e guardar ${e.rodada}` : 'Passar a vez'}
          </button>
          <button type="button" className="porco-btn porco-icone-btn" disabled={e.historico.length === 0} onClick={() => faz({ tipo: 'desfazer' }, 'Última jogada desfeita')} aria-label="Desfazer a última jogada" title="Desfazer">
            <Undo2 size={22} aria-hidden />
          </button>
        </div>}
      </section>

      <section className="porco-cartao" aria-label="Marcar pontos">
        <div className="porco-abas" role="radiogroup" aria-label="Como marcar">
          {(['quedas', 'pontos'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={modo === m} onClick={() => setModo(m)}>
              {m === 'quedas' ? 'Como caíram' : 'Pontos direto'}
            </button>
          ))}
        </div>
        {modo === 'quedas' ? <Quedas faz={faz} ativo={e.ativo} /> : <PontosRapidos faz={faz} ativo={e.ativo} />}
      </section>

      <section className="porco-cartao" aria-labelledby="placar">
        <h2 id="placar" className="porco-sub">Placar</h2>
        <ol className="porco-placar">
          {e.jogadores.map((p, i) => (
            <motion.li layout key={`${i}-${p.nome}`} className={i === e.vez && e.ativo ? 'agora' : undefined} aria-current={i === e.vez && e.ativo ? 'true' : undefined}>
              <span className="porco-nome">{p.nome}</span>
              <span className="porco-mini" aria-hidden><i style={{ width: `${Math.min(p.total, META)}%` }} /></span>
              <b>{p.total}</b>
            </motion.li>
          ))}
        </ol>
        <details className="porco-mais">
          <summary>Mais opções</summary>
          <div>
            <button type="button" className="porco-btn porco-fraco" disabled={!e.ativo} onClick={() => faz({ tipo: 'makinBacon' }, `${j?.nome} voltou a zero`)}><RotateCcw size={18} aria-hidden />Zerar {j?.nome}</button>
            <button type="button" className="porco-btn porco-fraco" disabled={!e.ativo} onClick={() => faz({ tipo: 'wo' }, `${j?.nome} saiu por WO`)}><UserMinus size={18} aria-hidden />Tirar {j?.nome} (WO)</button>
            <button type="button" className="porco-btn porco-fraco" onClick={() => faz({ tipo: 'zerarTudo' }, 'Pontos de todos zerados')}><RotateCcw size={18} aria-hidden />Zerar os pontos de todos</button>
            <button type="button" className="porco-btn porco-fraco porco-perigo-texto" onClick={pedeNovo}><Trash2 size={18} aria-hidden />Novo jogo, com outros jogadores</button>
          </div>
        </details>
      </section>
    </>
  );
}

function Regras() {
  const linha = (a: Pose, b: Pose | null, nome: string, pontos: string) => (
    <tr key={nome}>
      <td className="porco-regra-fig"><Porquinho pose={a} />{b && <Porquinho pose={b} />}</td>
      <th scope="row">{nome}</th>
      <td>{pontos}</td>
    </tr>
  );
  return (
    <>
      <h2>Como se joga</h2>
      <p>Na sua vez, jogue os dois porquinhos quantas vezes quiser. Cada queda soma pontos na rodada. Pare quando quiser para guardar o que juntou, ou arrisque mais um lance. Quem chega a <b>{META}</b> primeiro vence, mesmo no meio da rodada.</p>
      <table className="porco-tabela">
        <caption>Pontos de cada queda</caption>
        <tbody>
          {linha('ladoPinta', 'ladoPinta', 'Sider: os dois de lado, do mesmo jeito', '1')}
          {linha('trotter', null, 'Trotter: em pé', '5')}
          {linha('razorback', null, 'Razorback: de costas', '5')}
          {linha('snouter', null, 'Snouter: no focinho', '10')}
          {linha('jowler', null, 'Leaning Jowler: focinho e orelha', '15')}
          {linha('trotter', 'trotter', 'Duplo Trotter ou Razorback', '20')}
          {linha('snouter', 'snouter', 'Duplo Snouter', '40')}
          {linha('jowler', 'jowler', 'Duplo Jowler', '60')}
          {linha('trotter', 'snouter', 'Posições diferentes: soma as duas', 'Soma')}
          {linha('ladoPinta', 'ladoLiso', 'Pig Out: de lado, um com e outro sem pinta', 'Perde a rodada')}
          <tr><td className="porco-regra-fig" /><th scope="row">Makin' Bacon: caíram encostados</th><td>Total volta a 0</td></tr>
        </tbody>
      </table>
      <p className="porco-nota">Com um porquinho de lado e o outro numa posição, vale só a posição. Na aba Como caíram, é só tocar nas duas quedas que o placar faz a conta.</p>
    </>
  );
}

const Confete = () => (
  <div className="porco-confete" aria-hidden>
    {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i } as CSSProperties} />)}
  </div>
);

export default function Porco() {
  const [e, despacha] = useReducer(joga, null, () => carrega(ler(CHAVE)));
  const [modo, setModoBruto] = useState<'quedas' | 'pontos'>(() => (ler(CHAVE_MODO) === 'pontos' ? 'pontos' : 'quedas'));
  const [regras, setRegras] = useState(false);
  const [novo, setNovo] = useState(false);
  const [fimVisto, setFimVisto] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  useEffect(() => { gravar(CHAVE, salva(e)); }, [e]);
  useEffect(() => { document.title = 'Pig Head | Wallace Barbosa'; }, []);
  useEffect(() => { if (!aviso) return undefined; const t = setTimeout(() => setAviso(null), 3800); return () => clearTimeout(t); }, [aviso]);
  useEffect(() => { if (e.fim) vibra([30, 60, 30, 60, 90]); else setFimVisto(false); }, [e.fim]);
  useTelaAcesa(e.tela === 'jogo' && e.ativo);

  const setModo = (m: 'quedas' | 'pontos') => { setModoBruto(m); gravar(CHAVE_MODO, m); };
  const faz = (a: Acao, texto?: string) => {
    despacha(a);
    vibra(a.tipo === 'somar' ? 12 : 20);
    if (texto) setAviso({ id: Date.now(), texto, desfaz: a.tipo !== 'desfazer' });
  };
  const fim = e.fim;

  return (
    <div className="porco">
      <header className="porco-topo">
        <Link to="/casos#diversao" className="porco-voltar" aria-label="Voltar ao portfólio"><ArrowLeft size={22} aria-hidden /><span>Portfólio</span></Link>
        <h1><span aria-hidden>🐷</span> Pig Head</h1>
        <button type="button" className="tema porco-regras-btn" onClick={() => setRegras(true)} aria-label="Ver as regras" title="Regras"><BookOpen size={21} aria-hidden /></button>
        <BotaoTema />
      </header>

      <main id="conteudo" className="porco-miolo">
        {e.tela === 'preparo' ? <Preparo e={e} faz={(a) => despacha(a)} /> : <Jogo e={e} faz={faz} modo={modo} setModo={setModo} pedeNovo={() => setNovo(true)} verFim={() => setFimVisto(false)} />}
        <p className="porco-rodape">Placar para o jogo dos porquinhos. Feito por <Link to="/">Wallace Barbosa</Link>.</p>
      </main>

      <AnimatePresence>
        {aviso && (
          <motion.div key={aviso.id} className="porco-aviso" role="status" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            <span>{aviso.texto}</span>
            {aviso.desfaz && e.historico.length > 0 && <button type="button" onClick={() => faz({ tipo: 'desfazer' })}>Desfazer</button>}
          </motion.div>
        )}
      </AnimatePresence>

      <Janela aberta={regras} aoFechar={() => setRegras(false)} titulo="Regras">
        <Regras />
        <button type="button" className="porco-btn porco-principal porco-largo" onClick={() => setRegras(false)}>Entendi</button>
      </Janela>

      <Janela aberta={novo} aoFechar={() => setNovo(false)} titulo="Novo jogo">
        <h2>Começar um jogo novo?</h2>
        <p>Os jogadores e os pontos desta partida saem do placar, e não dá para desfazer.</p>
        <div className="porco-janela-acoes">
          <button type="button" className="porco-btn porco-fraco" onClick={() => setNovo(false)}>Continuar esta</button>
          <button type="button" className="porco-btn porco-perigo" onClick={() => { despacha({ tipo: 'novoJogo' }); setNovo(false); }}>Começar do zero</button>
        </div>
      </Janela>

      <Janela aberta={!!fim && !fimVisto} aoFechar={() => setFimVisto(true)} titulo="Fim de jogo" className="porco-fim">
        {fim && (
          <>
            <Confete />
            <p className="porco-rotulo">Fim de jogo</p>
            <h2>{fim.vencedor} venceu!</h2>
            <p className="porco-fim-conta">
              {fim.porWO ? 'Todos os outros saíram por WO.' : <>{fim.acumulado} + {fim.rodada} = <b>{fim.pontos} pontos</b></>}
            </p>
            <div className="porco-janela-acoes">
              {e.jogadores.length >= 2
                ? <button type="button" className="porco-btn porco-principal" onClick={() => despacha({ tipo: 'novaRodada' })}>Revanche, mesmos jogadores</button>
                : <button type="button" className="porco-btn porco-principal" onClick={() => despacha({ tipo: 'maisJogadores' })}>Chamar mais jogadores</button>}
              <button type="button" className="porco-btn porco-fraco" onClick={() => { despacha({ tipo: 'novoJogo' }); }}>Novo jogo</button>
              {e.historico.length > 0 && <button type="button" className="porco-btn porco-fraco" onClick={() => faz({ tipo: 'desfazer' }, 'Última jogada desfeita')}><Undo2 size={18} aria-hidden />Foi engano, desfazer</button>}
            </div>
          </>
        )}
      </Janela>
    </div>
  );
}
