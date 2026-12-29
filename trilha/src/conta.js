// Entrada, conta e salvamento da Trilha. Senhas e e-mails ficam no Netlify Identity;
// aqui o site só recebe quem entrou e conversa com /trilha/api (netlify/functions/trilha-api.mts).
import { getUser, handleAuthCallback, login, logout, refreshSession, requestPasswordRecovery, signup, updateUser } from '@netlify/identity';
import { CENA } from './cena.js';

const $ = (s) => document.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOME = /^[A-Za-z0-9](?:[A-Za-z0-9_.]{1,18})[A-Za-z0-9]$/;
const VISITA = 'trilha.visita.v1';
const ZAP = 'https://wa.me/5521994152560?text=' + encodeURIComponent('Olá, Wallace! Conheci a Trilha e queria conversar sobre um projeto.');
const guarda = { ler: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, por: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, tirar: (k) => { try { localStorage.removeItem(k); } catch {} } };

class Falha extends Error { constructor(status, corpo) { super(corpo?.erro || 'O servidor não respondeu.'); this.status = status; this.corpo = corpo; } }
async function api(rota, metodo = 'GET', corpo, extra = {}) {
  const vai = () => fetch('/trilha/api/' + rota, { method: metodo, headers: corpo ? { 'content-type': 'application/json' } : {}, body: corpo && JSON.stringify(corpo), ...extra });
  let r = await vai();
  if (r.status === 401) { await refreshSession().catch(() => null); r = await vai(); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Falha(r.ok ? 502 : r.status, d);
  return d;
}

/* ---------- telas de fora ---------- */
const irPara = (tela) => { history.pushState(null, '', tela ? '?conta=' + tela : location.pathname); porta(tela); };
const ligaTelas = () => document.querySelectorAll('[data-tela]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); irPara(b.dataset.tela); }; });
const visitar = () => { sessionStorage.setItem('trilha.visita', '1'); location.href = location.pathname + '#hoje'; if (!location.search) location.reload(); };

function capa() {
  document.title = 'Trilha PGE-RJ, estudar como em um jogo';
  app.innerHTML = `<section class="hero cena dia"><div class="tx"><div><h1>Estude para o concurso como em um jogo</h1><p>Um bonde, 13 bairros do Rio e 87 capítulos de 5 minutos. Você avança um pouco por dia, sem se perder no meio do edital.</p></div>
  <div class="row"><button class="btn lime" data-tela="criar">Criar conta grátis</button><button class="btn ghost" id="visita">Experimentar sem conta</button></div><p class="sm">Já tem conta? <a href="?conta=entrar" data-tela="entrar">Entrar</a></p></div>${CENA}</section>
  <div class="wrap"><div class="tres"><section><h2>Começa pelo vídeo</h2><p class="mut">Cada assunto abre com uma videoaula. Só depois vem o texto, em quatro telas curtas.</p></section><section><h2>Errar ajuda</h2><p class="mut">Toda questão explica a resposta. O que você errou volta no dia certo para fixar.</p></section><section><h2>Cada um no seu ritmo</h2><p class="mut">Missões, medalhas e níveis para você acompanhar a sua evolução. Aqui ninguém é comparado com ninguém.</p></section></div></div>
  <section class="convite"><div class="wrap"><h2>Gostou da ideia para o seu negócio?</h2><p>A Trilha foi criada por Wallace Barbosa. O mesmo caminho serve para treinar equipes, ensinar alunos ou acolher clientes novos.</p><div class="row"><a class="btn lime" href="${ZAP}" target="_blank" rel="noopener">Conversar no WhatsApp</a><a class="btn ghost" href="/">Ver outros projetos</a></div><p class="sm">Projeto independente, sem ligação com a PGE-RJ ou com bancas.</p></div></section>`;
  $('#visita').onclick = visitar;
}

const senhaHtml = (id, rotulo, novo, dica = '') => `<label for="${id}">${rotulo}<span class="olho"><input id="${id}" type="password" required ${novo ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}><button type="button" data-olho="${id}">Mostrar</button></span>${dica ? `<small>${dica}</small>` : ''}</label>`;
const ficha = (titulo, texto, campos, botao, rodape = '') => {
  document.title = titulo + ' | Trilha PGE-RJ';
  app.innerHTML = `<div class="wrap"><div class="ficha"><div><h1>${titulo}</h1>${texto ? `<p class="mut" style="margin-top:10px">${texto}</p>` : ''}</div><form novalidate>${campos}<p class="erro" role="alert"></p><button class="btn p" type="submit">${botao}</button></form>${rodape}</div></div>`;
  document.querySelectorAll('[data-olho]').forEach((b) => { b.onclick = () => { const i = $('#' + b.dataset.olho), v = i.type === 'password'; i.type = v ? 'text' : 'password'; b.textContent = v ? 'Esconder' : 'Mostrar'; }; });
  ligaTelas(); $('form input')?.focus();
};
const aoEnviar = (fn) => {
  const f = $('form'), b = f.querySelector('[type=submit]'), t = b.textContent;
  f.onsubmit = async (e) => {
    e.preventDefault(); $('.erro').textContent = ''; b.disabled = true; b.textContent = 'Um instante';
    try { await fn(); } catch (err) { if ($('.erro')) $('.erro').textContent = traduz(err); }
    b.disabled = false; b.textContent = t;
  };
};
const aviso = (m) => { const e = new Error(m); e.meu = true; return e; };
function traduz(e) {
  if (e.meu || e instanceof Falha) return e.message;
  const m = String(e?.message || '').toLowerCase(), s = e?.status;
  if (/not confirmed/.test(m)) return 'Falta confirmar o e-mail. Abra a mensagem que enviamos e toque no link. Veja também a caixa de spam.';
  if (/already|registered/.test(m)) return 'Já existe uma conta com este e-mail. Tente entrar.';
  if (/signups? not allowed|disabled/.test(m)) return 'O cadastro está fechado no momento. Você pode experimentar sem conta.';
  if (s === 429 || /rate limit/.test(m)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (/invalid|grant|password/.test(m) || s === 400 || s === 401) return 'E-mail ou senha não conferem. Confira e tente de novo.';
  if (s === 404 || e?.name === 'MissingIdentityError') return 'O cadastro ainda não foi ligado neste site. Por enquanto, experimente sem conta.';
  return 'Não consegui conectar agora. Confira a internet e tente de novo.';
}
const email = () => { const v = $('#em').value.trim(); if (!/^\S+@\S+\.\S+$/.test(v)) throw aviso('Digite um e-mail válido, como nome@exemplo.com.'); return v; };
const nova = (id) => { const v = $('#' + id).value; if (v.length < 8) throw aviso('A senha precisa ter pelo menos 8 caracteres.'); return v; };
const usuario = async () => {
  const v = $('#us').value.trim();
  if (!NOME.test(v)) throw aviso('Use de 3 a 20 letras sem acento, números, ponto ou sublinhado no nome de usuário.');
  if (!(await api('nome?n=' + encodeURIComponent(v))).livre) throw aviso('Este nome de usuário já tem dono. Tente outro.');
  return v;
};
const campoNome = '<label for="us">Nome de usuário<input id="us" maxlength="20" required autocomplete="username" autocapitalize="none" spellcheck="false"><small>É como vamos chamar você. Não precisa ser o seu nome real.</small></label>';
const campoEmail = '<label for="em">E-mail<input id="em" type="email" required autocomplete="email" inputmode="email"></label>';

const TELAS = {
  criar() {
    ficha('Crie sua conta', 'É grátis. Seu progresso fica salvo e abre em qualquer aparelho.', campoNome + campoEmail + senhaHtml('se', 'Senha', true, 'Pelo menos 8 caracteres.'), 'Criar conta',
      '<p class="mut sm">Guardamos seu e-mail, nome de usuário e progresso, só para a Trilha funcionar. Os outros alunos não veem seu e-mail nem seu desempenho, e você pode excluir a conta quando quiser.</p><p>Já tem conta? <button class="liga" data-tela="entrar">Entrar</button></p>');
    aoEnviar(async () => {
      const m = email(), s = nova('se'), n = await usuario();
      await signup(m, s, { nome_usuario: n });
      if (await getUser()) { location.href = location.pathname; return; }
      app.innerHTML = `<div class="wrap"><div class="ficha"><h1>Falta só um toque</h1><p>Enviamos uma mensagem para <strong>${esc(m)}</strong>. Abra e toque no link para confirmar que o e-mail é seu.</p><p class="mut">Ela chega do endereço no-reply@netlify.com. Se não aparecer em alguns minutos, olhe a caixa de spam.</p><button class="btn p" data-tela="entrar">Já confirmei, entrar</button></div></div>`;
      ligaTelas();
    });
  },
  entrar() {
    ficha('Que bom ver você', 'Entre para continuar de onde parou.', campoEmail + senhaHtml('se', 'Senha', false), 'Entrar', '<div class="row sp"><button class="liga" data-tela="senha">Esqueci a senha</button><button class="liga" data-tela="criar">Criar conta</button></div>');
    aoEnviar(async () => { await login(email(), $('#se').value); location.href = location.pathname; });
  },
  senha() {
    ficha('Recuperar a senha', 'Enviaremos um link para você criar uma senha nova.', campoEmail, 'Enviar link', '<button class="liga" data-tela="entrar">Voltar</button>');
    aoEnviar(async () => {
      const m = email();
      try { await requestPasswordRecovery(m); } catch (e) { if (e?.status !== 404 || e?.name === 'MissingIdentityError') throw e; }
      $('form').outerHTML = `<p class="bemf" role="status">Se houver uma conta com ${esc(m)}, o link chega em alguns minutos.</p>`;
    });
  },
};
function porta(tela) { document.body.classList.add('porta'); scrollTo(0, 0); (Object.hasOwn(TELAS, tela || '') ? TELAS[tela] : capa)(); ligaTelas(); }
function trocarSenha() {
  document.body.classList.add('porta');
  ficha('Crie uma senha nova', '', senhaHtml('se', 'Senha nova', true, 'Pelo menos 8 caracteres.'), 'Salvar senha');
  aoEnviar(async () => { await updateUser({ password: nova('se') }); location.href = location.pathname; });
}
const pedirNome = (sugestao) => new Promise((ok) => {
  document.body.classList.add('porta');
  ficha('Como podemos chamar você?', sugestao ? `O nome ${esc(sugestao)} já tem dono. Escolha outro.` : '', campoNome, 'Continuar');
  aoEnviar(async () => { const n = await usuario(); await api('nome', 'POST', { nome: n }); ok(n); });
});

/* ---------- salvamento ---------- */
function contaDe(user, eu) {
  const K = 'trilha.' + user.id + '.v1', SUJO = 'trilha.' + user.id + '.sujo';
  let v = eu?.v ?? null, tm, indo = null, zerar = false, erro = !eu, visto = Date.now(), parado = false;
  const sit = () => (erro ? 'Sem conexão com a sua conta agora. O progresso está guardado neste aparelho e será enviado depois.' : 'Progresso salvo na sua conta. Você pode continuar em outro aparelho.');
  const mostra = () => { if ($('#sy')) $('#sy').textContent = sit(); };
  const envia = (extra) => { indo ??= remessa(extra).finally(() => { indo = null; mostra(); }); return indo; };
  const remessa = async (extra) => {
    try {
      for (let i = 0; i < 4 && guarda.ler(SUJO) && !parado; i++) {
        guarda.tirar(SUJO);
        try { v = (await api('progresso', 'PUT', { estado: C.ler(), v }, extra)).v; zerar = false; erro = false; visto = Date.now(); }
        catch (e) {
          guarda.por(SUJO, '1');
          if (e.status !== 409) throw e;
          v = e.corpo.v; if (!zerar && e.corpo.estado) C.receber(e.corpo.estado, true);
        }
      }
    } catch { erro = true; clearTimeout(tm); tm = setTimeout(envia, 20000); }
  };
  const C = {
    id: user.id, nome: eu?.nome || user.userMetadata?.nome_usuario || 'você', email: user.email,
    situacao: sit,
    mudou() { if (parado) return; guarda.por(SUJO, '1'); clearTimeout(tm); tm = setTimeout(envia, 2500); },
    zerar() { zerar = true; },
    enviarJa: () => (guarda.ler(SUJO) ? envia() : null),
    async sair() { await envia(); if (!guarda.ler(SUJO)) { parado = true; guarda.tirar(K); } await logout().catch(() => {}); sessionStorage.removeItem('trilha.visita'); parado = true; location.href = location.pathname; },
    async excluir() { await api('conta', 'DELETE'); parado = true; await logout().catch(() => {}); guarda.tirar(K); guarda.tirar(SUJO); sessionStorage.removeItem('trilha.visita'); location.href = location.pathname; },
  };
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) { clearTimeout(tm); if (guarda.ler(SUJO)) envia(JSON.stringify(C.ler()).length < 60000 ? { keepalive: true } : undefined); return; }
    if (Date.now() - visto < 30000 || guarda.ler(SUJO) || parado) return;
    try { const n = await api('eu'); visto = Date.now(); erro = false; if (n.v !== v && n.estado) { v = n.v; C.receber(n.estado, false); } } catch {}
  });
  // o que está na conta vale; se este aparelho tinha algo sem enviar, o app junta os dois ao abrir
  const local = guarda.ler(K), sujo = guarda.ler(SUJO);
  let juntar = null;
  if (eu?.estado) { if (local && sujo) juntar = eu.estado; else { guarda.por(K, JSON.stringify(eu.estado)); guarda.tirar(SUJO); } }
  else if (eu && !local && guarda.ler(VISITA)) { guarda.por(K, guarda.ler(VISITA)); guarda.tirar(VISITA); guarda.por(SUJO, '1'); }
  C.aoAbrir = () => { if (juntar) C.receber(juntar, true); if (guarda.ler(SUJO)) envia(); };
  return C;
}

