// Sala ao vivo do Pig Head: um celular marca os pontos (o "dono" da sala) e os outros entram
// pelo código ou pelo QR, põem o nome e acompanham o placar.
//
// Transporte: WebRTC direto entre os aparelhos, com PeerJS (o mesmo que o Tributo já usa).
// O servidor público do PeerJS só apresenta os aparelhos; o placar passa de um celular para o
// outro, sem servidor nosso, sem conta nova e sem custo. Quem marca é a única fonte da verdade:
// os outros só recebem o placar e pedem para entrar.
//
// A interface Canal separa o jogo do transporte. Para trocar por WebSocket (um Durable Object
// do Cloudflare, por exemplo), basta outra classe com abrir/enviar/fechar.
import type { Estado, Fim, Jogador } from './motor';

export const PREFIXO = 'pighead-sala-';
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem 0/O, 1/I/L, que confundem no grito
const LIB = '/tributo/vendor/peerjs.min.js';
const QR = '/tributo/vendor/qrcode.js';

export const novoCodigo = (sorteio = Math.random) => Array.from({ length: 4 }, () => LETRAS[Math.floor(sorteio() * LETRAS.length)]).join('');
export const codigoValido = (c: string) => new RegExp(`^[${LETRAS}]{4}$`).test(c);
export const linkDaSala = (codigo: string, origem = location.origin) => `${origem}/porco?sala=${codigo}`;

// O que cada aparelho da sala recebe. "voce" é o índice do jogador daquele aparelho, se houver.
export interface Placar {
  tela: Estado['tela'];
  jogadores: Pick<Jogador, 'nome' | 'total'>[];
  vez: number;
  rodada: number;
  ativo: boolean;
  fim: Fim | null;
  voce: number;
}

export interface Inscricao { endpoint: string; keys: { p256dh: string; auth: string } }

export type Mensagem =
  | { t: 'placar'; placar: Placar }
  | { t: 'entrar'; id: string; nome: string }
  | { t: 'ola'; id: string }
  | { t: 'push'; id: string; sub: Inscricao } // quem assiste quer o aviso da vez com a tela apagada
  | { t: 'visivel'; id: string; v: boolean }; // a página de quem assiste está na frente ou escondida

export function placarPara(e: Estado, id: string | undefined): Placar {
  return {
    tela: e.tela,
    jogadores: e.jogadores.map(({ nome, total }) => ({ nome, total })),
    vez: e.vez,
    rodada: e.rodada,
    ativo: e.ativo,
    fim: e.fim,
    voce: id ? e.jogadores.findIndex((j) => j.id === id) : -1,
  };
}

// O formato da inscrição de push; quem confere os serviços permitidos de verdade é o servidor.
const B64 = /^[A-Za-z0-9_-]{16,200}={0,2}$/;
function inscricaoOk(x: unknown): x is Inscricao {
  const i = x as Inscricao;
  return !!i && typeof i.endpoint === 'string' && i.endpoint.length < 1000 && i.endpoint.startsWith('https://') && !!i.keys && B64.test(i.keys.p256dh ?? '') && B64.test(i.keys.auth ?? '');
}

// Confere o que chega de outro aparelho: só aceita o formato combinado, com limites.
export function leMensagem(d: unknown): Mensagem | null {
  if (!d || typeof d !== 'object') return null;
  const m = d as Record<string, unknown>;
  const id = typeof m.id === 'string' && /^[\w-]{6,40}$/.test(m.id) ? m.id : null;
  if (m.t === 'ola' && id) return { t: 'ola', id };
  if (m.t === 'visivel' && id && typeof m.v === 'boolean') return { t: 'visivel', id, v: m.v };
  if (m.t === 'push' && id && inscricaoOk(m.sub)) return { t: 'push', id, sub: m.sub };
  if (m.t === 'entrar' && id && typeof m.nome === 'string' && m.nome.trim()) return { t: 'entrar', id, nome: m.nome.slice(0, 24) };
  if (m.t === 'placar' && m.placar && typeof m.placar === 'object') {
    const p = m.placar as Placar;
    if (Array.isArray(p.jogadores) && p.jogadores.every((j) => typeof j?.nome === 'string' && Number.isFinite(j?.total)) && Number.isInteger(p.vez)) return { t: 'placar', placar: p };
  }
  return null;
}

