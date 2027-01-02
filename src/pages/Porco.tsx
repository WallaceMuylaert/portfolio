import { useEffect, useReducer, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, BookOpen, Check, CircleHelp, Hash, PiggyBank, Radio, Hand, Pencil, Play, Plus, RotateCcw, Trash2, Undo2, UserMinus, X } from 'lucide-react';
import { BotaoTema } from '../components/Casca';
import Porquinho from '../porco/Porquinho';
import {
  META, POSES, POSICOES, acaoDoLance, carrega, daVez, joga, podeIniciar, pontua, possivel, salva,
  type Acao, type Estado, type Pose,
} from '../porco/motor';
import { Janela, gravar, ler, useTelaAcesa, vibra } from '../porco/comum';
import { Espectador, PainelSala } from '../porco/AoVivo';
import Tour, { jaViu, type QualTour } from '../porco/Tour';
import { avisaVez, preparaOffline, usaManifesto } from '../porco/aparelho';
import { abreSala, adotaAparelho, codigoValido, novoCodigo, placarPara, type Canal, type Inscricao, type Situacao } from '../porco/sala';
import '../porco/porco.css';

const CHAVE = 'porco:partida';
const CHAVE_MODO = 'porco:modo';
const CHAVE_SALA = 'porco:sala';

interface Aviso { id: number; texto: string; desfaz?: boolean; ate?: number } // ate: o Desfazer do aviso só vale até a próxima jogada