function abrir(conta) {
  document.body.classList.remove('porta');
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  window.iniciarTrilha(conta); conta.aoAbrir?.();
}

async function comecar() {
  const tela = new URLSearchParams(location.search).get('conta');
  let volta = null, falhou = false;
  if (/(confirmation|recovery|invite|email_change)_token=|access_token=/.test(location.hash)) {
    try { volta = await handleAuthCallback(); } catch { falhou = true; }
    history.replaceState(null, '', location.pathname);
    if (volta?.type === 'recovery') return trocarSenha();
  }
  const user = await getUser().catch(() => null);
  if (!user) {
    if (falhou) { porta('entrar'); $('.erro').textContent = 'Este link já foi usado ou venceu. Entre com sua senha ou peça um novo link.'; return; }
    if (tela || !sessionStorage.getItem('trilha.visita')) { onpopstate = () => { if (!sessionStorage.getItem('trilha.visita') || document.body.classList.contains('porta')) porta(new URLSearchParams(location.search).get('conta')); }; return porta(tela); }
    return abrir({ id: '', nome: 'Visitante' });
  }
  let eu = null;
  try {
    eu = await api('eu');
    if (!eu.nome) {
      const quer = user.userMetadata?.nome_usuario;
      let ocupado = '';
      if (quer && NOME.test(quer)) try { await api('nome', 'POST', { nome: quer }); eu.nome = quer; } catch (e) { if (e.status !== 409) throw e; ocupado = quer; }
      if (!eu.nome) eu.nome = await pedirNome(ocupado);
    }
  } catch (e) {
    if (e.status === 401) { await logout().catch(() => {}); return porta('entrar'); }
    eu = null;
  }
  abrir(contaDe(user, eu));
}
comecar();
