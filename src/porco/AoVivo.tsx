import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Share2, Wifi, WifiOff } from 'lucide-react';
import { META } from './motor';
import { entraNaSala, linkDaSala, meuId, qrSvg, type Canal, type Placar, type Situacao } from './sala';
import { destravaSom, gravar, ler, somLigado, tocaAviso, useTelaAcesa, vibra } from './comum';
import { AvisoErro, inscreve, inscricaoAtual, temPush } from './aparelho';

const TEXTO_SITUACAO: Record<Situacao, string> = {
  conectando: 'Conectando…',
  ok: 'Ao vivo',
  caiu: 'Sem conexão, tentando de novo…',
  ocupada: 'Este código está aberto em outra aba',
  'sem-dono': 'Esperando o celular de quem marca…',
  'sem-suporte': 'Este navegador não faz sala ao vivo',
};

export function Selo({ s }: { s: Situacao }) {
  const ok = s === 'ok';
  return (
    <span className={`porco-selo${ok ? ' ok' : ''}`} role="status">
      {ok ? <Wifi size={15} aria-hidden /> : <WifiOff size={15} aria-hidden />}
      {TEXTO_SITUACAO[s]}
    </span>
  );
}

// Janela de quem marca: código grande, QR e link para os outros entrarem.
export function PainelSala({ codigo, situacao, pessoas, aoFechar, aoTrocar }: { codigo: string | null; situacao: Situacao; pessoas: number; aoFechar: () => void; aoTrocar: () => void }) {
  const [svg, setSvg] = useState('');
  const [copiado, setCopiado] = useState(false);
  const link = codigo ? linkDaSala(codigo) : '';
  useEffect(() => { if (link) qrSvg(link).then(setSvg).catch(() => setSvg('')); }, [link]);
  if (!codigo) return null;
  const podeMandar = 'share' in navigator;
  const compartilha = async () => {
    if (podeMandar) { navigator.share({ title: 'Pig Head ao vivo', text: `Entre no placar do Pig Head com o código ${codigo}`, url: link }).catch(() => {}); return; }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopiado(true); setTimeout(() => setCopiado(false), 2000);
  };
  return (
    <>
      <p className="porco-rotulo">Placar ao vivo</p>
      <h2>Chame a galera</h2>
      <p>Quem abrir o link coloca o nome e entra como jogador. Depois que a partida começa, quem chega só acompanha.</p>
      <div className="porco-sala">
        <div className="porco-qr" aria-hidden={!svg} dangerouslySetInnerHTML={{ __html: svg }} />
        <div>
          <span className="porco-rotulo">Código</span>
          <b className="porco-codigo">{codigo}</b>
          <Selo s={situacao} />
          <p className="porco-pessoas">{pessoas === 0 ? 'Ninguém conectado ainda' : pessoas === 1 ? '1 celular conectado' : `${pessoas} celulares conectados`}</p>
        </div>
      </div>
      <button type="button" className="porco-btn porco-principal porco-largo" onClick={compartilha}>
        {podeMandar ? <Share2 size={20} aria-hidden /> : copiado ? <Check size={20} aria-hidden /> : <Copy size={20} aria-hidden />}
        {podeMandar ? 'Mandar o link' : copiado ? 'Link copiado' : 'Copiar o link'}
      </button>
      {situacao === 'ocupada' && <button type="button" className="porco-btn porco-fraco porco-largo" onClick={aoTrocar}>Usar outro código</button>}
      <button type="button" className="porco-btn porco-fraco porco-largo" onClick={aoFechar}>Fechar a sala</button>
    </>
  );
}

