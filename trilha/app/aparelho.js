/* Trilha no celular: instalar na tela de início e lembrete de estudo por notificação (Web Push).
   Carregado só quando precisa (Ajustes ou o aviso da tela Hoje), para não pesar na abertura.
   O lembrete é deste aparelho: fica guardado aqui e no servidor (netlify/lib/lembrete.mts), não no progresso da conta. */
const K = 'trilha.lembrete.v1', DICA = 'trilha.dica.';
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const por = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const hoje = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const $ = (s, r = document) => r.querySelector(s);

export const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const celular = () => matchMedia('(pointer: coarse)').matches;
const android = () => /Android/.test(navigator.userAgent);
const temPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const config = () => ({ on: false, hora: '19:00', dias: [0, 1, 2, 3, 4, 5, 6], so: true, ult: '', seq: 0, sinc: '', ...(ler(K) || {}) });

/* ---------- servidor ---------- */
class Aviso extends Error {}
const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
async function pede(rota, metodo, corpo) {
  let r;
  try { r = await fetch('/trilha/api/' + rota, { method: metodo, headers: corpo ? { 'content-type': 'application/json' } : {}, body: corpo && JSON.stringify(corpo) }); }
  catch { throw new Aviso('Sem internet agora. Tente de novo daqui a pouco.'); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Aviso(d?.erro || 'O servidor não respondeu. Tente de novo.');
  return d;
}
async function inscricao(criar) {
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && criar) {
    const { chave } = await pede('lembrete/chave', 'GET');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(chave) });
  }
  return sub;
}
async function envia(c) {
  const sub = await inscricao(true);
  await pede('lembrete', 'PUT', { sub: sub.toJSON(), hora: c.hora, dias: c.dias, so: c.so, ult: c.ult, seq: c.seq, fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo' });
  c.sinc = hoje(); por(K, c);
}

// Liga o lembrete. Só aqui o navegador pede a permissão, e sempre depois de um toque da pessoa.
export async function ligar(extra = {}) {
  if (!temPush()) throw new Aviso(ios() && !instalado() ? 'No iPhone, instale a Trilha na tela de início primeiro. O passo a passo está em Ajustes.' : 'Este navegador não mostra notificações.');
  const p = await Notification.requestPermission();
  if (p !== 'granted') throw new Aviso(p === 'denied' ? 'As notificações estão bloqueadas para este site. Libere nos ajustes do navegador e tente de novo.' : 'Para o lembrete chegar, toque em Permitir quando o celular perguntar.');
  const c = { ...config(), ...extra, on: true };
  await envia(c);
  return c;
}
export async function desligar() {
  const c = config(); c.on = false; por(K, c);
  const sub = await inscricao(false).catch(() => null);
  if (sub) { await pede('lembrete', 'DELETE', { endpoint: sub.endpoint }).catch(() => null); await sub.unsubscribe().catch(() => null); }
}
// Chamado pelo app quando a pessoa estuda: o servidor fica sabendo da sequência e não avisa à toa.
export function estudou(ult, seq) {
  const c = config();
  if (!c.on || (c.ult === ult && c.seq === seq)) return;
  c.ult = ult; c.seq = seq; por(K, c);
  if (Notification.permission === 'granted') envia(c).catch(() => null);
}
// Ao abrir o app, uma vez por dia: renova a inscrição (o navegador pode trocá-la) e liga o lembrete à conta, se a pessoa entrou.
export function aoAbrir(ult, seq) {
  const c = config();
  if (!c.on || !temPush()) return;
  if (Notification.permission !== 'granted') { c.on = false; por(K, c); return; }
  if (c.sinc !== hoje() || c.ult !== ult || c.seq !== seq) { c.ult = ult; c.seq = seq; envia(c).catch(() => null); }
}

/* ---------- instalar ---------- */
const COMPARTILHAR = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-4px"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>';
const passosIos = `<ol class="passos"><li>Abra a Trilha no Safari e toque em <strong>Compartilhar</strong> ${COMPARTILHAR}, na barra de baixo.</li><li>Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.</li><li>Toque em <strong>Adicionar</strong>. Depois, abra a Trilha sempre pelo ícone do bonde.</li></ol><p class="mut sm">Precisa do iOS 16.4 ou mais novo. Só assim o iPhone deixa o lembrete chegar.</p>`;
export async function instalar() {
  const p = window.trilhaInstalar;
  if (!p) return false;
  window.trilhaInstalar = null;
  p.prompt();
  return (await p.userChoice).outcome === 'accepted';
}

// Seção "Trilha no celular" em Ajustes.
export function montarInstalar(el, toast) {
  const desenha = () => {
    if (instalado()) { el.innerHTML = '<p>A Trilha já está instalada neste aparelho. Abra pelo ícone do bonde na tela de início.</p>'; return; }
    if (window.trilhaInstalar) {
      el.innerHTML = '<p>Instale a Trilha e abra direto da tela de início, em tela cheia, como um app.</p><div class="row"><button class="btn p" id="inst">Instalar a Trilha</button></div>';
      $('#inst', el).onclick = async () => { if (await instalar()) toast('Pronto. A Trilha está na sua tela de início'); desenha(); };
      return;
    }
    el.innerHTML = ios() ? passosIos
      : android() ? '<p>No Chrome, toque no menu <strong>⋮</strong> e escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</p>'
      : '<p>No Chrome ou no Edge, use o botão de instalar que aparece na barra de endereço. No celular, a Trilha fica ainda melhor instalada na tela de início.</p>';
  };
  desenha();
  window.addEventListener('trilha:instalavel', desenha);
  window.addEventListener('appinstalled', desenha);
}

/* ---------- lembrete em Ajustes ---------- */
const DIAS = [[1, 'S', 'Segunda'], [2, 'T', 'Terça'], [3, 'Q', 'Quarta'], [4, 'Q', 'Quinta'], [5, 'S', 'Sexta'], [6, 'S', 'Sábado'], [0, 'D', 'Domingo']];
const resumo = (c) => `O aviso chega às ${c.hora}${c.dias.length === 7 ? ', todos os dias' : ''}${c.so ? ', só se você ainda não tiver estudado' : ''}.`;
export function montarLembrete(el, { toast, ult, seq }) {
  const c = config();
  if (!temPush()) {
    el.innerHTML = ios() && !instalado()
      ? `<p>No iPhone, o lembrete só funciona com a Trilha instalada na tela de início. Leva menos de um minuto:</p>${passosIos}<p class="mut sm">Depois de instalar, abra a Trilha pelo ícone e volte aqui em Ajustes para ligar o lembrete.</p>`
      : '<p class="mut">Este navegador não mostra notificações. No celular, use o Chrome ou instale a Trilha na tela de início.</p>';
    return;
  }
  const bloqueado = Notification.permission === 'denied';
  el.innerHTML = `<label class="chave"><input type="checkbox" role="switch" id="lon"${c.on && !bloqueado ? ' checked' : ''}><span><strong>Me lembrar de estudar</strong><span class="mut sm">Um aviso por dia, no horário que você escolher. Funciona mesmo com a Trilha fechada.</span></span></label>
  <div id="lop" class="stack"${c.on && !bloqueado ? '' : ' hidden'}>
   <div class="field"><label for="lh">Horário</label><input id="lh" type="time" step="900" value="${c.hora}"></div>
   <fieldset class="dias"><legend>Dias da semana</legend>${DIAS.map(([n, l, nome]) => `<label title="${nome}"><input type="checkbox" value="${n}" aria-label="${nome}"${c.dias.includes(n) ? ' checked' : ''}><span aria-hidden="true">${l}</span></label>`).join('')}</fieldset>
   <label class="marca"><input type="checkbox" id="lso"${c.so ? ' checked' : ''}> Só lembrar se eu ainda não tiver estudado no dia</label>
   <div class="row"><button class="btn" id="lte" type="button">Enviar um teste agora</button></div>
  </div>
  <p class="sm" id="lst" role="status">${bloqueado ? 'As notificações estão bloqueadas para este site. Libere nos ajustes do navegador (Notificações) e volte aqui.' : c.on ? resumo(c) : ''}</p>`;
  const st = $('#lst', el), op = $('#lop', el), on = $('#lon', el);
  const msg = (t) => { st.textContent = t; };
  const salva = async () => {
    const n = config();
    n.hora = $('#lh', el).value || '19:00';
    n.dias = [...el.querySelectorAll('.dias input:checked')].map((i) => +i.value);
    n.so = $('#lso', el).checked;
    if (!n.dias.length) { msg('Escolha pelo menos um dia.'); return; }
    n.ult = ult; n.seq = seq;
    try { await envia(n); msg('Salvo. ' + resumo(n)); } catch (e) { msg(e instanceof Aviso ? e.message : 'Não consegui salvar agora. Tente de novo.'); }
  };
  on.onchange = async () => {
    on.disabled = true;
    if (on.checked) {
      msg('Ligando o lembrete…');
      try { const n = await ligar({ ult, seq }); op.hidden = false; msg('Pronto. ' + resumo(n)); toast('Lembrete ligado'); }
      catch (e) { on.checked = false; msg(e instanceof Aviso ? e.message : 'Não consegui ligar agora. Tente de novo.'); }
    } else {
      await desligar(); op.hidden = true; msg('Lembrete desligado.');
    }
    on.disabled = false;
  };
  $('#lh', el).onchange = salva; $('#lso', el).onchange = salva;
  el.querySelectorAll('.dias input').forEach((i) => { i.onchange = salva; });
  $('#lte', el).onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; msg('Enviando…');
    try { const sub = await inscricao(false); if (!sub) throw new Aviso('Ligue o lembrete antes de testar.'); await pede('lembrete/teste', 'POST', { endpoint: sub.endpoint }); msg('Enviado. O aviso deve aparecer em alguns segundos.'); }
    catch (err) { msg(err instanceof Aviso ? err.message : 'O teste não saiu. Tente de novo.'); }
    b.disabled = false;
  };
}

/* ---------- aviso na tela Hoje ---------- */
const oculto = (k) => (ler(DICA + k) || '') > hoje();
const ocultar = (k) => { const d = new Date(); d.setDate(d.getDate() + 14); por(DICA + k, d.toISOString().slice(0, 10)); };
// Um convite por vez: primeiro instalar (no celular), depois ligar o lembrete.
export function montarDica(el, { toast, ult, seq }) {
  let k, titulo, texto, botao, acao;
  if (!instalado() && celular() && !oculto('instalar') && (window.trilhaInstalar || ios())) {
    k = 'instalar'; titulo = 'Leve a Trilha na tela de início';
    texto = ios() ? 'Abre em tela cheia, como um app, e é o que libera o lembrete diário no iPhone.' : 'Abre em tela cheia, como um app, com um toque.';
    botao = ios() ? 'Ver como instalar' : 'Instalar';
    acao = ios() ? () => { location.hash = 'ajustes'; requestAnimationFrame(() => document.getElementById('celular')?.scrollIntoView()); } : async () => { if (await instalar()) toast('Pronto. A Trilha está na sua tela de início'); el.hidden = true; };
  } else if (temPush() && !config().on && Notification.permission !== 'denied' && !oculto('lembrete')) {
    k = 'lembrete'; titulo = 'Não deixe a sequência cair';
    texto = 'Ligue um lembrete diário às 19:00. Ele só chega se você ainda não tiver estudado. Dá para mudar o horário em Ajustes.';
    botao = 'Ligar lembrete';
    acao = async (b) => { b.disabled = true; try { await ligar({ ult, seq }); toast('Lembrete ligado para as 19:00'); el.hidden = true; } catch (e) { toast(e instanceof Aviso ? e.message : 'Não consegui ligar agora'); b.disabled = false; } };
  } else { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="dica-ic" aria-hidden="true">${k === 'instalar' ? '<svg viewBox="0 0 24 24"><path d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 3v13h10V5zm5 14.200a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M12 22a2.500 2.500 0 0 0 2.500-2.500h-5A2.500 2.500 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.500-6.800V3a1.500 1.500 0 0 0-3 0v1.200A7 7 0 0 0 5 11v5l-2 2v1h18v-1z" fill="currentColor"/></svg>'}</div>
  <div><h2>${titulo}</h2><p class="sm">${texto}</p><div class="row"><button class="btn p" type="button" data-sim>${botao}</button><button class="btn" type="button" data-nao>Agora não</button></div></div>`;
  $('[data-sim]', el).onclick = (e) => acao(e.currentTarget);
  $('[data-nao]', el).onclick = () => { ocultar(k); el.hidden = true; };
}