// O app instalado na tela de início abre com ?aparelho=ID: no iPhone ele tem memória separada do Safari,
// então adota o id que veio no endereço para continuar sendo o mesmo jogador.
export function adotaAparelho(veio: string | null) {
  if (veio && /^[\w-]{6,40}$/.test(veio)) { try { localStorage.setItem('porco:aparelho', veio); } catch { /* vale só agora */ } return veio; }
  return meuId();
}

// Cada aparelho tem um id fixo, guardado nele, para voltar à sala como o mesmo jogador.
export function meuId(): string {
  const k = 'porco:aparelho';
  try {
    const ja = localStorage.getItem(k);
    if (ja) return ja;
    const novo = crypto.randomUUID();
    localStorage.setItem(k, novo);
    return novo;
  } catch {
    return crypto.randomUUID();
  }
}

// ---------- carregar as bibliotecas só quando alguém usa a sala ----------
interface ConexaoPeer { open: boolean; peer: string; send(d: unknown): void; close(): void; on(ev: string, f: (x?: unknown) => void): void }
interface PeerJs { destroyed: boolean; on(ev: string, f: (x?: unknown) => void): void; connect(id: string, o?: object): ConexaoPeer; reconnect(): void; destroy(): void }
type CriaPeer = new (id?: string | object, o?: object) => PeerJs;
declare global { interface Window { Peer?: CriaPeer; qrcode?: (tipo: number, nivel: string) => { addData(s: string): void; make(): void; createSvgTag(o: object): string } } }

const scripts = new Map<string, Promise<void>>();
function script(src: string) {
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => ok();
      s.onerror = () => { scripts.delete(src); erro(new Error('não carregou ' + src)); };
      document.head.append(s);
    }));
  }
  return scripts.get(src)!;
}

export async function qrSvg(texto: string) {
  await script(QR);
  const qr = window.qrcode!(0, 'M');
  qr.addData(texto);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'Código para entrar na sala' });
}

export type Situacao = 'conectando' | 'ok' | 'caiu' | 'ocupada' | 'sem-dono' | 'sem-suporte';

// conectados: os aparelhos ligados agora (só quem marca sabe). Serve para decidir quando mandar o aviso por notificação.
export interface Canal { enviar(m: Mensagem, para?: string): void; fechar(): void; conectados?(): Set<string> }

const tipoDoErro = (x: unknown) => (x && typeof x === 'object' && 'type' in x ? String((x as { type: unknown }).type) : '');
const rede = (t: string) => ['network', 'server-error', 'socket-error', 'socket-closed'].includes(t);