function Preparo({ e, faz }: { e: Estado; faz: (a: Acao) => void }) {
  const [nome, setNome] = useState('');
  const [editando, setEditando] = useState<number | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const adiciona = () => { if (nome.trim()) { faz({ tipo: 'adicionar', nome }); setNome(''); campo.current?.focus(); } };
  return (
    <section className="porco-cartao porco-preparo" aria-labelledby="quem-joga">
      <h2 id="quem-joga">Quem vai jogar?</h2>
      <form className="porco-novo" data-tour="nome" onSubmit={(ev) => { ev.preventDefault(); adiciona(); }}>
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
      <button type="button" data-tour="comecar" className="porco-btn porco-principal porco-largo" disabled={!podeIniciar(e)} onClick={() => faz({ tipo: 'iniciar' })}>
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

// O desenho de um botão de Pontos direto: um ou dois porquinhos na posição.
function Figura({ poses, encostados = false }: { poses: Pose[]; encostados?: boolean }) {
  return (
    <span className={`porco-ponto-fig${encostados ? ' encostados' : ''}`} aria-hidden>
      {poses.map((p, i) => <Porquinho key={i} pose={p} />)}
    </span>
  );
}

// Pontos direto: um toque por jogada, com o desenho de cada posição para ler rápido.
// "Outra posição" é para quando os porquinhos param de um jeito que o manual não prevê: a mesa combina os pontos e digita.
function PontosRapidos({ faz, ativo }: { faz: (a: Acao, aviso?: string) => void; ativo: boolean }) {
  const [outra, setOutra] = useState(false);
  const [valor, setValor] = useState('');
  const n = Number(valor);
  const ok = valor !== '' && Number.isInteger(n) && n >= 1 && n <= META;
  const soma = () => { if (ok && ativo) { faz({ tipo: 'somar', pontos: n }, `Fora do manual: +${n}`); setValor(''); setOutra(false); } };
  return (
    <>
      <div className="porco-pontos">
        {POSICOES.map((p) => (
          <button key={p.nome} type="button" className="porco-ponto" disabled={!ativo} onClick={() => faz({ tipo: 'somar', pontos: p.pontos }, `${p.nome}: +${p.pontos}`)} aria-label={`${p.nome}, mais ${p.pontos}`}>
            <Figura poses={p.desenho} />
            <b>+{p.pontos}</b>
            <span>{p.nome}</span>
          </button>
        ))}
        <button type="button" className="porco-ponto porco-ponto-perigo" disabled={!ativo} onClick={() => faz({ tipo: 'pigOut' }, 'Pig Out: a rodada foi perdida')} aria-label="Pig Out, perde a rodada">
          <Figura poses={['ladoPinta', 'ladoLiso']} />
          <b>0</b>
          <span>Pig Out</span>
        </button>
        <button type="button" className="porco-ponto porco-ponto-perigo" disabled={!ativo} onClick={() => faz({ tipo: 'makinBacon' }, "Makin' Bacon: o total voltou a zero")} aria-label="Makin' Bacon, o total volta a zero">
          <Figura poses={['ladoPinta', 'trotter']} encostados />
          <b>0</b>
          <span>Makin' Bacon</span>
        </button>
        <button type="button" className="porco-ponto porco-ponto-outra" disabled={!ativo} onClick={() => setOutra(true)}>
          <span className="porco-ponto-fig" aria-hidden><CircleHelp size={34} /></span>
          <b>?</b>
          <span>Outra posição</span>
        </button>
      </div>
      <Janela aberta={outra} aoFechar={() => { setOutra(false); setValor(''); }} titulo="Outra posição">
        <form className="porco-digitar" onSubmit={(ev) => { ev.preventDefault(); soma(); }}>
          <p className="porco-dica">Para quando os porquinhos param de um jeito que não está no manual. Combinem quanto vale e digite aqui.</p>
          <label htmlFor="porco-valor">Pontos desta jogada</label>
          <div>
            <input
              id="porco-valor"
              value={valor}
              onChange={(ev) => setValor(ev.target.value.replace(/\D/g, '').slice(0, 3))}
              inputMode="numeric"
              enterKeyHint="done"
              autoComplete="off"
              placeholder="Ex.: 25"
              aria-describedby="porco-valor-dica"
            />
            <button type="submit" className="porco-btn porco-principal" disabled={!ok}><Plus size={20} aria-hidden />Somar</button>
          </div>
          <p id="porco-valor-dica" className="porco-dica" aria-live="polite">{valor !== '' && !ok ? `Vale de 1 a ${META}.` : ''}</p>
        </form>
        <button type="button" className="porco-btn porco-fraco porco-largo" onClick={() => { setOutra(false); setValor(''); }}>Cancelar</button>
      </Janela>
    </>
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
        <div className="porco-rodada" data-tour="vez" aria-live="polite" aria-atomic="true">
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
          <button type="button" data-tour="parar" className="porco-btn porco-principal" disabled={!e.ativo} onClick={parar}>
            <Hand size={20} aria-hidden />{e.rodada ? `Parar e guardar ${e.rodada}` : 'Passar a vez'}
          </button>
          <button type="button" data-tour="desfazer" className="porco-btn porco-icone-btn" disabled={e.historico.length === 0} onClick={() => faz({ tipo: 'desfazer' }, 'Última jogada desfeita')} aria-label="Desfazer a última jogada" title="Desfazer">
            <Undo2 size={22} aria-hidden />
          </button>
        </div>}
      </section>

      <section className="porco-cartao" aria-label="Marcar pontos">
        <p className="porco-abas-titulo" id="como-marcar">Como você quer marcar?</p>
        <div className="porco-abas" data-tour="marcar" role="radiogroup" aria-labelledby="como-marcar">
          {(['quedas', 'pontos'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={modo === m} onClick={() => setModo(m)}>
              {m === 'quedas' ? <PiggyBank size={19} aria-hidden /> : <Hash size={19} aria-hidden />}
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
        <details className="porco-mais" data-tour="mais">
          <summary>Mais opções</summary>
          <div>
            <button type="button" className="porco-btn porco-fraco" disabled={!e.ativo} onClick={() => faz({ tipo: 'makinBacon' }, `${j?.nome} voltou a zero`)}><RotateCcw size={18} aria-hidden />Zerar {j?.nome}</button>
            <button type="button" className="porco-btn porco-fraco" disabled={!e.ativo} onClick={() => faz({ tipo: 'wo' }, `${j?.nome} saiu por WO`)}><UserMinus size={18} aria-hidden />Tirar {j?.nome} (WO)</button>
            <button type="button" className="porco-btn porco-fraco" disabled={!podeIniciar(e)} onClick={() => faz({ tipo: 'zerarTudo' }, 'Pontos de todos zerados')}><RotateCcw size={18} aria-hidden />Zerar os pontos de todos</button>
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

function Topo({ aoVivo, regras, ao }: { aoVivo?: () => void; regras?: () => void; ao?: boolean }) {
  return (
    <header className="porco-topo">
      <Link to="/casos#diversao" className="porco-voltar" aria-label="Voltar ao portfólio"><ArrowLeft size={22} aria-hidden /><span>Portfólio</span></Link>
      <h1><span aria-hidden>🐷</span> Pig Head</h1>
      {aoVivo && <button type="button" data-tour="ao-vivo" className={`tema porco-ao-vivo-btn${ao ? ' ligada' : ''}`} onClick={aoVivo} aria-label={ao ? 'Sala ao vivo aberta' : 'Abrir placar ao vivo'} title="Placar ao vivo"><Radio size={21} aria-hidden /></button>}
      {regras && <button type="button" data-tour="regras" className="tema" onClick={regras} aria-label="Ver as regras" title="Regras"><BookOpen size={21} aria-hidden /></button>}
      <BotaoTema />
    </header>
  );
}

// /porco?sala=ABCD abre a tela de quem assiste; sem isso, a de quem marca.
export default function Porco() {
  const [busca] = useSearchParams();
  const sala = (busca.get('sala') ?? '').toUpperCase();
  useEffect(() => { document.title = 'Pig Head | Wallace Barbosa'; }, []);
  // O app instalado de uma sala abre com o id do aparelho no endereço: continua sendo o mesmo jogador.
  const aparelho = codigoValido(sala) ? adotaAparelho(busca.get('aparelho')) : '';
  // Offline e "adicionar à tela de início" valem para quem marca e para quem assiste.
  useEffect(() => { preparaOffline(); }, []);
  useEffect(() => (aparelho ? usaManifesto(sala, aparelho) : usaManifesto()), [sala, aparelho]);
  if (codigoValido(sala)) {
    return (
      <div className="porco">
        <Topo />
        <Espectador codigo={sala} aparelho={aparelho} />
      </div>
    );
  }
  return <Marcador />;
}

function Marcador() {
  const [e, despacha] = useReducer(joga, null, () => carrega(ler(CHAVE)));
  const [modo, setModoBruto] = useState<'quedas' | 'pontos'>(() => (ler(CHAVE_MODO) === 'pontos' ? 'pontos' : 'quedas'));
  const [regras, setRegras] = useState(false);
  const [novo, setNovo] = useState(false);
  const [fimVisto, setFimVisto] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [tour, setTour] = useState<QualTour | null>(null);

  useEffect(() => { gravar(CHAVE, salva(e)); }, [e]);
  // Conta as mudanças do placar; o aviso com Desfazer só vale para a jogada que ele descreve.
  const mudancas = useRef(0);
  const ultimo = useRef(e);
  if (ultimo.current !== e) { ultimo.current = e; mudancas.current += 1; }
  useEffect(() => { if (!aviso) return undefined; const t = setTimeout(() => setAviso(null), 3800); return () => clearTimeout(t); }, [aviso]);
  // Cada fim novo abre a janela de vitória, mesmo que a anterior tenha sido fechada.
  useEffect(() => { setFimVisto(false); if (e.fim) vibra([30, 60, 30, 60, 90]); }, [e.fim]);
  useTelaAcesa(e.tela === 'jogo' && e.ativo);
  // Primeira vez em cada tela: o tour abre sozinho, depois que a tela já se montou.
  useEffect(() => {
    if (jaViu(e.tela) || e.fim) return undefined;
    const t = setTimeout(() => setTour((x) => x ?? e.tela), 600);
    return () => clearTimeout(t);
  }, [e.tela, e.fim]);

  const setModo = (m: 'quedas' | 'pontos') => { setModoBruto(m); gravar(CHAVE_MODO, m); };
  const faz = (a: Acao, texto?: string) => {
    despacha(a);
    vibra(a.tipo === 'somar' ? 12 : 20);
    if (texto) setAviso({ id: Date.now(), texto, desfaz: a.tipo !== 'desfazer', ate: mudancas.current + 1 });
  };
  const fim = e.fim;

  // Sala ao vivo: este celular é o único que marca; os outros recebem o placar a cada jogada.
  const [sala, setSala] = useState<string | null>(() => { const c = ler(CHAVE_SALA); return c && codigoValido(c) ? c : null; });
  const [painel, setPainel] = useState(false);
  const [situacao, setSituacao] = useState<Situacao>('conectando');
  const [pessoas, setPessoas] = useState(0);
  const canal = useRef<Canal | null>(null);
  const ids = useRef(new Set<string>());
  const avisos = useRef(new Map<string, Inscricao>());
  const visiveis = useRef(new Map<string, boolean>());
  const atual = useRef(e);
  atual.current = e;
  useEffect(() => {
    if (!sala) return undefined;
    const c = abreSala(sala, (m, de) => {
      ids.current.add(de);
      if (m.t === 'push') avisos.current.set(de, m.sub);
      if (m.t === 'visivel') visiveis.current.set(de, m.v);
      if (m.t === 'entrar') {
        const ja = atual.current.jogadores.some((j) => j.id === de);
        despacha({ tipo: 'adicionar', nome: m.nome, id: de });
        if (!ja && atual.current.tela === 'preparo') setAviso({ id: Date.now(), texto: `${m.nome.trim()} entrou pela sala` });
      }
      c.enviar({ t: 'placar', placar: placarPara(atual.current, de) }, de);
    }, (s, n) => { setSituacao(s); setPessoas(n); });
    canal.current = c;
    // Sala fechada ou código trocado: as inscrições de aviso eram daquela sala e não valem para a próxima.
    return () => { c.fechar(); canal.current = null; avisos.current.clear(); visiveis.current.clear(); };
  }, [sala]);
  // A cada mudança, cada aparelho recebe o placar já dizendo qual jogador é ele.
  useEffect(() => { for (const id of ids.current) canal.current?.enviar({ t: 'placar', placar: placarPara(e, id) }, id); }, [e]);
  // Chegou a vez de alguém que pediu o aviso e está com a página escondida ou desligada: vai por notificação.
  const vezAvisada = useRef('');
  useEffect(() => {
    const id = e.jogadores[e.vez]?.id;
    const chave = e.ativo && id ? `${e.vez}:${id}` : '';
    if (chave === vezAvisada.current) return;
    vezAvisada.current = chave;
    const sub = id && avisos.current.get(id);
    if (!sala || !sub) return;
    const ligado = canal.current?.conectados?.().has(id) ?? false;
    if (!ligado || visiveis.current.get(id) === false) avisaVez(sub, sala).then((serve) => { if (!serve) avisos.current.delete(id); });
  }, [e, sala]);
  const abreAoVivo = () => {
    if (!sala) { const c = novoCodigo(); gravar(CHAVE_SALA, c); setSala(c); }
    setPainel(true);
  };
  const fechaSala = () => { setSala(null); gravar(CHAVE_SALA, ''); ids.current.clear(); setPainel(false); };

  return (
    <div className="porco">
      <Topo aoVivo={abreAoVivo} ao={!!sala} regras={() => setRegras(true)} />
      {sala && !painel && <button type="button" className="porco-faixa" onClick={() => setPainel(true)}><Radio size={16} aria-hidden />Sala {sala} · {pessoas === 1 ? '1 celular' : `${pessoas} celulares`}</button>}

      <main id="conteudo" className="porco-miolo">
        {e.tela === 'preparo' ? <Preparo e={e} faz={(a) => despacha(a)} /> : <Jogo e={e} faz={faz} modo={modo} setModo={setModo} pedeNovo={() => setNovo(true)} verFim={() => setFimVisto(false)} />}
        <p className="porco-rodape">Placar para o jogo dos porquinhos. Feito por <Link to="/">Wallace Barbosa</Link>.</p>
      </main>

      <AnimatePresence>
        {aviso && (
          <motion.div key={aviso.id} className="porco-aviso" role="status" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
            <span>{aviso.texto}</span>
            {aviso.desfaz && e.historico.length > 0 && aviso.ate === mudancas.current && <button type="button" onClick={() => faz({ tipo: 'desfazer' })}>Desfazer</button>}
          </motion.div>
        )}
      </AnimatePresence>

      {tour && <Tour key={tour} qual={tour} aoFechar={() => setTour(null)} />}

      <Janela aberta={painel} aoFechar={() => setPainel(false)} titulo="Placar ao vivo">
        <PainelSala codigo={sala} situacao={situacao} pessoas={pessoas} aoFechar={fechaSala} aoTrocar={() => { const c = novoCodigo(); gravar(CHAVE_SALA, c); ids.current.clear(); setSala(c); }} />
        <button type="button" className="porco-btn porco-fraco porco-largo" onClick={() => setPainel(false)}>Voltar ao placar</button>
      </Janela>

      <Janela aberta={regras} aoFechar={() => setRegras(false)} titulo="Regras">
        <Regras />
        <button type="button" className="porco-btn porco-principal porco-largo" onClick={() => setRegras(false)}>Entendi</button>
        <button type="button" className="porco-btn porco-fraco porco-largo" onClick={() => { setRegras(false); setTour(e.tela); }}>Rever o tour</button>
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