// Tela de quem entrou pelo link: põe o nome, vira jogador e acompanha o placar.
export function Espectador({ codigo, aparelho }: { codigo: string; aparelho?: string }) {
  const id = useRef(aparelho || meuId()).current;
  const [placar, setPlacar] = useState<Placar | null>(null);
  const [situacao, setSituacao] = useState<Situacao>('conectando');
  const [nome, setNome] = useState(() => ler('porco:nome') ?? '');
  const [pediu, setPediu] = useState(false);
  const [soOlhando, setSoOlhando] = useState(false);
  const [alerta, setAlerta] = useState(0);
  const canal = useRef<Canal | null>(null);
  const anterior = useRef<Placar | null>(null);

  useEffect(() => {
    document.title = `Pig Head ao vivo · ${codigo}`;
    const c = entraNaSala(codigo, id, (m) => { if (m.t === 'placar') setPlacar(m.placar); }, setSituacao);
    canal.current = c;
    return () => c.fechar();
  }, [codigo, id]);

  // Chegou a vez deste celular: vibra (Android), toca um aviso e pisca a tela (iPhone não vibra).
  useEffect(() => {
    const antes = anterior.current;
    anterior.current = placar;
    if (!placar || placar.voce < 0) return;
    const minha = placar.ativo && placar.vez === placar.voce;
    const eraMinha = !!antes && antes.ativo && antes.vez === antes.voce;
    if (minha && !eraMinha) { vibra([220, 90, 220]); tocaAviso(); setAlerta((n) => n + 1); }
    if (placar.fim && !antes?.fim && placar.fim.indice === placar.voce) vibra([60, 60, 60, 60, 300]);
  }, [placar]);

  useTelaAcesa(situacao === 'ok' && !!placar);

  // O pedido para entrar volta a valer quando a pessoa já entrou, quando a partida muda de tela
  // ou quando ninguém respondeu em alguns segundos (a mensagem pode ter se perdido na conexão).
  const voce = placar?.voce ?? -1;
  const tela = placar?.tela;
  useEffect(() => { setPediu(false); }, [voce, tela]);
  useEffect(() => { if (!pediu) return undefined; const t = setTimeout(() => setPediu(false), 6000); return () => clearTimeout(t); }, [pediu]);

  // O navegador só libera som depois de um toque. Quem volta para a página já como jogador
  // não passa pelo botão Entrar, então o primeiro toque em qualquer lugar liga o som do aviso.
  const [som, setSom] = useState(somLigado);
  useEffect(() => {
    const liga = () => { destravaSom(); setTimeout(() => setSom(somLigado()), 100); };
    document.addEventListener('pointerdown', liga, { once: true });
    return () => document.removeEventListener('pointerdown', liga);
  }, []);
  const semVibrar = !('vibrate' in navigator);

  // Quem marca precisa saber se esta página está na frente: escondida, o aviso vai por notificação.
  useEffect(() => {
    if (situacao !== 'ok') return undefined;
    const conta = () => canal.current?.enviar({ t: 'visivel', id, v: document.visibilityState === 'visible' });
    conta();
    document.addEventListener('visibilitychange', conta);
    return () => document.removeEventListener('visibilitychange', conta);
  }, [situacao, id]);

  // Aviso com a tela apagada: depois de ligado uma vez, a inscrição vai de novo a cada conexão.
  const [push, setPush] = useState<'desligado' | 'ligando' | 'ligado'>(() => (ler('porco:push') === '1' ? 'ligado' : 'desligado'));
  const [pushErro, setPushErro] = useState('');
  useEffect(() => {
    if (situacao !== 'ok' || push !== 'ligado') return;
    inscricaoAtual().then((sub) => { if (sub) canal.current?.enviar({ t: 'push', id, sub }); else setPush('desligado'); });
  }, [situacao, push, id]);
  const ligaPush = async () => {
    setPushErro('');
    setPush('ligando');
    try {
      const sub = await inscreve();
      canal.current?.enviar({ t: 'push', id, sub });
      gravar('porco:push', '1');
      setPush('ligado');
    } catch (err) {
      setPush('desligado');
      setPushErro(err instanceof AvisoErro ? err.message : 'Não deu para ligar o aviso agora.');
    }
  };

  const entrar = () => {
    const n = nome.trim();
    if (!n) return;
    destravaSom();
    setTimeout(() => setSom(somLigado()), 100);
    gravar('porco:nome', n);
    canal.current?.enviar({ t: 'entrar', id, nome: n });
    setPediu(true);
  };

  const souJogador = !!placar && placar.voce >= 0;
  const podeEntrar = placar?.tela === 'preparo' && !souJogador && !soOlhando;
  const j = placar?.jogadores[placar.vez];
  const minhaVez = !!placar && placar.ativo && souJogador && placar.vez === placar.voce;
  const total = (j?.total ?? 0) + (placar?.rodada ?? 0);

  return (
    <main id="conteudo" className={`porco-miolo porco-espectador${minhaVez ? ' minha-vez' : ''}`}>
      <div className="porco-espectador-topo"><span className="porco-rotulo">Sala {codigo}</span><Selo s={situacao} /></div>

      {!placar ? (
        <section className="porco-cartao porco-vez"><p>{situacao === 'sem-dono' ? 'O celular de quem marca ainda não abriu a sala. Assim que abrir, o placar aparece aqui.' : 'Buscando o placar…'}</p></section>
      ) : podeEntrar ? (
        <section className="porco-cartao porco-preparo" aria-labelledby="entrar">
          <h2 id="entrar">Vai jogar?</h2>
          <p className="porco-nota">Coloque seu nome para entrar na partida. Seu celular avisa quando for a sua vez.</p>
          <form className="porco-novo" onSubmit={(ev) => { ev.preventDefault(); entrar(); }}>
            <input value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Seu nome" aria-label="Seu nome" maxLength={24} autoComplete="given-name" enterKeyHint="go" />
            <button type="submit" className="porco-btn porco-principal" disabled={!nome.trim() || pediu}>{pediu ? 'Entrando…' : 'Entrar'}</button>
          </form>
          <button type="button" className="porco-btn porco-fraco porco-largo" onClick={() => { destravaSom(); setSoOlhando(true); }}>Só assistir</button>
        </section>
      ) : (
        <>
          <AnimatePresence>
            {minhaVez && (
              <motion.div key={alerta} className="porco-sua-vez" role="alert" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
                Sua vez!
              </motion.div>
            )}
          </AnimatePresence>
          {souJogador && push !== 'ligado' && (temPush() || semVibrar) && (
            <div className="porco-cartao porco-push">
              <p>Quer o aviso da sua vez mesmo com a tela apagada?</p>
              <button type="button" className="porco-btn porco-principal porco-largo" disabled={push === 'ligando'} onClick={ligaPush}>{push === 'ligando' ? 'Ligando…' : 'Avisar por notificação'}</button>
              {pushErro && <p className="porco-nota" role="alert">{pushErro}</p>}
            </div>
          )}
          {souJogador && semVibrar && !som && (
            <button type="button" className="porco-btn porco-fraco porco-largo" onClick={() => { destravaSom(); setTimeout(() => setSom(somLigado()), 100); }}>Ligar o som do aviso de vez</button>
          )}
          <section className="porco-cartao porco-vez" aria-labelledby="vez-ao-vivo">
            <p className="porco-rotulo">{placar.fim ? 'Fim de jogo' : placar.tela === 'preparo' ? 'Esperando começar' : placar.ativo ? 'Vez de' : 'Partida parada'}</p>
            <h2 id="vez-ao-vivo">{placar.fim ? `${placar.fim.vencedor} venceu!` : placar.tela === 'preparo' ? `${placar.jogadores.length} na sala` : minhaVez ? 'Você' : j?.nome ?? '—'}</h2>
            {placar.tela === 'jogo' && !placar.fim && (
              <>
                <div className="porco-rodada" aria-live="polite" aria-atomic="true">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.b key={placar.rodada} initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>{placar.rodada}</motion.b>
                  </AnimatePresence>
                  <span>pontos nesta rodada</span>
                </div>
                <div className="porco-barra" aria-hidden>
                  <i className="feito" style={{ width: `${Math.min(j?.total ?? 0, META)}%` }} />
                  <i className="rodada" style={{ width: `${Math.max(0, Math.min(total, META) - Math.min(j?.total ?? 0, META))}%` }} />
                </div>
                <p className="porco-meta"><span>Tem {j?.total ?? 0}</span><span>Se parar: <b>{total}</b> / {META}</span></p>
              </>
            )}
            {!souJogador && placar.tela === 'jogo' && <p className="porco-nota">Você está assistindo. Quem marca os pontos é o celular que abriu a sala.</p>}
          </section>
          <section className="porco-cartao" aria-labelledby="placar-ao-vivo">
            <h2 id="placar-ao-vivo" className="porco-sub">Placar</h2>
            <ol className="porco-placar">
              {placar.jogadores.map((p, i) => (
                <motion.li layout key={`${i}-${p.nome}`} className={i === placar.vez && placar.ativo ? 'agora' : undefined}>
                  <span className="porco-nome">{p.nome}{i === placar.voce && <small className="porco-voce">você</small>}</span>
                  <span className="porco-mini" aria-hidden><i style={{ width: `${Math.min(p.total, META)}%` }} /></span>
                  <b>{p.total}</b>
                </motion.li>
              ))}
            </ol>
          </section>
        </>
      )}
    </main>
  );
}