// Quem marca: abre a sala com o código e guarda quem está ligado, por id de aparelho.
function abreSalaPeer(codigo: string, aoReceber: (m: Mensagem, de: string) => void, aoMudar: (s: Situacao, pessoas: number) => void): Canal {
  let fechada = false;
  let tentativas = 0;
  let peer: PeerJs | null = null;
  const conexoes = new Map<ConexaoPeer, string>(); // conexão -> id do aparelho (depois do "ola")
  const avisa = (s: Situacao) => aoMudar(s, conexoes.size);

  const abre = async () => {
    if (fechada) return;
    avisa('conectando');
    try { await script(LIB); } catch { avisa('caiu'); setTimeout(abre, 4000); return; }
    if (!window.Peer) { avisa('sem-suporte'); return; }
    const p = new window.Peer(PREFIXO + codigo, { debug: 0 });
    peer = p;
    p.on('open', () => { tentativas = 0; avisa('ok'); });
    p.on('connection', (x) => {
      const c = x as ConexaoPeer;
      c.on('data', (d) => {
        const m = leMensagem(d);
        if (!m || m.t === 'placar') return;
        // Cada conexão fica presa ao primeiro id que mandou: ninguém se passa por outro aparelho
        // nem cria vários jogadores pela mesma conexão.
        const dono = conexoes.get(c);
        if (dono && dono !== m.id) return;
        conexoes.set(c, m.id);
        avisa('ok');
        aoReceber(m, m.id);
      });
      const sai = () => { if (conexoes.delete(c)) avisa('ok'); };
      c.on('close', sai);
      c.on('error', sai);
    });
    p.on('disconnected', () => { if (!fechada && !p.destroyed) { avisa('caiu'); try { p.reconnect(); } catch { /* tenta de novo no erro */ } } });
    p.on('error', (err) => {
      if (fechada) return;
      const t = tipoDoErro(err);
      if (t === 'peer-unavailable') return;
      if (t === 'unavailable-id') {
        // o código ficou preso (página recarregada) ou está aberto noutra aba
        // O servidor do PeerJS leva um tempo para soltar o código de uma página que fechou de repente.
        // Tenta por cerca de um minuto e meio; se continuar preso, quem marca pode trocar o código.
        p.destroy();
        if (++tentativas >= 14) { avisa('ocupada'); return; }
        avisa('conectando');
        setTimeout(abre, Math.min(8000, 2500 + tentativas * 1000));
        return;
      }
      if (t === 'browser-incompatible') { avisa('sem-suporte'); return; }
      avisa('caiu');
      if (p.destroyed || rede(t)) { try { p.destroy(); } catch { /* ok */ } setTimeout(abre, Math.min(10000, 1500 * ++tentativas)); }
    });
  };
  abre();

  return {
    enviar(m, para) {
      for (const [c, id] of conexoes) if (c.open && (!para || para === id)) { try { c.send(m); } catch { /* caiu: sai no close */ } }
    },
    fechar() { fechada = true; try { peer?.destroy(); } catch { /* ok */ } },
    conectados() { return new Set([...conexoes].filter(([c]) => c.open).map(([, id]) => id)); },
  };
}

// Quem assiste: liga na sala e tenta de novo sozinho se a conexão cair.
function entraNaSalaPeer(codigo: string, id: string, aoReceber: (m: Mensagem) => void, aoMudar: (s: Situacao) => void): Canal {
  let fechada = false;
  let espera = 1500;
  let relogio = 0;
  let peer: PeerJs | null = null;
  let conexao: ConexaoPeer | null = null;
  const depois = (f: () => void) => { clearTimeout(relogio); relogio = window.setTimeout(f, espera); espera = Math.min(8000, espera * 1.6); };

  const liga = () => {
    if (fechada || !peer || peer.destroyed) return;
    clearTimeout(relogio);
    // Solta a conexão antiga antes de fechar: o "close" dela não pode agendar outra tentativa.
    const velha = conexao;
    conexao = null;
    try { velha?.close(); } catch { /* ok */ }
    const c = peer.connect(PREFIXO + codigo, { serialization: 'json', reliable: true });
    conexao = c;
    c.on('open', () => { clearTimeout(relogio); espera = 1500; aoMudar('ok'); c.send({ t: 'ola', id } satisfies Mensagem); });
    c.on('data', (d) => { const m = leMensagem(d); if (m) aoReceber(m); });
    c.on('close', () => { if (!fechada && conexao === c) { aoMudar('caiu'); depois(liga); } });
  };
  const abre = async () => {
    if (fechada) return;
    aoMudar('conectando');
    try { await script(LIB); } catch { aoMudar('caiu'); depois(abre); return; }
    if (!window.Peer) { aoMudar('sem-suporte'); return; }
    const p = new window.Peer({ debug: 0 });
    peer = p;
    p.on('open', liga);
    p.on('disconnected', () => { if (!fechada && !p.destroyed) { try { p.reconnect(); } catch { /* ok */ } } });
    p.on('error', (err) => {
      if (fechada) return;
      const t = tipoDoErro(err);
      if (t === 'browser-incompatible') { aoMudar('sem-suporte'); return; }
      if (t === 'peer-unavailable') { aoMudar('sem-dono'); depois(liga); return; }
      aoMudar('caiu');
      if (p.destroyed || rede(t)) { try { p.destroy(); } catch { /* ok */ } depois(abre); }
    });
  };
  abre();
  // Ao voltar para a aba, tenta na hora em vez de esperar o próximo intervalo.
  const volta = () => { if (document.visibilityState === 'visible' && !conexao?.open) { espera = 1500; if (peer && !peer.destroyed) liga(); else abre(); } };
  document.addEventListener('visibilitychange', volta);

  return {
    enviar(m) { if (conexao?.open) { try { conexao.send(m); } catch { /* ok */ } } },
    fechar() { fechada = true; clearTimeout(relogio); document.removeEventListener('visibilitychange', volta); try { peer?.destroy(); } catch { /* ok */ } },
  };
}

// ---------- servidor próprio (Cloudflare, opcional) ----------
// Com o endereço em /porco-nuvem.json, a sala passa também por um Durable Object (porco/nuvem): não cai quando
// o celular de quem marca bloqueia a tela por um instante e funciona em redes que barram a ligação direta.
// A ligação direta (PeerJS) continua aberta ao mesmo tempo, como reserva: todos os aparelhos usam os dois
// caminhos, então ninguém fica num caminho diferente do de quem marca. As mensagens repetidas não fazem mal:
// o placar é o mesmo e entrar de novo com o mesmo aparelho não duplica ninguém.
let nuvem: Promise<string | null> | null = null;
export function enderecoDaNuvem() {
  nuvem ??= fetch('/porco-nuvem.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { ws?: unknown } | null) => (typeof d?.ws === 'string' && /^wss:\/\/[\w.-]+(\/[\w./-]*)?$/.test(d.ws) ? d.ws.replace(/\/$/, '') : null))
    .catch(() => null);
  return nuvem;
}

// Código 4000: o servidor trocou esta conexão por outra do mesmo aparelho (outra aba). Não tenta de novo,
// senão as duas abas ficariam se derrubando. 4003: a sala pertence a outro celular.
const SUBSTITUIDO = 4000;
const NAO_E_DONO = 4003;

function socket(url: string, aoAbrir: () => void, aoReceber: (d: unknown) => void, aoCair: (codigo: number) => void) {
  let fechado = false;
  let ws: WebSocket | null = null;
  let falhas = 0;
  let relogio = 0;
  const liga = () => {
    if (fechado) return;
    const w = new WebSocket(url);
    ws = w;
    w.onopen = () => { falhas = 0; aoAbrir(); };
    w.onmessage = (e) => { try { aoReceber(JSON.parse(String(e.data))); } catch { /* ignora */ } };
    w.onclose = (e) => {
      if (fechado || ws !== w) return;
      aoCair(e.code);
      if (e.code === SUBSTITUIDO || e.code === NAO_E_DONO) { fechado = true; return; }
      relogio = window.setTimeout(liga, Math.min(8000, 1000 * 2 ** Math.min(falhas, 3)));
      falhas += 1;
    };
  };
  liga();
  const volta = () => { if (document.visibilityState === 'visible' && ws?.readyState === WebSocket.CLOSED && !fechado) { clearTimeout(relogio); liga(); } };
  document.addEventListener('visibilitychange', volta);
  return {
    envia(d: unknown) { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(d)); },
    fecha() { fechado = true; clearTimeout(relogio); document.removeEventListener('visibilitychange', volta); ws?.close(); },
  };
}

// O segredo de quem abriu a sala: o servidor só aceita outro "dono" com o mesmo segredo.
function segredoDaSala(codigo: string) {
  const k = 'porco:segredo:' + codigo;
  try {
    const ja = localStorage.getItem(k);
    if (ja) return ja;
    const novo = crypto.randomUUID();
    localStorage.setItem(k, novo);
    return novo;
  } catch {
    return crypto.randomUUID();
  }
}

function abreSalaWs(base: string, codigo: string, aoReceber: (m: Mensagem, de: string) => void, aoMudar: (s: Situacao, pessoas: number) => void): Canal {
  const ligados = new Set<string>();
  aoMudar('conectando', 0);
  const s = socket(`${base}/sala/${codigo}?papel=dono&segredo=${encodeURIComponent(segredoDaSala(codigo))}`, () => aoMudar('ok', ligados.size), (d) => {
    const x = d as { de?: unknown; m?: unknown; saiu?: boolean };
    if (typeof x?.de !== 'string') return;
    if (x.saiu) { ligados.delete(x.de); aoMudar('ok', ligados.size); return; }
    const m = leMensagem(x.m);
    if (!m || m.t === 'placar' || m.id !== x.de) return; // o servidor diz quem mandou; o id da mensagem tem de bater
    ligados.add(x.de);
    aoMudar('ok', ligados.size);
    aoReceber(m, x.de);
  }, (codigo) => { ligados.clear(); aoMudar(codigo === SUBSTITUIDO || codigo === NAO_E_DONO ? 'ocupada' : 'caiu', 0); });
  return {
    enviar(m, para) { s.envia({ para, m }); },
    fechar() { s.fecha(); },
    conectados() { return new Set(ligados); },
  };
}

function entraNaSalaWs(base: string, codigo: string, id: string, aoReceber: (m: Mensagem) => void, aoMudar: (s: Situacao) => void): Canal {
  aoMudar('conectando');
  const s = socket(`${base}/sala/${codigo}?papel=ver&id=${encodeURIComponent(id)}`, () => {}, (d) => {
    const x = d as { dono?: boolean; m?: unknown };
    if (typeof x?.dono === 'boolean') {
      aoMudar(x.dono ? 'ok' : 'sem-dono');
      if (x.dono) s.envia({ t: 'ola', id } satisfies Mensagem);
      return;
    }
    const m = leMensagem(x.m);
    if (m) aoReceber(m);
  }, (codigo) => aoMudar(codigo === SUBSTITUIDO ? 'ocupada' : 'caiu'));
  return { enviar(m) { s.envia(m); }, fechar() { s.fecha(); } };
}

// A situação que aparece é a do melhor caminho: basta um estar ligado para a sala estar ao vivo.
const ORDEM: Situacao[] = ['ok', 'conectando', 'sem-dono', 'caiu', 'ocupada', 'sem-suporte'];
function melhor(estados: Situacao[]) { return ORDEM.find((s) => estados.includes(s)) ?? 'caiu'; }

// Junta dois caminhos num canal só.
function juntos(cria: (ponte: (qual: number) => (s: Situacao) => void) => Canal[], aoMudar: (s: Situacao) => void): Canal {
  const estados: Situacao[] = [];
  const canais = cria((qual) => (s) => { estados[qual] = s; aoMudar(melhor(estados.filter(Boolean))); });
  return {
    enviar(m, para) { for (const c of canais) c.enviar(m, para); },
    fechar() { for (const c of canais) c.fechar(); },
    conectados() { return new Set(canais.flatMap((c) => [...(c.conectados?.() ?? [])])); },
  };
}

function adiado(cria: Promise<Canal>): Canal {
  let canal: Canal | null = null;
  let fechado = false;
  cria.then((c) => { if (fechado) c.fechar(); else canal = c; });
  return {
    enviar(m, para) { canal?.enviar(m, para); },
    fechar() { fechado = true; canal?.fechar(); },
    conectados() { return canal?.conectados?.() ?? new Set(); },
  };
}

export function abreSala(codigo: string, aoReceber: (m: Mensagem, de: string) => void, aoMudar: (s: Situacao, pessoas: number) => void): Canal {
  return adiado(enderecoDaNuvem().then((ws) => {
    if (!ws) return abreSalaPeer(codigo, aoReceber, aoMudar);
    const pessoas: number[] = [];
    let canal: Canal | null = null;
    // A contagem de celulares é a união dos dois caminhos (o mesmo aparelho pode estar nos dois).
    const conta = () => canal?.conectados?.().size ?? Math.max(0, ...pessoas);
    canal = juntos((ponte) => [
      abreSalaWs(ws, codigo, aoReceber, (s, n) => { pessoas[0] = n; ponte(0)(s); }),
      abreSalaPeer(codigo, aoReceber, (s, n) => { pessoas[1] = n; ponte(1)(s); }),
    ], (s) => aoMudar(s, conta()));
    return canal;
  }));
}

export function entraNaSala(codigo: string, id: string, aoReceber: (m: Mensagem) => void, aoMudar: (s: Situacao) => void): Canal {
  return adiado(enderecoDaNuvem().then((ws) => (ws
    ? juntos((ponte) => [entraNaSalaWs(ws, codigo, id, aoReceber, ponte(0)), entraNaSalaPeer(codigo, id, aoReceber, ponte(1))], aoMudar)
    : entraNaSalaPeer(codigo, id, aoReceber, aoMudar))));
}
